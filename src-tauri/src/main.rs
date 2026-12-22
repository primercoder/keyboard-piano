#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
use std::{
    fs,
    io::{self, Read, Write},
    path::{Path, PathBuf},
    sync::Mutex,
};
use tauri::{
    ipc::{InvokeBody, Request},
    AppHandle, Manager, State,
};
use tempfile::NamedTempFile;

type Result<T> = std::result::Result<T, String>;
fn err(e: impl ToString) -> String {
    e.to_string()
}
fn storage_dir(app: &AppHandle, folder: &str) -> Result<PathBuf> {
    if !matches!(folder, "library" | "bundled" | "works") {
        return Err("未知目录".into());
    }
    let dir = app.path().app_config_dir().map_err(err)?.join(folder);
    fs::create_dir_all(&dir).map_err(err)?;
    Ok(dir)
}
#[tauri::command]
async fn open_storage(app: AppHandle, folder: String) -> Result<()> {
    let dir = storage_dir(&app, &folder)?;
    #[cfg(target_os = "windows")]
    let mut cmd = std::process::Command::new("explorer.exe");
    #[cfg(not(target_os = "windows"))]
    let mut cmd = std::process::Command::new("xdg-open");
    cmd.arg(dir).spawn().map_err(err)?;
    Ok(())
}
#[tauri::command]
async fn view_bundled(app: AppHandle, files: Vec<String>) -> Result<String> {
    let dir = storage_dir(&app, "bundled")?;
    save_scores(&dir, files)?;
    Ok(dir.display().to_string())
}
fn write_works(dir: &Path, data: &str) -> Result<()> {
    let path = dir.join("works.json");
    let list: Vec<serde_json::Value> = serde_json::from_str(data).map_err(err)?;
    let mut tmp = NamedTempFile::new_in(dir).map_err(err)?;
    serde_json::to_writer_pretty(&mut tmp, &list).map_err(err)?;
    tmp.persist(path).map_err(err)?;
    Ok(())
}
#[tauri::command]
async fn mirror_works(app: AppHandle, data: String) -> Result<String> {
    let dir = storage_dir(&app, "works")?;
    write_works(&dir, &data)?;
    Ok(dir.display().to_string())
}
const MB: u64 = 1024 * 1024;
fn read_scores(dir: &Path) -> Result<(Vec<String>, usize)> {
    let mut files = Vec::new();
    let mut skipped = 0;
    let mut budget = 16 * MB;
    let mut paths = Vec::new();
    for entry in fs::read_dir(dir).map_err(err)? {
        let entry = entry.map_err(err)?;
        if entry.file_type().map_err(err)?.is_file()
            && entry
                .path()
                .extension()
                .is_some_and(|e| e.eq_ignore_ascii_case("json"))
        {
            paths.push(entry.path());
        }
    }
    paths.sort();
    for path in paths {
        let mut data = String::new();
        if files.len() >= 256
            || fs::File::open(path)
                .and_then(|f| f.take(budget.min(2 * MB) + 1).read_to_string(&mut data))
                .is_err()
            || data.len() as u64 > budget.min(2 * MB)
        {
            skipped += 1;
            continue;
        }
        budget -= data.len() as u64;
        files.push(data);
    }
    Ok((files, skipped))
}
#[tauri::command]
async fn read_library(app: AppHandle) -> Result<(String, Vec<String>, usize)> {
    let dir = storage_dir(&app, "library")?;
    let (files, skipped) = read_scores(&dir)?;
    Ok((dir.display().to_string(), files, skipped))
}
fn valid_id(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= 64
        && id
            .bytes()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == b'-')
}
fn save_scores(dir: &Path, files: Vec<String>) -> Result<()> {
    let mut pending = Vec::new();
    for data in files {
        let json: serde_json::Value = serde_json::from_str(&data).map_err(err)?;
        let id = json["id"].as_str().unwrap_or("");
        if !valid_id(id) || json["format"] != "pianora-1" || data.len() > 2 * MB as usize {
            return Err("无效曲谱".into());
        }
        let dest = dir.join(format!("{id}.json"));
        if let Ok(meta) = dest.symlink_metadata() {
            if !meta.is_file() || meta.len() > 2 * MB {
                return Err(format!("文件冲突 · {id}"));
            }
            let old: serde_json::Value =
                serde_json::from_slice(&fs::read(&dest).map_err(err)?).map_err(err)?;
            if old["id"] != id || old["format"] != "pianora-1" {
                return Err(format!("文件冲突 · {id}"));
            }
        }
        let mut tmp = NamedTempFile::new_in(dir).map_err(err)?;
        tmp.write_all(data.as_bytes()).map_err(err)?;
        pending.push((tmp, dest));
    }
    for (tmp, dest) in pending {
        tmp.persist(dest).map_err(err)?;
    }
    Ok(())
}
#[tauri::command]
async fn save_library(app: AppHandle, files: Vec<String>) -> Result<()> {
    save_scores(&storage_dir(&app, "library")?, files)
}

