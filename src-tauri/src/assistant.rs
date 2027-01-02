//! The assistant's API keys, one for each provider, in the system's own credential store: Credential
//! Manager on Windows, the keychain on macOS. They're never written to the app's own files.

use keyring::{Entry, Error};

/// A debug build runs beside the installed app, so it keeps its own.
const SERVICE: &str = if cfg!(debug_assertions) { "tri-dnd assistant (dev)" } else { "tri-dnd assistant" };

fn entry(provider: &str) -> Result<Entry, String> {
    if provider.is_empty() || !provider.chars().all(|c| c.is_ascii_lowercase() || c == '-') {
        return Err("Unknown provider.".into());
    }
    Entry::new(SERVICE, provider).map_err(|e| e.to_string())
}

// `async`: macOS can ask for permission first, which mustn't hold up the window.

#[tauri::command(async)]
pub fn assistant_key_load(provider: String) -> Result<Option<String>, String> {
    match entry(&provider)?.get_password() {
        Ok(key) => Ok(Some(key)),
        Err(Error::NoEntry) => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

#[tauri::command(async)]
pub fn assistant_key_save(provider: String, key: String) -> Result<(), String> {
    entry(&provider)?.set_password(&key).map_err(|e| e.to_string())
}

#[tauri::command(async)]
pub fn assistant_key_clear(provider: String) -> Result<(), String> {
    match entry(&provider)?.delete_credential() {
        Ok(()) | Err(Error::NoEntry) => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_a_provider_has_a_key() {
        assert!(entry("opencode-go").is_ok());
        assert!(entry("").is_err());
        assert!(entry("../Other app").is_err());
    }

    /// Uses the real store, which a build machine may not have unlocked: `cargo test -- --ignored`.
    #[test]
    #[ignore]
    fn a_key_is_kept_until_it_is_cleared() {
        let p = || "test-only".to_string();
        assistant_key_save(p(), "not a key".into()).unwrap();
        assert_eq!(assistant_key_load(p()).unwrap().as_deref(), Some("not a key"));
        assistant_key_clear(p()).unwrap();
        assert_eq!(assistant_key_load(p()).unwrap(), None);
        assistant_key_clear(p()).unwrap();
    }
}
