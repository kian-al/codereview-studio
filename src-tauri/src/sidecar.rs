use serde::Serialize;
use serde_json::{json, Value};
use std::io;
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::{mpsc, oneshot};
use std::path::{Path, PathBuf};
use std::process::Stdio;
use tokio::io::{AsyncBufReadExt, AsyncReadExt, AsyncWriteExt, BufReader};
use tokio::process::{ChildStdin, Command};
use tokio::sync::{watch, Mutex, Semaphore};
use tokio::time::{timeout, Duration};

const MAX: usize = 16 * 1024 * 1024;
const INVALID: Fault = Fault::new(-32603, "Invalid backend response");
const EXIT: Fault = Fault::new(-32099, "Sidecar unavailable");
const TIMEOUT: Fault = Fault::new(-32098, "Sidecar timeout");

#[derive(Debug, Serialize, Clone, Copy)]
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

    pub async fn call(&self, method: &str, params: Value) -> Result<Value, Fault> {
        let _permit = self.admission.try_acquire()
            .map_err(|_| Fault::new(-32003, "Sidecar busy"))?;
        let transaction = async {
            let ticket = {
                let mut slot = self.session.lock().await;
                if *self.stopping.borrow() {
                    return Err(EXIT);
                }
                if slot.as_ref().is_some_and(Session::closed) {
                    if let Some(mut old) = slot.take() {
                        let _ = (&mut old.worker).await;
                    }
                }
                if slot.is_none() {
                    *slot = Some(self.start().await?);
                }
                if *self.stopping.borrow() {
                    return Err(EXIT);
                }
                slot.as_ref().ok_or(EXIT)?.request(method, params)?
            };
            // No session lock held across the correlated round trip.
            let mux = ticket.mux.clone();
            let raw = ticket.receive().await?;
            if method.starts_with("projects.") || matches!(method, "git.resolveBranch" | "git.inspect" | "workspace.bootstrap" | "settings.update") {
                if crate::projects::validate(method, &raw) {
                    return Ok(raw);
                }
                mux.close(INVALID);
                return Err(INVALID);
            }
            match mux.record(method, raw) {
                Ok(value) => Ok(value),
                Err(fault) => {
                    mux.close(INVALID);
                    Err(fault)
                }
            }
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
        let input = child.stdin.take().ok_or(EXIT)?;
        let output = BufReader::new(child.stdout.take().ok_or(EXIT)?);
        let (tx, rx) = mpsc::channel(5);
        let mux = Arc::new(Mux::default());
        let worker_mux = mux.clone();
        let worker = tokio::spawn(async move {
            let mut abort = worker_mux.abort.subscribe();
            let outcome = tokio::select! {
                biased;
                _ = abort.wait_for(|stop| *stop) => Err(EXIT),
                result = read_loop(output, &worker_mux) => result,
                result = write_loop(input, rx) => result,
            };
            worker_mux.close(outcome.err().unwrap_or(EXIT));
            outcome?;
            if !child.wait().await?.success() {
                return Err(EXIT);
            }
            Ok(())
        });
        let session = Session { mux, tx, worker };
        let hello = session.request("system.initialize", json!({
            "protocolVersion": "1.0",
            "clientVersion": env!("CARGO_PKG_VERSION"),
            "maxFrameBytes": MAX
        }))?.receive().await?;
        let limit = hello["maxFrameBytes"].as_u64().ok_or(INVALID)?;
        if hello["protocolVersion"] != "1.0" || !(4096..=MAX as u64).contains(&limit) {
            session.mux.close(INVALID);
            return Err(INVALID);
        }
        session.mux.state.lock().unwrap().limit = limit as usize;
        Ok(session)
    }

    pub async fn matches_launch(&self, count: u32) -> bool {
        let slot = self.session.lock().await;
        slot.as_ref().is_some_and(|session| {
            let s = session.mux.state.lock().unwrap();
            !s.closed && s.health_checked && s.storage_checked && s.launch == Some(u64::from(count))
        })
    }

    pub async fn shutdown(&self) -> Result<(), Fault> {
        self.stopping.send_replace(true);
        timeout(Duration::from_secs(3), async {
            if let Some(mut session) = self.session.lock().await.take() {
                // Capacity five reserves the last slot for the checkpoint barrier.
                let ack = session.request("system.shutdown", json!({}))?.receive().await?;
                if ack["ok"] != true || ack["walCheckpointed"] != true {
                    session.mux.close(INVALID);
                    return Err(INVALID);
                }
                (&mut session.worker).await.map_err(|_| EXIT)??;
            }
            Ok(())
        }).await.map_err(|_| TIMEOUT)?
    }
}