#[derive(Default)]
struct Export {
    directory: Option<PathBuf>,
    pending: Option<(NamedTempFile, String)>,
}
type Writer<'a> = State<'a, Mutex<Export>>;
#[tauri::command]
fn downloads(app: AppHandle, state: Writer) -> Result<String> {
    let dir = app
        .path()
        .download_dir()
        .or_else(|_| app.path().home_dir().map(|h| h.join("Downloads")))
        .map_err(err)?;
    state.lock().map_err(err)?.directory = Some(dir.clone());
    Ok(dir.display().to_string())
}
#[tauri::command]
fn choose_directory(window: tauri::WebviewWindow, state: Writer) -> Result<Option<String>> {
    let dir = state
        .lock()
        .map_err(err)?
        .directory
        .clone()
        .ok_or("未设置目录")?;
    #[cfg(target_os = "linux")]
    let selected = {
        use gtk::prelude::*;
        let parent = window.gtk_window().map_err(err)?;
        let dialog = gtk::FileChooserNative::new(
            Some("选择导出目录"),
            Some(&parent),
            gtk::FileChooserAction::SelectFolder,
            Some("选择"),
            Some("取消"),
        );
        dialog.set_current_folder(&dir);
        if dialog.run() == gtk::ResponseType::Accept {
            dialog.filename()
        } else {
            None
        }
    };
    #[cfg(not(target_os = "linux"))]
    let selected = rfd::FileDialog::new()
        .set_parent(&window)
        .set_title("选择导出目录")
        .set_directory(dir)
        .pick_folder();
    if let Some(path) = selected {
        state.lock().map_err(err)?.directory = Some(path.clone());
        return Ok(Some(path.display().to_string()));
    }
    Ok(None)
}
#[tauri::command]
fn begin_export(state: Writer, name: String) -> Result<()> {
    let mut out = state.lock().map_err(err)?;
    if out.pending.is_some() {
        return Err("上一项导出尚未结束，请稍后重试".into());
    }
    let dir = out.directory.as_ref().ok_or("未设置目录")?;
    if name.is_empty() || name.contains(['/', '\\', ':']) || name.len() > 220 {
        return Err("文件名无效".into());
    }
    fs::create_dir_all(dir).map_err(err)?;
    out.pending = Some((NamedTempFile::new_in(dir).map_err(err)?, name));
    Ok(())
}
#[tauri::command]
fn write_audio(state: Writer, request: Request<'_>) -> Result<()> {
    let mut out = state.lock().map_err(err)?;
    let (file, _) = out.pending.as_mut().ok_or("导出未启动")?;
    match request.body() {
        InvokeBody::Raw(bytes) => file.write_all(bytes).map_err(err),
        _ => Err("音频传输失败".into()),
    }
}
// Publish only complete files. A concurrent export or existing recording is never replaced.
fn publish(mut tmp: NamedTempFile, name: &str) -> Result<String> {
    tmp.as_file().sync_all().map_err(err)?;
    for i in 1..=9999 {
        let suffix = if i == 1 {
            String::new()
        } else {
            format!(" ({i})")
        };
        let path = tmp.path().with_file_name(format!("{name}{suffix}.wav"));
        match tmp.persist_noclobber(&path) {
            Ok(_) => return Ok(path.display().to_string()),
            Err(e) if e.error.kind() == io::ErrorKind::AlreadyExists => tmp = e.file,
            Err(e) => return Err(err(e)),
        }
    }
    Err("同名文件过多".into())
}
#[tauri::command]
fn finish_export(state: Writer, commit: bool) -> Result<String> {
    let pending = state.lock().map_err(err)?.pending.take();
    if !commit {
        return Ok(String::new());
    }
    let (file, name) = pending.ok_or("导出未启动")?;
    publish(file, &name)
}
#[tauri::command]
fn open_releases() -> Result<()> {
    #[cfg(target_os = "windows")]
    let mut cmd = std::process::Command::new("explorer.exe");
    #[cfg(not(target_os = "windows"))]
    let mut cmd = std::process::Command::new("xdg-open");
    cmd.arg("https://github.com/primercoder/keyboard-piano-library/releases/latest")
        .spawn()
        .map_err(err)?;
    Ok(())
}
// Windows can deliver only the final key-up when both Shift keys overlap.
#[tauri::command]
fn shift_mask() -> u8 {
    #[cfg(target_os = "windows")]
    {
        #[link(name = "user32")]
        extern "system" {
            fn GetAsyncKeyState(key: i32) -> i16;
        }
        // SAFETY: VK_LSHIFT and VK_RSHIFT are valid virtual key codes.
        unsafe {
            u8::from(GetAsyncKeyState(0xA0) < 0) | (u8::from(GetAsyncKeyState(0xA1) < 0) << 1)
        }
    }
    #[cfg(not(target_os = "windows"))]
    {
        0
    }
}

