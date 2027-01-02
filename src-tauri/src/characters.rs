//! Character sheets and their earlier versions, in one SQLite file in the app data dir.
//! A sheet is stored as the JSON text the frontend made (`Character` in
//! src/modules/characters/types.ts); Rust only reads the few fields that lists show.

use std::path::PathBuf;
use std::sync::Mutex;
use std::time::SystemTime;

use rusqlite::{Connection, OptionalExtension, params};
use serde::Serialize;
use serde_json::Value;
use tauri::{AppHandle, Manager, State};
use tauri_plugin_dialog::DialogExt;

/// While a sheet is being changed, keep a copy at most this often, and only the newest ones.
const AUTO_EVERY_MS: i64 = 30 * 60 * 1000;
const AUTO_KEEP: i64 = 50;
const MAX_BYTES: usize = 1_000_000;

/// Each entry brings the database from the version before it (`user_version`) to the next.
/// Add to the end; never change one that has shipped.
const MIGRATIONS: &[&str] = &["
    CREATE TABLE characters (
        id INTEGER PRIMARY KEY,
        data TEXT NOT NULL,
        -- Goes up with every save; a save based on an older one is refused.
        revision INTEGER NOT NULL DEFAULT 1,
        updated_at INTEGER NOT NULL,
        -- Deleted sheets are kept so they can be brought back.
        deleted_at INTEGER
    );
    CREATE TABLE versions (
        id INTEGER PRIMARY KEY,
        character_id INTEGER NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
        -- Empty for the ones kept automatically.
        label TEXT NOT NULL,
        data TEXT NOT NULL,
        created_at INTEGER NOT NULL
    );
    CREATE INDEX versions_character ON versions(character_id);
", "
    -- Rules the player added (books.rs).
    CREATE TABLE books (key TEXT PRIMARY KEY, data TEXT NOT NULL);
", "
    -- The assistant's chats (chats.rs).
    CREATE TABLE chats (key TEXT PRIMARY KEY, data TEXT NOT NULL);
"];

/// Opened by the first command, so a problem with the file reaches the page instead of stopping the app.
#[derive(Default)]
pub struct Db(Mutex<Option<Connection>>);

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Record {
    id: i64,
    revision: i64,
    data: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Summary {
    id: i64,
    name: String,
    species: String,
    class_name: String,
    level: i64,
    color: String,
    /// The file with their picture (media.rs), or empty.
    token: String,
    hp: i64,
    max_hp: i64,
    /// Milliseconds since 1970.
    updated_at: i64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Version {
    id: i64,
    label: String,
    level: i64,
    hp: i64,
    max_hp: i64,
    created_at: i64,
}

pub type Res<T> = Result<T, String>;

pub fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}

fn now() -> i64 {
    SystemTime::now().duration_since(SystemTime::UNIX_EPOCH).map(|d| d.as_millis() as i64).unwrap_or(0)
}

fn file(app: &AppHandle) -> Res<PathBuf> {
    let dir = app.path().app_data_dir().map_err(err)?;
    std::fs::create_dir_all(&dir).map_err(err)?;
    // A debug build runs beside the installed app, so it keeps its own.
    Ok(dir.join(if cfg!(debug_assertions) { "characters.dev.db" } else { "characters.db" }))
}

pub fn prepare(mut db: Connection) -> Res<Connection> {
    db.pragma_update(None, "foreign_keys", true).map_err(err)?;
    let at: usize = db.query_row("PRAGMA user_version", [], |r| r.get::<_, i64>(0)).map_err(err)? as usize;
    if at > MIGRATIONS.len() {
        return Err("These characters were saved by a newer tri-dnd. Update the app to open them.".into());
    }
    for (i, sql) in MIGRATIONS.iter().enumerate().skip(at) {
        let tx = db.transaction().map_err(err)?;
        tx.execute_batch(sql).map_err(err)?;
        tx.pragma_update(None, "user_version", i as i64 + 1).map_err(err)?;
        tx.commit().map_err(err)?;
    }
    Ok(db)
}

pub fn with<T>(app: &AppHandle, state: &Db, run: impl FnOnce(&mut Connection) -> Res<T>) -> Res<T> {
    let mut slot = state.0.lock().unwrap_or_else(|e| e.into_inner());
    if slot.is_none() {
        let db = prepare(Connection::open(file(app)?).map_err(err)?)?;
        if let Ok(dir) = crate::media::dir(app) {
            crate::media::prune(&dir, SystemTime::now(), |name| names(&db, name));
        }
        *slot = Some(db);
    }
    run(slot.as_mut().expect("opened above"))
}

/// Whether any sheet, deleted or earlier ones included, names this file. Yes when that can't be told.
fn names(db: &Connection, file: &str) -> bool {
    db.query_row(
        "SELECT EXISTS (SELECT 1 FROM characters WHERE instr(data, ?1)) OR EXISTS (SELECT 1 FROM versions WHERE instr(data, ?1))",
        [file],
        |r| r.get(0),
    )
    .unwrap_or(true)
}

/// Refuses anything the lists couldn't show later.
fn check(data: &str) -> Res<()> {
    if data.len() > MAX_BYTES {
        return Err("This sheet is too large to save.".into());
    }
    let v: Value = serde_json::from_str(data).map_err(|_| "This isn't a character sheet.")?;
    if v["name"].as_str().is_none_or(|n| n.trim().is_empty()) {
        return Err("A character needs a name.".into());
    }
    if v["level"].as_i64().is_none_or(|l| !(1..=20).contains(&l)) {
        return Err("Level must be from 1 to 20.".into());
    }
    Ok(())
}

fn text(v: &Value, key: &str) -> String {
    v[key].as_str().unwrap_or_default().to_string()
}

fn number(v: &Value, key: &str) -> i64 {
    v[key].as_i64().unwrap_or(0)
}

fn read(db: &Connection, id: i64) -> Res<Record> {
    db.query_row("SELECT id, revision, data FROM characters WHERE id = ? AND deleted_at IS NULL", [id], |r| {
        Ok(Record { id: r.get(0)?, revision: r.get(1)?, data: r.get(2)? })
    })
    .optional()
    .map_err(err)?
    .ok_or_else(|| "That character doesn't exist.".into())
}

fn list(db: &Connection, deleted: bool) -> Res<Vec<Summary>> {
    let mut q = db
        .prepare("SELECT id, data, updated_at FROM characters WHERE (deleted_at IS NOT NULL) = ? ORDER BY updated_at DESC, id DESC")
        .map_err(err)?;
    let rows = q
        .query_map([deleted], |r| {
            let v: Value = serde_json::from_str(&r.get::<_, String>(1)?).unwrap_or_default();
            Ok(Summary {
                id: r.get(0)?,
                name: text(&v, "name"),
                species: text(&v, "species"),
                class_name: text(&v, "className"),
                level: number(&v, "level"),
                color: text(&v, "color"),
                token: text(&v, "token"),
                hp: number(&v, "hp"),
                max_hp: number(&v, "maxHp"),
                updated_at: r.get(2)?,
            })
        })
        .map_err(err)?;
    rows.collect::<Result<_, _>>().map_err(err)
}

fn create(db: &Connection, data: &str, now: i64) -> Res<i64> {
    check(data)?;
    db.execute("INSERT INTO characters (data, updated_at) VALUES (?, ?)", params![data, now]).map_err(err)?;
    Ok(db.last_insert_rowid())
}

/// Keeps `data` as an automatic version, and drops the oldest automatic ones past the limit.
fn keep(db: &Connection, id: i64, data: &str, now: i64) -> Res<()> {
    db.execute("INSERT INTO versions (character_id, label, data, created_at) VALUES (?, '', ?, ?)", params![id, data, now])
        .map_err(err)?;
    db.execute(
        "DELETE FROM versions WHERE id IN (
            SELECT id FROM versions WHERE character_id = ? AND label = '' ORDER BY id DESC LIMIT -1 OFFSET ?)",
        params![id, AUTO_KEEP],
    )
    .map_err(err)?;
    Ok(())
}

/// The new revision, or None when the sheet was saved from somewhere else since `revision`.
fn save(db: &mut Connection, id: i64, revision: i64, data: &str, now: i64) -> Res<Option<i64>> {
    check(data)?;
    let tx = db.transaction().map_err(err)?;
    let current = read(&tx, id)?;
    if current.revision != revision {
        return Ok(None);
    }
    let latest: Option<i64> =
        tx.query_row("SELECT max(created_at) FROM versions WHERE character_id = ?", [id], |r| r.get(0)).map_err(err)?;
    if current.data != data && latest.is_none_or(|t| now - t > AUTO_EVERY_MS) {
        keep(&tx, id, &current.data, now)?;
    }
    tx.execute("UPDATE characters SET data = ?, revision = revision + 1, updated_at = ? WHERE id = ?", params![data, now, id])
        .map_err(err)?;
    tx.commit().map_err(err)?;
    Ok(Some(revision + 1))
}

fn set_deleted(db: &Connection, id: i64, at: Option<i64>) -> Res<()> {
    match db.execute("UPDATE characters SET deleted_at = ? WHERE id = ?", params![at, id]).map_err(err)? {
        0 => Err("That character doesn't exist.".into()),
        _ => Ok(()),
    }
}

fn versions(db: &Connection, id: i64) -> Res<Vec<Version>> {
    let mut q = db
        .prepare("SELECT id, label, data, created_at FROM versions WHERE character_id = ? ORDER BY id DESC")
        .map_err(err)?;
    let rows = q
        .query_map([id], |r| {
            let v: Value = serde_json::from_str(&r.get::<_, String>(2)?).unwrap_or_default();
            Ok(Version {
                id: r.get(0)?,
                label: r.get(1)?,
                level: number(&v, "level"),
                hp: number(&v, "hp"),
                max_hp: number(&v, "maxHp"),
                created_at: r.get(3)?,
            })
        })
        .map_err(err)?;
    rows.collect::<Result<_, _>>().map_err(err)
}

fn keep_named(db: &Connection, id: i64, label: &str, now: i64) -> Res<()> {
    let label = match label.trim() {
        "" => "Saved version",
        l => l,
    };
    let data = read(db, id)?.data;
    db.execute("INSERT INTO versions (character_id, label, data, created_at) VALUES (?, ?, ?, ?)", params![id, label, data, now])
        .map_err(err)?;
    Ok(())
}

/// Puts a version back, after keeping the sheet as it is now so that can be undone too.
fn restore(db: &mut Connection, id: i64, version: i64, now: i64) -> Res<Record> {
    let tx = db.transaction().map_err(err)?;
    let current = read(&tx, id)?;
    let data: String = tx
        .query_row("SELECT data FROM versions WHERE id = ? AND character_id = ?", [version, id], |r| r.get(0))
        .optional()
        .map_err(err)?
        .ok_or("That version doesn't exist.")?;
    keep(&tx, id, &current.data, now)?;
    tx.execute("UPDATE characters SET data = ?, revision = revision + 1, updated_at = ? WHERE id = ?", params![data, now, id])
        .map_err(err)?;
    let record = read(&tx, id)?;
    tx.commit().map_err(err)?;
    Ok(record)
}

/// A character's name as a file's, or `unnamed` when nothing of it can be used.
pub fn file_name(name: &str, unnamed: &str) -> String {
    let name: String = name.chars().map(|c| if c.is_alphanumeric() { c } else { '-' }).collect();
    match name.trim_matches('-') {
        "" => unnamed.into(),
        n => n.to_lowercase(),
    }
}

/// The sheet, or several as `{"characters": [...]}`, as a file: indented, so it can be read and compared.
fn exported(data: &str) -> Res<(String, String)> {
    let v: Value = serde_json::from_str(data).map_err(err)?;
    let name = file_name(&text(&v, "name"), "characters");
    Ok((format!("{name}.json"), serde_json::to_string_pretty(&v).map_err(err)?))
}

#[tauri::command]
pub fn character_list(app: AppHandle, db: State<Db>, deleted: bool) -> Res<Vec<Summary>> {
    with(&app, &db, |c| list(c, deleted))
}

#[tauri::command]
pub fn character_create(app: AppHandle, db: State<Db>, data: String) -> Res<i64> {
    with(&app, &db, |c| create(c, &data, now()))
}

#[tauri::command]
pub fn character_read(app: AppHandle, db: State<Db>, id: i64) -> Res<Record> {
    with(&app, &db, |c| read(c, id))
}

#[tauri::command]
pub fn character_save(app: AppHandle, db: State<Db>, id: i64, revision: i64, data: String) -> Res<Option<i64>> {
    with(&app, &db, |c| save(c, id, revision, &data, now()))
}

#[tauri::command]
pub fn character_delete(app: AppHandle, db: State<Db>, id: i64) -> Res<()> {
    with(&app, &db, |c| set_deleted(c, id, Some(now())))
}

#[tauri::command]
pub fn character_undelete(app: AppHandle, db: State<Db>, id: i64) -> Res<()> {
    with(&app, &db, |c| set_deleted(c, id, None))
}

/// Asks where to save the sheet as a file. False when that's cancelled. Async, so the dialog
/// doesn't block the main thread.
#[tauri::command]
pub async fn character_export(app: AppHandle, data: String) -> Res<bool> {
    let (name, json) = exported(&data)?;
    let Some(path) = app.dialog().file().set_file_name(name).add_filter("tri-dnd file", &["json"]).blocking_save_file() else {
        return Ok(false);
    };
    std::fs::write(path.into_path().map_err(err)?, json).map_err(err)?;
    Ok(true)
}

#[tauri::command]
pub fn version_list(app: AppHandle, db: State<Db>, id: i64) -> Res<Vec<Version>> {
    with(&app, &db, |c| versions(c, id))
}

#[tauri::command]
pub fn version_keep(app: AppHandle, db: State<Db>, id: i64, label: String) -> Res<()> {
    with(&app, &db, |c| keep_named(c, id, &label, now()))
}

#[tauri::command]
pub fn version_restore(app: AppHandle, db: State<Db>, id: i64, version: i64) -> Res<Record> {
    with(&app, &db, |c| restore(c, id, version, now()))
}

#[tauri::command]
pub fn version_delete(app: AppHandle, db: State<Db>, id: i64, version: i64) -> Res<()> {
    with(&app, &db, |c| {
        c.execute("DELETE FROM versions WHERE id = ? AND character_id = ?", [version, id]).map_err(err)?;
        Ok(())
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn db() -> Connection {
        prepare(Connection::open_in_memory().unwrap()).unwrap()
    }

    fn sheet(hp: i64) -> String {
        format!(r#"{{"name":"Kezia","level":8,"className":"Wizard","hp":{hp},"maxHp":50}}"#)
    }

    fn hp(db: &Connection, id: i64) -> i64 {
        number(&serde_json::from_str(&read(db, id).unwrap().data).unwrap(), "hp")
    }

    #[test]
    fn creates_saves_and_lists() {
        let mut db = db();
        let id = create(&db, &sheet(50), 1).unwrap();
        assert_eq!(save(&mut db, id, 1, &sheet(12), 2).unwrap(), Some(2));
        let all = list(&db, false).unwrap();
        assert_eq!((all.len(), all[0].name.as_str(), all[0].hp, all[0].max_hp), (1, "Kezia", 12, 50));
    }

    #[test]
    fn a_stale_save_changes_nothing() {
        let mut db = db();
        let id = create(&db, &sheet(50), 1).unwrap();
        save(&mut db, id, 1, &sheet(40), 2).unwrap();
        assert_eq!(save(&mut db, id, 1, &sheet(1), 3).unwrap(), None);
        assert_eq!(hp(&db, id), 40);
    }

    #[test]
    fn refuses_what_a_list_could_not_show() {
        let db = db();
        for bad in ["", "[]", r#"{"name":" ","level":1}"#, r#"{"name":"A","level":0}"#, r#"{"name":"A","level":21}"#, r#"{"name":"A","level":"8"}"#] {
            assert!(create(&db, bad, 1).is_err(), "{bad}");
        }
        assert!(create(&db, &format!(r#"{{"name":"A","level":1,"notes":"{}"}}"#, "x".repeat(MAX_BYTES)), 1).is_err());
    }

    #[test]
    fn restoring_a_version_can_be_undone() {
        let mut db = db();
        let id = create(&db, &sheet(50), 1).unwrap();
        keep_named(&db, id, " Before the dungeon ", 2).unwrap();
        save(&mut db, id, 1, &sheet(3), 3).unwrap();
        let v = versions(&db, id).unwrap();
        assert_eq!((v.len(), v[0].label.as_str()), (1, "Before the dungeon"));
        assert_eq!(restore(&mut db, id, v[0].id, 4).unwrap().revision, 3);
        assert_eq!(hp(&db, id), 50);
        let newest = versions(&db, id).unwrap().remove(0);
        assert_eq!((newest.label.as_str(), newest.hp), ("", 3));
        restore(&mut db, id, newest.id, 5).unwrap();
        assert_eq!(hp(&db, id), 3);
    }

    #[test]
    fn automatic_versions_are_spaced_out_and_limited() {
        let mut db = db();
        let id = create(&db, &sheet(50), 0).unwrap();
        for i in 1..=3 {
            save(&mut db, id, i, &sheet(i), i).unwrap();
        }
        assert_eq!(versions(&db, id).unwrap().len(), 1);
        keep_named(&db, id, "Mine", 4).unwrap();
        for i in 4..=(AUTO_KEEP + 10) {
            save(&mut db, id, i, &sheet(i), i * (AUTO_EVERY_MS + 1)).unwrap();
        }
        let v = versions(&db, id).unwrap();
        assert_eq!(v.iter().filter(|v| v.label.is_empty()).count() as i64, AUTO_KEEP);
        assert_eq!(v.iter().filter(|v| v.label == "Mine").count(), 1);
    }

    #[test]
    fn a_deleted_character_comes_back_with_its_versions() {
        let db = db();
        let id = create(&db, &sheet(50), 1).unwrap();
        keep_named(&db, id, "", 2).unwrap();
        set_deleted(&db, id, Some(3)).unwrap();
        assert!(read(&db, id).is_err());
        assert_eq!((list(&db, false).unwrap().len(), list(&db, true).unwrap().len()), (0, 1));
        set_deleted(&db, id, None).unwrap();
        assert_eq!(versions(&db, id).unwrap()[0].label, "Saved version");
    }

    #[test]
    fn a_picture_is_in_use_while_any_version_names_it() {
        let mut db = db();
        let with = r#"{"name":"Kezia","level":8,"token":"18a-0.webp"}"#;
        let id = create(&db, with, 1).unwrap();
        assert_eq!(list(&db, false).unwrap()[0].token, "18a-0.webp");
        save(&mut db, id, 1, &sheet(50), 2).unwrap();
        assert!(names(&db, "18a-0.webp"));
        assert!(!names(&db, "18a-1.webp"));
        db.execute("DELETE FROM versions", []).unwrap();
        assert!(!names(&db, "18a-0.webp"));
    }

    #[test]
    fn a_version_belongs_to_its_character() {
        let mut db = db();
        let a = create(&db, &sheet(1), 1).unwrap();
        let b = create(&db, &sheet(2), 1).unwrap();
        keep_named(&db, a, "", 2).unwrap();
        let v = versions(&db, a).unwrap()[0].id;
        assert!(restore(&mut db, b, v, 3).is_err());
        assert_eq!(hp(&db, b), 2);
    }

    #[test]
    fn a_reopened_file_keeps_its_data_and_a_newer_one_is_refused() {
        let path = std::env::temp_dir().join(format!("tri-dnd-characters-{}.db", std::process::id()));
        let _ = std::fs::remove_file(&path);
        let id = create(&prepare(Connection::open(&path).unwrap()).unwrap(), &sheet(7), 1).unwrap();
        let again = prepare(Connection::open(&path).unwrap()).unwrap();
        assert_eq!(hp(&again, id), 7);
        again.pragma_update(None, "user_version", MIGRATIONS.len() as i64 + 1).unwrap();
        drop(again);
        assert!(prepare(Connection::open(&path).unwrap()).is_err());
        let _ = std::fs::remove_file(&path);
    }

    #[test]
    fn export_names_the_file_after_the_character() {
        let (name, json) = exported(r#"{"name":"Kezia: the/2nd","level":8}"#).unwrap();
        assert_eq!(name, "kezia--the-2nd.json");
        assert!(json.contains("\n"));
        assert_eq!(exported(r#"{"characters":[{"name":"Kezia"}]}"#).unwrap().0, "characters.json");
    }
}
