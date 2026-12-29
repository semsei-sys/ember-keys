#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use hidapi::{DeviceInfo, HidApi, HidDevice};
use serde::Serialize;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::{fs, io, path::{Path, PathBuf}, thread};
use tauri::{AppHandle, Emitter, Manager, State, WebviewWindow};

/// The connected keyboard. `session` goes up on every connect, which stops the older reader thread.
#[derive(Default)]
struct Keyboard { writer: Mutex<Option<HidDevice>>, session: Arc<AtomicU64> }

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Found { vendor_id: u16, product_id: u16, name: String }

fn text(e: impl std::fmt::Display) -> String { e.to_string() }
/// Only the interface that VIA-compatible firmware offers is ever opened.
fn is_via(d: &DeviceInfo) -> bool { d.usage_page() == 0xFF60 && d.usage() == 0x61 }

// shortcut: uses the first keyboard found, add a chooser when someone has two plugged in
#[tauri::command(async)]
fn hid_connect(app: AppHandle, keyboard: State<Keyboard>) -> Result<Option<Found>, String> {
    let mine = keyboard.session.fetch_add(1, Ordering::SeqCst) + 1;
    let mut writer = keyboard.writer.lock().map_err(text)?;
    *writer = None;
    let api = HidApi::new().map_err(text)?;
    let Some(info) = api.device_list().find(|d| is_via(d)) else { return Ok(None) };
    // Two handles, so waiting for an answer never blocks sending.
    let reader = info.open_device(&api).map_err(text)?;
    *writer = Some(info.open_device(&api).map_err(text)?);

    let session = keyboard.session.clone();
    thread::spawn(move || {
        let mut report = [0u8; 32];
        while session.load(Ordering::SeqCst) == mine {
            match reader.read_timeout(&mut report, 200) {
                Ok(0) => {}
                Ok(n) => { let _ = app.emit("hid-report", &report[..n]); }
                Err(_) => {
                    if session.load(Ordering::SeqCst) == mine { let _ = app.emit("hid-unplugged", ()); }
                    return;
                }
            }
        }
    });
    let name = info.product_string().unwrap_or_default().trim().to_string();
    Ok(Some(Found { vendor_id: info.vendor_id(), product_id: info.product_id(), name }))
}

#[tauri::command(async)]
fn hid_send(report: Vec<u8>, keyboard: State<Keyboard>) -> Result<(), String> {
    if report.len() != 32 { return Err("a report has 32 bytes".into()); }
    let writer = keyboard.writer.lock().map_err(text)?;
    let device = writer.as_ref().ok_or("no keyboard connected")?;
    device.write(&[&[0u8], report.as_slice()].concat()).map(|_| ()).map_err(text)
}

#[tauri::command(async)]
fn hid_present() -> bool { HidApi::new().is_ok_and(|api| api.device_list().any(is_via)) }

/// The first backup of a keyboard model stays untouched. Later ones, for example of a second keyboard
/// of the same model, get a file with their date. A crash can't leave half a backup behind.
fn keep_backup(dir: &Path, model: &str, date: &str, json: &str) -> io::Result<PathBuf> {
    let original = dir.join(format!("{model}-original.json"));
    let file = if original.exists() { dir.join(format!("{model}-{date}.json")) } else { original };
    fs::create_dir_all(dir)?;
    let unfinished = file.with_extension("tmp");
    fs::write(&unfinished, json)?;
    fs::rename(&unfinished, &file)?;
    Ok(file)
}
fn backups(app: &AppHandle) -> Result<PathBuf, String> { Ok(app.path().app_data_dir().map_err(text)?.join("backups")) }

#[tauri::command(async)]
fn auto_backup(app: AppHandle, vendor_id: u16, product_id: u16, date: String, json: String) -> Result<PathBuf, String> {
    if !date.chars().all(|c| c.is_ascii_alphanumeric() || c == '-') { return Err("not a date".into()); }
    keep_backup(&backups(&app)?, &format!("{vendor_id:04x}-{product_id:04x}"), &date, &json).map_err(text)
}

fn dialog(window: &WebviewWindow) -> rfd::FileDialog {
    rfd::FileDialog::new().set_parent(window).add_filter("Ember Keys backup", &["json"])
}
#[tauri::command(async)]
fn save_backup(window: WebviewWindow, name: String, json: String) -> Result<Option<PathBuf>, String> {
    let Some(file) = dialog(&window).set_file_name(name).save_file() else { return Ok(None) };
    fs::write(&file, json).map_err(text)?;
    Ok(Some(file))
}
#[tauri::command(async)]
fn open_backup(app: AppHandle, window: WebviewWindow) -> Result<Option<String>, String> {
    let Some(file) = dialog(&window).set_directory(backups(&app)?).pick_file() else { return Ok(None) };
    fs::read_to_string(file).map(Some).map_err(text)
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(w) = app.get_webview_window("main") { let _ = w.unminimize(); let _ = w.set_focus(); }
        }))
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(Keyboard::default())
        .invoke_handler(tauri::generate_handler![hid_connect, hid_send, hid_present, auto_backup, save_backup, open_backup])
        .run(tauri::generate_context!())
        .expect("Ember Keys could not start");
}

#[cfg(test)]
mod tests {
    use super::keep_backup;

    #[test]
    fn the_first_backup_stays_and_later_ones_are_kept_too() {
        let dir = std::env::temp_dir().join(format!("ember-keys-test-{}", std::process::id()));
        let first = keep_backup(&dir, "a", "2026-01-01", "first").unwrap();
        let second = keep_backup(&dir, "a", "2026-01-02", "second").unwrap();
        assert_eq!(std::fs::read_to_string(first).unwrap(), "first");
        assert_eq!(std::fs::read_to_string(second).unwrap(), "second");
        assert_eq!(std::fs::read_dir(&dir).unwrap().count(), 2);
        std::fs::remove_dir_all(dir).unwrap();
    }
}
