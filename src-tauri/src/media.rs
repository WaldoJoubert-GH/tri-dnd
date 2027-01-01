//! Tokens and backgrounds: files in the app data dir, named by a sheet (`token` and `look.file` in
//! src/modules/characters/types.ts). A file is never changed, so earlier versions of a sheet and
//! copies of it can share one; those that no sheet names any more go when the app next starts.

use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, Ordering};
use std::time::{Duration, SystemTime};

use tauri::ipc::{InvokeBody, Request, Response};
use tauri::{AppHandle, Manager};

const TYPES: &[&str] = &["png", "jpg", "gif", "webp", "avif", "bmp", "svg", "mp4", "webm"];
const MAX_BYTES: usize = 200_000_000;
/// Files newer than this stay, as the sheet that names one is saved a moment after it.
const SPARE: Duration = Duration::from_secs(60 * 60);

type Res<T> = Result<T, String>;

pub fn dir(app: &AppHandle) -> Res<PathBuf> {
    // A debug build runs beside the installed app, so it keeps its own, as it does its database.
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?.join(if cfg!(debug_assertions) { "media.dev" } else { "media" });
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

/// A name as `add` makes them. Names come back from sheets, which can be imported from anywhere.
fn valid(name: &str) -> bool {
    name.split_once('.').is_some_and(|(id, ext)| !id.is_empty() && id.chars().all(|c| c.is_ascii_hexdigit() || c == '-') && TYPES.contains(&ext))
}

fn add(dir: &Path, ext: &str, bytes: &[u8]) -> Res<String> {
    static COUNT: AtomicU32 = AtomicU32::new(0);
    if !TYPES.contains(&ext) {
        return Err("That isn't an image or video that can be used here.".into());
    }
    if bytes.len() > MAX_BYTES {
        return Err(format!("That file is too large: up to {} MB.", MAX_BYTES / 1_000_000));
    }
    let at = SystemTime::now().duration_since(SystemTime::UNIX_EPOCH).map_err(|e| e.to_string())?.as_nanos();
    let name = format!("{at:x}-{:x}.{ext}", COUNT.fetch_add(1, Ordering::Relaxed));
    // Written beside it first, so a file with a real name is always whole.
    let tmp = dir.join(format!("{name}.tmp"));
    std::fs::write(&tmp, bytes).and_then(|_| std::fs::rename(&tmp, dir.join(&name))).map_err(|e| {
        let _ = std::fs::remove_file(&tmp);
        e.to_string()
    })?;
    Ok(name)
}

/// Deletes files that `used` says no sheet names. Anything that goes wrong leaves the file for next time.
pub fn prune(dir: &Path, now: SystemTime, used: impl Fn(&str) -> bool) {
    for entry in std::fs::read_dir(dir).into_iter().flatten().flatten() {
        let name = entry.file_name().to_string_lossy().into_owned();
        let old = entry.metadata().and_then(|m| m.modified()).is_ok_and(|t| now.duration_since(t).is_ok_and(|d| d > SPARE));
        if old && valid(name.trim_end_matches(".tmp")) && !used(&name) {
            let _ = std::fs::remove_file(entry.path());
        }
    }
}

/// Keeps the request's bytes as a file of the type in its `ext` header, and returns its name.
#[tauri::command]
pub async fn media_add(app: AppHandle, request: Request<'_>) -> Res<String> {
    let ext = request.headers().get("ext").and_then(|v| v.to_str().ok()).unwrap_or_default();
    match request.body() {
        InvokeBody::Raw(bytes) => add(&dir(&app)?, ext, bytes),
        InvokeBody::Json(_) => Err("No file was sent.".into()),
    }
}

#[tauri::command]
pub async fn media_read(app: AppHandle, name: String) -> Res<Response> {
    if !valid(&name) {
        return Err("That isn't a picture's name.".into());
    }
    std::fs::read(dir(&app)?.join(name)).map(Response::new).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_its_own_names_are_read() {
        for good in ["18a-0.webp", "0.png"] {
            assert!(valid(good), "{good}");
        }
        for bad in ["", ".png", "18a", "18a.exe", "../18a.png", "a/b.png", "C:\\a.png", "18a.png.png", "..", "18a.png/.."] {
            assert!(!valid(bad), "{bad}");
        }
    }

    #[test]
    fn keeps_files_and_prunes_old_unused_ones() {
        let dir = std::env::temp_dir().join(format!("tri-dnd-media-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let (a, b) = (add(&dir, "png", b"a").unwrap(), add(&dir, "webp", b"b").unwrap());
        assert!(a != b && valid(&a) && valid(&b));
        assert!(add(&dir, "exe", b"c").is_err());
        std::fs::write(dir.join("notes.txt"), "not ours").unwrap();
        let count = || std::fs::read_dir(&dir).unwrap().count();
        prune(&dir, SystemTime::now(), |_| false);
        assert_eq!(count(), 3, "new files stay");
        prune(&dir, SystemTime::now() + SPARE * 2, |n| n == a);
        assert_eq!((count(), std::fs::read(dir.join(&a)).unwrap()), (2, b"a".to_vec()));
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
