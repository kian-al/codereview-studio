use keyring::Entry;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::process::Stdio;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use tauri::{Manager, RunEvent, State};
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::process::{Child, ChildStdin, ChildStdout, Command};
use tokio::sync::Mutex;

const KEYRING_SERVICE: &str = "com.codereviewstudio.desktop";

struct SidecarHandle {
    child: Child,
    stdin: ChildStdin,
    stdout: BufReader<ChildStdout>,
}

struct BackendState {
    handle: Arc<Mutex<Option<SidecarHandle>>>,
    next_id: AtomicU64,
    db_path: String,
}

#[derive(Serialize)]
struct RuntimeInfo {
    runtime: &'static str,
    os: &'static str,
    arch: &'static str,
    sidecar_running: bool,
    db_path: String,
    credential_backend: &'static str,
}

#[derive(Deserialize)]
struct JsonRpcResponse {
    result: Option<Value>,
    error: Option<JsonRpcError>,
}

#[derive(Deserialize)]
struct JsonRpcError {
    code: i64,
    message: String,
}

async fn ensure_sidecar_started(state: &BackendState) -> Result<(), String> {
    let mut guard = state.handle.lock().await;
    if let Some(existing) = guard.as_mut() {
        if existing.child.try_wait().map_err(|e| e.to_string())?.is_none() {
            return Ok(());
        }
    }

    let sidecar_path = std::env::var("CODEREVIEW_BACKEND_BIN").unwrap_or_else(|_| {
        if cfg!(target_os = "windows") {
            "binaries/codereview-backend.exe".to_string()
        } else {
            "binaries/codereview-backend".to_string()
        }
    });

    let mut cmd = Command::new(&sidecar_path);
    cmd.arg("--stdio")
        .arg("--db")
        .arg(&state.db_path)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::inherit());

    let mut child = cmd
        .spawn()
        .map_err(|e| format!("Failed to spawn .NET 10 backend sidecar at '{sidecar_path}': {e}"))?;

    let stdin = child
        .stdin
        .take()
        .ok_or_else(|| "Failed to attach sidecar stdin".to_string())?;
    let stdout = child
        .stdout
        .take()
        .ok_or_else(|| "Failed to attach sidecar stdout".to_string())?;

    *guard = Some(SidecarHandle {
        child,
        stdin,
        stdout: BufReader::new(stdout),
    });
    Ok(())
}

#[tauri::command]
async fn rpc_call(
    state: State<'_, BackendState>,
    method: String,
    params: Option<Value>,
) -> Result<Value, String> {
    ensure_sidecar_started(&state).await?;

    let id = state.next_id.fetch_add(1, Ordering::SeqCst);
    let payload = json!({
        "jsonrpc": "2.0",
        "id": id,
        "method": method,
        "params": params.unwrap_or_else(|| json!({}))
    });

    let mut guard = state.handle.lock().await;
    let handle = guard
        .as_mut()
        .ok_or_else(|| "Backend sidecar is not running".to_string())?;

    let mut line = serde_json::to_string(&payload).map_err(|e| e.to_string())?;
    line.push('\n');
    handle
        .stdin
        .write_all(line.as_bytes())
        .await
        .map_err(|e| format!("Failed to write JSON-RPC request: {e}"))?;
    handle
        .stdin
        .flush()
        .await
        .map_err(|e| format!("Failed to flush JSON-RPC request: {e}"))?;

    let mut response_line = String::new();
    let bytes = handle
        .stdout
        .read_line(&mut response_line)
        .await
        .map_err(|e| format!("Failed to read JSON-RPC response: {e}"))?;

    if bytes == 0 {
        return Err("Backend sidecar closed stdout unexpectedly".to_string());
    }

    let parsed: JsonRpcResponse = serde_json::from_str(&response_line)
        .map_err(|e| format!("Invalid JSON-RPC response from sidecar: {e}"))?;

    if let Some(err) = parsed.error {
        return Err(format!("RPC error {}: {}", err.code, err.message));
    }

    Ok(parsed.result.unwrap_or(Value::Null))
}

#[tauri::command]
fn store_secret(provider: String, secret: String) -> Result<bool, String> {
    if provider.trim().is_empty() || secret.trim().is_empty() {
        return Err("Provider identifier and secret must be non-empty".to_string());
    }
    let entry = Entry::new(KEYRING_SERVICE, provider.trim()).map_err(|e| e.to_string())?;
    entry.set_password(secret.trim()).map_err(|e| e.to_string())?;
    Ok(true)
}

#[tauri::command]
fn has_secret(provider: String) -> Result<bool, String> {
    let entry = Entry::new(KEYRING_SERVICE, provider.trim()).map_err(|e| e.to_string())?;
    match entry.get_password() {
        Ok(val) => Ok(!val.is_empty()),
        Err(keyring::Error::NoEntry) => Ok(false),
        Err(e) => Err(e.to_string()),
    }
}

#[tauri::command]
fn delete_secret(provider: String) -> Result<bool, String> {
    let entry = Entry::new(KEYRING_SERVICE, provider.trim()).map_err(|e| e.to_string())?;
    match entry.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(true),
        Err(e) => Err(e.to_string()),
    }
}

#[tauri::command]
async fn pick_repository_folder(app: tauri::AppHandle) -> Result<Option<String>, String> {
    use tauri_plugin_dialog::DialogExt;
    let folder = app.dialog().file().blocking_pick_folder();
    Ok(folder.map(|p| p.to_string()))
}

#[tauri::command]
async fn runtime_info(state: State<'_, BackendState>) -> Result<RuntimeInfo, String> {
    let guard = state.handle.lock().await;
    Ok(RuntimeInfo {
        runtime: "tauri-2",
        os: std::env::consts::OS,
        arch: std::env::consts::ARCH,
        sidecar_running: guard.is_some(),
        db_path: state.db_path.clone(),
        credential_backend: if cfg!(target_os = "windows") {
            "windows-credential-manager"
        } else if cfg!(target_os = "macos") {
            "macos-keychain"
        } else {
            "linux-secret-service"
        },
    })
}

pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_shell::init())
        .setup(|app| {
            let data_dir = app
                .path()
                .app_data_dir()
                .unwrap_or_else(|_| std::env::temp_dir().join("codereview-studio"));
            let _ = std::fs::create_dir_all(&data_dir);
            let db_path = data_dir
                .join("codereview.sqlite")
                .to_string_lossy()
                .to_string();

            app.manage(BackendState {
                handle: Arc::new(Mutex::new(None)),
                next_id: AtomicU64::new(1),
                db_path,
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            rpc_call,
            store_secret,
            has_secret,
            delete_secret,
            pick_repository_folder,
            runtime_info
        ])
        .build(tauri::generate_context!())
        .expect("Failed to build CodeReview Studio Tauri application");

    app.run(|app_handle, event| {
        if let RunEvent::Exit = event {
            if let Some(state) = app_handle.try_state::<BackendState>() {
                if let Ok(mut guard) = state.handle.try_lock() {
                    if let Some(mut handle) = guard.take() {
                        let _ = handle.child.start_kill();
                    }
                }
            }
        }
    });
}