fn main() {
    let builder = tauri::Builder::default();
    // Let the instrument handle Ctrl+note combinations such as Ctrl+R and Ctrl+P.
    #[cfg(target_os = "windows")]
    let builder = builder.setup(|app| {
        use webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2Settings3;
        use windows_core::Interface;
        if let Some(window) = app.get_webview_window("main") {
            window.with_webview(|webview| {
                // SAFETY: with_webview runs on the WebView2 controller's UI thread.
                let result = unsafe {
                    webview
                        .controller()
                        .CoreWebView2()
                        .and_then(|view| view.Settings())
                        .and_then(|settings| settings.cast::<ICoreWebView2Settings3>())
                        .and_then(|settings| settings.SetAreBrowserAcceleratorKeysEnabled(false))
                };
                if let Err(error) = result {
                    eprintln!("Cannot disable WebView2 keyboard shortcuts: {error}");
                }
            })?;
        }
        Ok(())
    });
    builder
        .manage(Mutex::new(Export::default()))
        .invoke_handler(tauri::generate_handler![
            shift_mask,
            open_releases,
            open_storage,
            view_bundled,
            mirror_works,
            read_library,
            save_library,
            downloads,
            choose_directory,
            begin_export,
            write_audio,
            finish_export
        ])
        .run(tauri::generate_context!())
        .expect("Failed to start Pianora");
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn works_snapshot_is_readable_and_invalid_updates_preserve_it() {
        let dir = tempfile::tempdir().unwrap();
        let data = r#"[{"notes":[{"pitch":60,"at":0,"off":320}]}]"#;
        write_works(dir.path(), data).unwrap();
        assert!(write_works(dir.path(), "{}").is_err());
        let contents = || fs::read_to_string(dir.path().join("works.json")).unwrap();
        assert!(contents().contains("\"pitch\": 60"));
        write_works(dir.path(), "[]").unwrap();
        assert_eq!(contents(), "[]");
    }
    #[test]
    fn update_scores_without_overwriting_unrelated_files() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        let original = r#"{"format":"pianora-1","id":"song"}"#;
        let update = r#"{"format":"pianora-1","id":"song","title":"New"}"#;
        save_scores(root, vec![original.into()]).unwrap();
        save_scores(root, vec![update.into()]).unwrap();
        fs::write(root.join("other.json"), "{}").unwrap();
        fs::write(root.join("ignore.txt"), "notes").unwrap();
        let conflict = original.replace("song", "other");
        assert!(save_scores(root, vec![original.into(), conflict]).is_err());
        assert!(save_scores(root, vec![original.replace("song", "../bad")]).is_err());
        assert_eq!(
            read_scores(root).unwrap(),
            (vec!["{}".into(), update.into()], 0)
        );
    }
    #[test]
    fn duplicate_wavs_are_numbered() {
        let dir = tempfile::tempdir().unwrap();
        for (i, name) in ["test.wav", "test (2).wav"].iter().enumerate() {
            let mut tmp = NamedTempFile::new_in(dir.path()).unwrap();
            tmp.write_all(&[i as u8]).unwrap();
            let path = publish(tmp, "test").unwrap();
            assert_eq!(PathBuf::from(path), dir.path().join(name));
        }
        assert_eq!(fs::read(dir.path().join("test.wav")).unwrap(), [0]);
    }
}
