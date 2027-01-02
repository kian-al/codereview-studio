mod folder;
mod sidecar;
mod projects;

use serde_json::Value;
use sidecar::{Fault, Supervisor};
use tauri::{Manager, RunEvent, State, WebviewWindow};

type Picker = tokio::sync::Mutex<projects::Selection>;

#[tauri::command]
async fn rpc_call(
    window: WebviewWindow,
    state: State<'_, Supervisor>,
    picker: State<'_, Picker>,
    method: String,
    params: Value,
) -> Result<Value, Fault> {
    if window.label() != "main" {
        return Err(Fault::new(-32601, "Method unavailable"));
    }
    match method.as_str() {
        "system.health" | "storage.status" | "projects.list" => {
            if params != serde_json::json!({}) {
                return Err(Fault::new(-32602, "Invalid parameters"));
            }
            state.call(&method, params).await
        }
        "projects.updateBranch" | "git.resolveBranch" | "git.inspect" | "workspace.bootstrap" | "settings.update" | "projects.updateInstructions" => {
            if !projects::accepts(&method, &params) {
                return Err(Fault::new(-32602, "Invalid parameters"));
            }
            state.call(&method, params).await
        }
        "projects.inspect" | "projects.register" => {
            let mut selected = picker.try_lock().map_err(|_| Fault::new(-32003, "Picker busy"))?;
            selected.authorize(&method, &params)?;
            let result = state.call(&method, params).await?;
            if method == "projects.inspect" {
                selected.head = result["headSha"].as_str().map(str::to_owned);
            }
            Ok(result)
        }
        _ => Err(Fault::new(-32601, "Method unavailable")),
    }
}

#[tauri::command]
async fn verification_ready(
    window: WebviewWindow,
    state: State<'_, Supervisor>,
    launch_count: u32,
) -> Result<(), Fault> {
    #[cfg(feature = "ci-webview")]
    if fixture() {
        return Ok(());
    }
    ready(window, state, launch_count).await
}

#[cfg(feature = "ci-webview")]
fn fixture() -> bool {
    std::env::var_os("CRS_TEST_REPO").is_some()
}

#[cfg(feature = "ci-webview")]
#[tauri::command]
async fn project_verified(
    window: WebviewWindow,
    state: State<'_, Supervisor>,
    launch_count: u32,
) -> Result<(), Fault> {
    if !fixture() {
        return Err(Fault::new(-32601, "Method unavailable"));
    }
    ready(window, state, launch_count).await
}

async fn ready(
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
async fn pick_repository_folder(
    window: WebviewWindow,
    picker: State<'_, Picker>,
) -> Result<Option<String>, &'static str> {
    if window.label() != "main" {
        return Err("Picker unavailable");
    }
    #[cfg(all(windows, feature = "ci-webview"))]
    if fixture() {
        let _ = window.set_title("CRS picker requested");
    }
    let ticket = picker.try_lock().map_err(|_| "Picker busy")?.begin();
    let path = folder::pick(window.clone()).await?;
    #[cfg(all(windows, feature = "ci-webview"))]
    if fixture() {
        let _ = window.set_title(if path.is_some() { "CRS picker selected" } else { "CRS picker cancelled" });
    }
    let mut selected = picker.lock().await;
    Ok(selected.finish(&ticket, path))
}

#[tauri::command]
async fn discard_repository_selection(
    window: WebviewWindow,
    picker: State<'_, Picker>,
) -> Result<(), &'static str> {
    if window.label() != "main" {
        return Err("Picker unavailable");
    }
    *picker.lock().await = projects::Selection::default();
    Ok(())
}

pub fn run() {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(Picker::default())
        .setup(|app| {
            let data = app.path().app_data_dir()?;
            #[cfg(feature = "ci-webview")]
            let data = if fixture() {
                std::path::PathBuf::from(std::env::var("RUNNER_TEMP")?).join("crs-shell-test")
            } else {
                data
            };
            std::fs::create_dir_all(&data)?;
            app.manage(Supervisor::new(std::env::current_exe()?, data)?);
            Ok(())
        });
    #[cfg(feature = "ci-webview")]
    let builder = builder.on_page_load(|view, payload| {
        if fixture() && view.label() == "main"
            && matches!(payload.event(), tauri::webview::PageLoadEvent::Finished)
        {
            view.eval(include_str!("../../tests/project-webview.js")).expect("CI injection failed");
        }
    }).invoke_handler(tauri::generate_handler![rpc_call, verification_ready, pick_repository_folder, discard_repository_selection, project_verified]);
    #[cfg(not(feature = "ci-webview"))]
    let builder = builder.invoke_handler(tauri::generate_handler![rpc_call, verification_ready, pick_repository_folder, discard_repository_selection]);
    builder.build(tauri::generate_context!())
        .expect("Desktop initialization failed")
        .run(|app, event| {
            if let RunEvent::Exit = event {
                if tauri::async_runtime::block_on(app.state::<Supervisor>().shutdown()).is_err() {
                    std::process::exit(3);
                }
            }
        });
}
