use serde::Serialize;
use serde_json::{json, Value};
use std::io;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use tokio::io::{AsyncBufReadExt, AsyncReadExt, AsyncWriteExt, BufReader};
use tokio::process::{Child, ChildStdin, ChildStdout, Command};
use tokio::sync::Mutex;
use tokio::time::{timeout, Duration};

const MAX: usize = 16 * 1024 * 1024;
const INVALID: Fault = Fault::new(-32603, "Invalid backend response");
const EXIT: Fault = Fault::new(-32099, "Sidecar unavailable");
const TIMEOUT: Fault = Fault::new(-32098, "Sidecar timeout");

#[derive(Debug, Serialize)]
pub struct Fault {
    code: i64,
    message: &'static str,
}

impl Fault {
    pub const fn new(code: i64, message: &'static str) -> Self {
        Self { code, message }
    }
}

impl From<io::Error> for Fault {
    fn from(_: io::Error) -> Self {
        EXIT
    }
}

fn binary(exe: &Path) -> PathBuf {
    exe.with_file_name(format!("codereview-backend{}", std::env::consts::EXE_SUFFIX))
}

pub struct Supervisor {
    program: PathBuf,
    data: PathBuf,
    session: Mutex<Option<Session>>,
}

impl Supervisor {
    pub fn new(exe: PathBuf, data: PathBuf) -> io::Result<Self> {
        if !exe.is_absolute() || !data.is_absolute() || exe.parent().is_none() {
            return Err(io::ErrorKind::InvalidInput.into());
        }
        Ok(Self {
            program: binary(&exe),
            data,
            session: Mutex::new(None),
        })
    }

    // Only the health probe is exposed. Hold one transaction at a time and
    // return ownership only after a validated reply. Cancellation drops the
    // kill-on-drop child so a stale frame cannot reach the next request.
    pub async fn health(&self) -> Result<Value, Fault> {
        timeout(Duration::from_secs(30), async {
            let mut slot = self.session.lock().await;
            let mut session = match slot.take() {
                Some(mut old) if old.child.id().is_some() => {
                    if old.child.try_wait()?.is_none() {
                        old
                    } else {
                        self.start().await?
                    }
                }
                _ => self.start().await?,
            };
            let health = session.call("system.health", json!({})).await?;
            if health["ok"] != true { return Err(INVALID); }
            let count = health["launchCount"].as_u64().ok_or(INVALID)?;
            session.launch = Some(count);
            *slot = Some(session);
            Ok(json!({ "launchCount": count }))
        })
        .await
        .map_err(|_| TIMEOUT)?
    }

    async fn start(&self) -> Result<Session, Fault> {
        let mut command = Command::new(&self.program);
        #[cfg(windows)]
        command.creation_flags(0x08000000);
        let mut child = command
            .arg("--data-dir")
            .arg(&self.data)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .kill_on_drop(true)
            .spawn()?;
        let mut session = Session {
            input: child.stdin.take().ok_or(EXIT)?,
            output: BufReader::new(child.stdout.take().ok_or(EXIT)?),
            child,
            id: 0,
            launch: None,
            limit: MAX,
        };
        let hello = session.call("system.initialize", json!({
            "protocolVersion": "1.0",
            "clientVersion": env!("CARGO_PKG_VERSION"),
            "maxFrameBytes": MAX
        })).await?;
        let limit = hello["maxFrameBytes"].as_u64().ok_or(INVALID)?;
        if hello["protocolVersion"] != "1.0" || !(4096..=MAX as u64).contains(&limit) {
            return Err(INVALID);
        }
        session.limit = limit as usize;
        Ok(session)
    }

    pub async fn matches_launch(&self, count: u32) -> bool {
        count > 0 && self.session.lock().await.as_ref().and_then(|s| s.launch) == Some(u64::from(count))
    }

    pub async fn shutdown(&self) -> Result<(), Fault> {
        timeout(Duration::from_secs(3), async {
            if let Some(mut session) = self.session.lock().await.take() {
                let ack = session.call("system.shutdown", json!({})).await?;
                if ack["ok"] != true || ack["walCheckpointed"] != true {
                    return Err(INVALID);
                }
                drop(session.input);
                if !session.child.wait().await?.success() {
                    return Err(EXIT);
                }
            }
            Ok(())
        }).await.map_err(|_| TIMEOUT)?
    }
}

struct Session {
    child: Child,
    input: ChildStdin,
    output: BufReader<ChildStdout>,
    id: u64,
    launch: Option<u64>,
    limit: usize,
}

impl Session {
    async fn call(&mut self, method: &str, params: Value) -> Result<Value, Fault> {
        self.id = self.id.checked_add(1).ok_or(INVALID)?;
        let mut frame = serde_json::to_vec(&json!({
            "jsonrpc": "2.0", "id": self.id, "method": method, "params": params
        })).map_err(|_| INVALID)?;
        if frame.len() > self.limit {
            return Err(INVALID);
        }
        frame.push(b'\n');
        self.input.write_all(&frame).await?;
        self.input.flush().await?;
        frame.clear();
        let size = (&mut self.output).take(self.limit as u64 + 1)
            .read_until(b'\n', &mut frame).await?;
        if size == 0 {
            return Err(EXIT);
        }
        decode(&frame, self.id)
    }
}

fn decode(frame: &[u8], id: u64) -> Result<Value, Fault> {
    let line = frame.strip_suffix(b"\n").ok_or(INVALID)?;
    if line.contains(&b'\r') || line.contains(&b'\n') {
        return Err(INVALID);
    }
    let mut reply: Value = serde_json::from_slice(line).map_err(|_| INVALID)?;
    if reply.as_object().map(|o| o.len()) != Some(3)
        || reply["jsonrpc"] != "2.0" || reply["id"].as_u64() != Some(id)
    {
        return Err(INVALID);
    }
    if let Some(result) = reply.get_mut("result") {
        return Ok(result.take());
    }
    let code = reply["error"]["code"].as_i64().ok_or(INVALID)?;
    reply["error"]["message"].as_str().ok_or(INVALID)?;
    Err(Fault::new(code, "Backend rejected request"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn enforces_correlation_and_framing() {
        let valid = b"{\"jsonrpc\":\"2.0\",\"id\":1,\"result\":true}\n";
        assert_eq!(decode(valid, 1).unwrap(), json!(true));
        assert!(decode(valid, 2).is_err());
        assert!(decode(&valid[..valid.len()-1], 1).is_err());
        assert!(decode(b"{\"jsonrpc\":\"2.0\",\"id\":1,\"result\":1,\"error\":{}}\n", 1).is_err());
        assert!(decode(b"{\"jsonrpc\":\"2.0\",\"id\":null,\"result\":1}\n", 1).is_err());
    }

    #[test]
    fn strips_sensitive_backend_details() {
        let fault = decode(b"{\"jsonrpc\":\"2.0\",\"id\":1,\"error\":{\"code\":-1,\"message\":\"private\"}}\n", 1).unwrap_err();
        assert_eq!(fault.code, -1);
        assert!(!fault.message.contains("private"));
    }

    #[test]
    fn resolves_only_adjacent_binary() {
        let exe = Path::new("folder with spaces").join("main");
        assert_eq!(binary(&exe).parent(), exe.parent());
        assert_eq!(binary(&exe).file_stem().unwrap(), "codereview-backend");
    }
}
