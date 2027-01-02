//! The assistant's chats (src/modules/agent/chats.ts), one for each character and homebrew book, in the characters'
//! database. Each is the JSON text the frontend made.

use rusqlite::{Connection, OptionalExtension, params};
use tauri::{AppHandle, State};

use crate::characters::{Db, Res, err, with};

fn load(db: &Connection, key: &str) -> Res<Option<String>> {
    db.query_row("SELECT data FROM chats WHERE key = ?", [key], |r| r.get(0)).optional().map_err(err)
}

fn save(db: &Connection, key: &str, data: &str) -> Res<()> {
    db.execute("INSERT INTO chats (key, data) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET data = excluded.data", params![key, data])
        .map_err(err)?;
    Ok(())
}

pub fn clear(db: &Connection, key: &str) -> Res<()> {
    db.execute("DELETE FROM chats WHERE key = ?", [key]).map_err(err)?;
    Ok(())
}

// Async, so a long chat doesn't hold up the window.
#[tauri::command(async)]
pub fn chat_load(app: AppHandle, db: State<Db>, key: String) -> Res<Option<String>> {
    with(&app, &db, |c| load(c, &key))
}

#[tauri::command(async)]
pub fn chat_save(app: AppHandle, db: State<Db>, key: String, data: String) -> Res<()> {
    with(&app, &db, |c| save(c, &key, &data))
}

#[tauri::command(async)]
pub fn chat_clear(app: AppHandle, db: State<Db>, key: String) -> Res<()> {
    with(&app, &db, |c| clear(c, &key))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::characters::prepare;

    #[test]
    fn keeps_one_chat_for_each() {
        let db = prepare(Connection::open_in_memory().unwrap()).unwrap();
        save(&db, "character:1", "old").unwrap();
        save(&db, "character:1", "new").unwrap();
        save(&db, "own:a", "other").unwrap();
        assert_eq!(load(&db, "character:1").unwrap().as_deref(), Some("new"));
        clear(&db, "character:1").unwrap();
        assert_eq!(load(&db, "character:1").unwrap(), None);
        assert_eq!(load(&db, "own:a").unwrap().as_deref(), Some("other"));
    }
}