type Response = Result<Value, Fault>;

struct Session {
    mux: Arc<Mux>,
    tx: mpsc::Sender<Vec<u8>>,
    worker: tokio::task::JoinHandle<Result<(), Fault>>,
}

impl Session {
    fn closed(&self) -> bool {
        self.worker.is_finished() || self.mux.state.lock().unwrap().closed
    }

    fn request(&self, method: &str, params: Value) -> Result<Ticket, Fault> {
        self.mux.request(&self.tx, method, params)
    }
}

impl Drop for Session {
    fn drop(&mut self) {
        self.mux.close(EXIT);
        self.worker.abort();
    }
}

struct Ticket {
    mux: Arc<Mux>,
    id: u64,
    rx: oneshot::Receiver<Response>,
}

impl Ticket {
    async fn receive(mut self) -> Response {
        (&mut self.rx).await.map_err(|_| EXIT)?
    }
}

impl Drop for Ticket {
    fn drop(&mut self) {
        // A dropped request may already be on the wire. Retire this generation
        // rather than accepting a late response as belonging to another call.
        let pending = self.mux.state.lock().unwrap().pending.contains_key(&self.id);
        if pending {
            self.mux.close(EXIT);
        }
    }
}

struct Mux {
    state: std::sync::Mutex<Routing>,
    abort: watch::Sender<bool>,
}

impl Default for Mux {
    fn default() -> Self {
        Self {
            state: std::sync::Mutex::new(Routing { limit: MAX, ..Routing::default() }),
            abort: watch::channel(false).0,
        }
    }
}

#[derive(Default)]
struct Routing {
    next: u64,
    pending: HashMap<u64, oneshot::Sender<Response>>,
    closed: bool,
    shutdown: Option<u64>,
    limit: usize,
    launch: Option<u64>,
    health_checked: bool,
    storage_checked: bool,
}

impl Mux {
    fn close(&self, fault: Fault) {
        let mut state = self.state.lock().unwrap();
        state.closed = true;
        for (_, tx) in state.pending.drain() {
            let _ = tx.send(Err(fault));
        }
        self.abort.send_replace(true);
    }

    fn record(&self, method: &str, raw: Value) -> Response {
        let (count, value) = validate_probe(method, raw)?;
        let mut state = self.state.lock().unwrap();
        if state.closed || state.launch.is_some_and(|prior| prior != count) {
            return Err(INVALID);
        }
        state.launch = Some(count);
        state.health_checked |= method == "system.health";
        state.storage_checked |= method == "storage.status";
        Ok(value)
    }

    fn request(self: &Arc<Self>, writer: &mpsc::Sender<Vec<u8>>, method: &str, params: Value)
        -> Result<Ticket, Fault>
    {
        let mut state = self.state.lock().unwrap();
        if state.closed || state.shutdown.is_some() {
            return Err(EXIT);
        }
        let shutdown = method == "system.shutdown";
        if !shutdown && state.pending.len() >= 4 {
            return Err(Fault::new(-32003, "Sidecar busy"));
        }
        let id = state.next.checked_add(1).ok_or(INVALID)?;
        let mut frame = serde_json::to_vec(&json!({
            "jsonrpc": "2.0", "id": id, "method": method, "params": params
        })).map_err(|_| INVALID)?;
        if frame.len() > state.limit {
            return Err(INVALID);
        }
        frame.push(b'\n');
        let (tx, rx) = oneshot::channel();
        writer.try_send(frame).map_err(|_| EXIT)?;
        state.next = id;
        state.pending.insert(id, tx);
        if shutdown {
            state.shutdown = Some(id);
        }
        Ok(Ticket { mux: self.clone(), id, rx })
    }

    fn route(&self, frame: &[u8]) -> Result<bool, Fault> {
        let (id, reply) = parse(frame)?;
        let mut state = self.state.lock().unwrap();
        // A checkpoint is a barrier: every previous request must have a
        // response (including cancellation) before its acknowledgment.
        if state.shutdown == Some(id) && state.pending.len() != 1 {
            return Err(INVALID);
        }
        let tx = state.pending.remove(&id).ok_or(INVALID)?;
        let _ = tx.send(reply);
        Ok(state.shutdown == Some(id))
    }
}

