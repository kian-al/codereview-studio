use serde::Serialize;
use serde_json::{json, Value};
use std::io;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use tokio::io::{AsyncBufReadExt, AsyncReadExt, AsyncWriteExt, BufReader};
use tokio::process::{Child, ChildStdin, ChildStdout, Command};
use tokio::sync::{watch, Mutex, Semaphore};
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
    admission: Semaphore,
    stopping: watch::Sender<bool>,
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
            admission: Semaphore::new(4),
            stopping: watch::channel(false).0,
        })
    }

    // These two short probes never submit long-running waits. A cancelled
    // transaction owns its child until validation, so dropping the future
    // kills the process and discards any potentially stale reply.
    pub async fn probe(&self, method: &str) -> Result<Value, Fault> {
        let mut stop = self.stopping.subscribe();
        if *stop.borrow() {
            return Err(EXIT);
        }
        let _permit = self.admission.try_acquire()
            .map_err(|_| Fault::new(-32003, "Sidecar busy"))?;
        let transaction = async {
            // Cancel queued callers only. Preserve an active transaction so
            // shutdown must still obtain its correlated checkpoint response.
            let mut slot = tokio::select! {
                biased;
                _ = stop.changed() => return Err(EXIT),
                guard = self.session.lock() => guard,
            };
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
            let raw = session.call(method, json!({})).await?;
            let (count, result) = validate_probe(method, raw)?;
            if session.launch.is_some_and(|prior| prior != count) {
                return Err(INVALID);
            }
            session.launch = Some(count);
            session.health_checked |= method == "system.health";
            session.storage_checked |= method == "storage.status";
            *slot = Some(session);
            Ok(result)
        };
        timeout(Duration::from_secs(30), transaction).await.map_err(|_| TIMEOUT)?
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
            health_checked: false,
            storage_checked: false,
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
        let mut slot = self.session.lock().await;
        slot.as_mut().is_some_and(|s| {
            s.health_checked && s.storage_checked && s.launch == Some(u64::from(count))
                && matches!(s.child.try_wait(), Ok(None))
        })
    }

    pub async fn shutdown(&self) -> Result<(), Fault> {
        self.stopping.send_replace(true);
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
    health_checked: bool,
    storage_checked: bool,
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
    #[derive(serde::Deserialize)]
    #[serde(deny_unknown_fields)]
    struct Reply {
        jsonrpc: String,
        id: u64,
        #[serde(default, deserialize_with = "present")]
        result: Option<Value>,
        #[serde(default, deserialize_with = "present")]
        error: Option<Value>,
    }

    // Distinguish an explicit null from an absent field.
    fn present<'de, D: serde::Deserializer<'de>>(d: D) -> Result<Option<Value>, D::Error> {
        serde::Deserialize::deserialize(d).map(Some)
    }

    let reply: Reply = serde_json::from_slice(line).map_err(|_| INVALID)?;
    if reply.jsonrpc != "2.0" || reply.id != id || id == 0 {
        return Err(INVALID);
    }
    match (reply.result, reply.error) {
        (Some(value), None) => Ok(value),
        (None, Some(error)) => {
            let code = error["code"].as_i64().ok_or(INVALID)?;
            error["message"].as_str().ok_or(INVALID)?;
            Err(Fault::new(code, "Backend rejected request"))
        }
        _ => Err(INVALID),
    }
}

fn validate_probe(method: &str, raw: Value) -> Result<(u64, Value), Fault> {
    let count = raw["launchCount"].as_u64().filter(|n| (1..=u32::MAX as u64).contains(n))
        .ok_or(INVALID)?;
    match method {
        "system.health" if raw["ok"] == true => Ok((count, json!({"launchCount": count}))),
        "storage.status" => {
            let version = raw["sqliteVersion"].as_str().ok_or(INVALID)?;
            let schema = raw["schemaVersion"].as_u64().ok_or(INVALID)?;
            if version.len() > 32 || !(3..=4).contains(&version.split('.').count())
                || !version.split('.').all(|part| (1..=4).contains(&part.len()) && part.bytes().all(|b| b.is_ascii_digit()))
                || !(1..=i32::MAX as u64).contains(&schema)
            {
                return Err(INVALID);
            }
            Ok((count, json!({
                "launchCount": count, "sqliteVersion": version, "schemaVersion": schema
            })))
        }
        _ => Err(INVALID),
    }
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
    fn rejects_duplicate_ids_and_ambiguous_envelopes() {
        assert!(decode(b"{\"jsonrpc\":\"2.0\",\"id\":2,\"id\":1,\"result\":true}\n", 1).is_err());
        assert!(decode(b"{\"jsonrpc\":\"2.0\",\"id\":1,\"result\":true,\"error\":null}\n", 1).is_err());
    }

    #[test]
    fn validates_and_projects_storage_status() {
        let mut value = json!({"sqliteVersion":"3.50.4","schemaVersion":1,"launchCount":2,"path":"private"});
        let (launch, output) = validate_probe("storage.status", value.clone()).unwrap();
        assert_eq!(launch, 2);
        assert!(output.get("path").is_none());
        value["sqliteVersion"] = json!("invalid");
        assert!(validate_probe("storage.status", value).is_err());
        assert!(validate_probe("system.health", json!({"ok":true,"launchCount":0})).is_err());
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
