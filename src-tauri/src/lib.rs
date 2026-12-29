mod folder;
mod sidecar;

use serde_json::Value;
use sidecar::{Fault, Supervisor};
use tauri::{Manager, RunEvent, State, WebviewWindow};

#[tauri::command]
async fn rpc_call(
    window: WebviewWindow,
    state: State<'_, Supervisor>,
    method: String,
    params: Value,
) -> Result<Value, Fault> {
    if window.label() != "main" || !matches!(method.as_str(), "system.health" | "storage.status") {
        return Err(Fault::new(-32601, "Method unavailable"));
    }
    if params != serde_json::json!({}) {
        return Err(Fault::new(-32602, "Invalid parameters"));
    }
    state.probe(&method).await
}

#[tauri::command]
async fn verification_ready(
    window: WebviewWindow,
    state: State<'_, Supervisor>,
    launch_count: u32,
) -> Result<(), Fault> {
    if window.label() != "main" || !state.matches_launch(launch_count).await {
        return Err(Fault::new(-32602, "Invalid verification state"));
    }
    window.set_title(&format!("CRS verified {launch_count}"))
        .map_err(|_| Fault::new(-32603, "Window unavailable"))?;
    #[cfg(all(unix, feature = "ci-webview"))]
    if std::env::args_os().nth(1).is_some_and(|arg| arg == "--verify-and-exit") {
        println!("CRS verified {launch_count}");
        window.app_handle().exit(0);
    }
    Ok(())
}

#[tauri::command]
async fn pick_repository_folder(window: WebviewWindow) -> Result<Option<String>, &'static str> {
    folder::pick(window).await
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let data = app.path().app_data_dir()?;
            std::fs::create_dir_all(&data)?;
            app.manage(Supervisor::new(std::env::current_exe()?, data)?);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![rpc_call, verification_ready, pick_repository_folder])
        .build(tauri::generate_context!())
        .expect("Desktop initialization failed")
        .run(|app, event| {
            if let RunEvent::Exit = event {
                if tauri::async_runtime::block_on(app.state::<Supervisor>().shutdown()).is_err() {
                    std::process::exit(3);
                }
            }
        });
}
