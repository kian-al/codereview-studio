use std::path::{Component, Path};
use tauri_plugin_dialog::{DialogExt, FilePath};
use tokio::sync::{oneshot, Semaphore};

static DIALOG: Semaphore = Semaphore::const_new(1);
const INVALID: &str = "Select an existing local directory";
const FAILED: &str = "Folder picker unavailable";

// A selection is display data only. It grants no Git or source-reading authority.
pub async fn pick(window: tauri::WebviewWindow) -> Result<Option<String>, &'static str> {
    if window.label() != "main" {
        return Err(FAILED);
    }
    #[cfg(all(unix, feature = "ci-webview"))]
    if let Some(path) = std::env::var_os("CRS_TEST_REPO") {
        return validate(Path::new(&path)).map(Some);
    }
    let permit = DIALOG.try_acquire().map_err(|_| FAILED)?;
    let (send, receive) = oneshot::channel();
    let dialog = window.dialog().file().set_parent(&window)
        .set_title("Select repository folder");
    #[cfg(all(windows, feature = "ci-webview"))]
    let dialog = match std::env::var_os("CRS_TEST_REPO") {
        Some(path) => dialog.set_directory(validate(Path::new(&path))?),
        None => dialog,
    };
    dialog.pick_folder(move |selected| {
            let _ = send.send(selected);
            drop(permit);
        });
    match receive.await.map_err(|_| FAILED)? {
        None => Ok(None),
        Some(FilePath::Path(path)) => tauri::async_runtime::spawn_blocking(move || validate(&path))
            .await.map_err(|_| FAILED)?.map(Some),
        Some(_) => Err(INVALID),
    }
}

fn validate(path: &Path) -> Result<String, &'static str> {
    let text = path.to_str().ok_or(INVALID)?;
    if !path.is_absolute() || text.starts_with("//") || text.chars().any(char::is_control)
        || path.components().any(|c| matches!(c, Component::ParentDir))
    {
        return Err(INVALID);
    }
    #[cfg(windows)]
    if !matches!(path.components().next(), Some(Component::Prefix(p))
        if matches!(p.kind(), std::path::Prefix::Disk(_)))
        || text[2..].contains(':')
    {
        return Err(INVALID);
    }
    // Reject links and Windows junctions before descending into each component.
    let mut current = std::path::PathBuf::new();
    for component in path.components() {
        current.push(component.as_os_str());
        if matches!(component, Component::Prefix(_)) {
            continue;
        }
        let metadata = current.symlink_metadata().map_err(|_| INVALID)?;
        if !metadata.is_dir() || metadata.file_type().is_symlink() {
            return Err(INVALID);
        }
        #[cfg(windows)]
        {
            use std::os::windows::fs::MetadataExt;
            if metadata.file_attributes() & 0x400 != 0 {
                return Err(INVALID);
            }
        }
    }
    Ok(text.to_owned())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_relative_traversal_and_control_characters() {
        let cwd = std::env::current_dir().unwrap();
        assert_eq!(validate(Path::new(".")), Err(INVALID));
        assert_eq!(validate(&cwd.join("..")), Err(INVALID));
        assert_eq!(validate(&cwd.join("folder\nname")), Err(INVALID));
    }

    #[test]
    fn validates_directory_and_rejects_regular_file() {
        let cwd = std::env::current_dir().unwrap();
        assert_eq!(validate(&cwd).unwrap(), cwd.to_str().unwrap());
        assert_eq!(validate(&std::env::current_exe().unwrap()), Err(INVALID));
    }

    #[cfg(windows)]
    #[test]
    fn rejects_unc_and_device_paths() {
        assert_eq!(validate(Path::new(r"\\server\share")), Err(INVALID));
        assert_eq!(validate(Path::new(r"\\?\C:\")), Err(INVALID));
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn rejects_symlink_ancestors() {
        assert_eq!(validate(Path::new("/proc/self/fd")), Err(INVALID));
    }
}
