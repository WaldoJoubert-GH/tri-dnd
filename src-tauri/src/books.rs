//! Books of rules the player added (src/modules/characters/books.ts), in the characters' database.
//! Each is the JSON text the frontend made, under a key of its own.

use rusqlite::{Connection, params};
use tauri::{AppHandle, State};

use crate::characters::{Db, Res, err, with};

const MAX_BYTES: usize = 50_000_000;

fn list(db: &Connection) -> Res<Vec<String>> {
    let mut q = db.prepare("SELECT data FROM books ORDER BY key").map_err(err)?;
    let rows = q.query_map([], |r| r.get(0)).map_err(err)?;
    rows.collect::<Result<_, _>>().map_err(err)
}

fn save(db: &Connection, key: &str, data: &str) -> Res<()> {
    if data.len() > MAX_BYTES {
        return Err("This book is too large to keep.".into());
    }
    // One that couldn't be read back would keep the others from opening.
    let v: serde_json::Value = serde_json::from_str(data).map_err(err)?;
    if key.is_empty() || v["key"] != key {
        return Err("This isn't a book.".into());
    }
    db.execute("INSERT INTO books (key, data) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET data = excluded.data", params![key, data])
        .map_err(err)?;
    Ok(())
}

fn delete(db: &Connection, key: &str) -> Res<()> {
    db.execute("DELETE FROM books WHERE key = ?", [key]).map_err(err)?;
    // What was said about it goes with it.
    crate::chats::clear(db, key)
}

// Async, so reading or writing a large book doesn't hold up the window.
#[tauri::command(async)]
pub fn book_list(app: AppHandle, db: State<Db>) -> Res<Vec<String>> {
    with(&app, &db, |c| list(c))
}

#[tauri::command(async)]
pub fn book_save(app: AppHandle, db: State<Db>, key: String, data: String) -> Res<()> {
    with(&app, &db, |c| save(c, &key, &data))
}

#[tauri::command(async)]
pub fn book_delete(app: AppHandle, db: State<Db>, key: String) -> Res<()> {
    with(&app, &db, |c| delete(c, &key))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::characters::prepare;

    #[test]
    fn keeps_one_of_each_book() {
        let db = prepare(Connection::open_in_memory().unwrap()).unwrap();
        save(&db, "a", r#"{"key":"a","name":"Old"}"#).unwrap();
        save(&db, "b", r#"{"key":"b"}"#).unwrap();
        save(&db, "a", r#"{"key":"a","name":"New"}"#).unwrap();
        for (key, bad) in [("c", "not json"), ("c", r#"{"key":"a"}"#), ("", r#"{"key":""}"#)] {
            assert!(save(&db, key, bad).is_err(), "{bad}");
        }
        assert_eq!(list(&db).unwrap(), [r#"{"key":"a","name":"New"}"#, r#"{"key":"b"}"#]);
        delete(&db, "a").unwrap();
        assert_eq!(list(&db).unwrap().len(), 1);
    }
}