async fn write_loop(mut input: ChildStdin, mut frames: mpsc::Receiver<Vec<u8>>) -> Result<(), Fault> {
    while let Some(frame) = frames.recv().await {
        input.write_all(&frame).await?;
        input.flush().await?;
    }
    Err(EXIT)
}

async fn read_loop<R: tokio::io::AsyncBufRead + Unpin>(mut output: R, mux: &Mux) -> Result<(), Fault> {
    let mut frame = Vec::new();
    loop {
        frame.clear();
        let limit = mux.state.lock().unwrap().limit;
        let size = (&mut output).take(limit as u64 + 1).read_until(b'\n', &mut frame).await?;
        if size == 0 {
            return Err(EXIT);
        }
        if size > mux.state.lock().unwrap().limit + 1 {
            return Err(INVALID);
        }
        if mux.route(&frame)? {
            return Ok(());
        }
    }
}

#[cfg(test)]
fn decode(frame: &[u8], id: u64) -> Response {
    let (actual, result) = parse(frame)?;
    if actual != id {
        return Err(INVALID);
    }
    result
}

fn parse(frame: &[u8]) -> Result<(u64, Response), Fault> {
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
    if reply.jsonrpc != "2.0" || reply.id == 0 {
        return Err(INVALID);
    }
    match (reply.result, reply.error) {
        (Some(value), None) => Ok((reply.id, Ok(value))),
        (None, Some(error)) => {
            let code = error["code"].as_i64().ok_or(INVALID)?;
            error["message"].as_str().ok_or(INVALID)?;
            Ok((reply.id, Err(Fault::new(code, "Backend rejected request"))))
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

    #[tokio::test]
    async fn reversed_replies_and_shutdown_reservation() {
        let mux = Arc::new(Mux::default());
        let (writer, _frames) = mpsc::channel(5);
        let mut tickets = Vec::new();
        for _ in 0..4 {
            tickets.push(mux.request(&writer, "system.health", json!({})).unwrap());
        }
        assert!(mux.request(&writer, "system.health", json!({})).is_err());
        let shutdown = mux.request(&writer, "system.shutdown", json!({})).unwrap();
        for id in (1..=4).rev() {
            let frame = format!("{}\n", json!({"jsonrpc":"2.0","id":id,"result":id}));
            assert!(!mux.route(frame.as_bytes()).unwrap());
        }
        for (index, ticket) in tickets.into_iter().enumerate() {
            assert_eq!(ticket.receive().await.unwrap(), json!(index + 1));
        }
        assert!(mux.route(b"{\"jsonrpc\":\"2.0\",\"id\":5,\"result\":true}\n").unwrap());
        assert_eq!(shutdown.receive().await.unwrap(), json!(true));
    }

    #[tokio::test]
    async fn early_checkpoint_cannot_hide_a_pending_request() {
        let mux = Arc::new(Mux::default());
        let (writer, _frames) = mpsc::channel(5);
        let pending = mux.request(&writer, "storage.status", json!({})).unwrap();
        let checkpoint = mux.request(&writer, "system.shutdown", json!({})).unwrap();
        let early = b"{\"jsonrpc\":\"2.0\",\"id\":2,\"result\":{\"ok\":true,\"walCheckpointed\":true}}\n";
        let fault = read_loop(&early[..], &mux).await.unwrap_err();
        assert_eq!(fault.code, INVALID.code);
        mux.close(fault);
        assert_eq!(pending.receive().await.unwrap_err().code, INVALID.code);
        assert_eq!(checkpoint.receive().await.unwrap_err().code, INVALID.code);
    }

    #[tokio::test]
    async fn abandoned_ticket_retires_generation() {
        let mux = Arc::new(Mux::default());
        let (writer, _frames) = mpsc::channel(5);
        let first = mux.request(&writer, "system.health", json!({})).unwrap();
        let other = mux.request(&writer, "storage.status", json!({})).unwrap();
        drop(first);
        assert_eq!(other.receive().await.unwrap_err().code, EXIT.code);
        assert!(mux.request(&writer, "system.health", json!({})).is_err());
    }

    #[tokio::test]
    async fn unregistered_response_terminates_reader() {
        let mux = Mux::default();
        let input = &b"{\"jsonrpc\":\"2.0\",\"id\":7,\"result\":true}\n"[..];
        assert_eq!(read_loop(input, &mux).await.unwrap_err().code, INVALID.code);
        assert_eq!(read_loop(tokio::io::empty(), &mux).await.unwrap_err().code, EXIT.code);
    }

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
