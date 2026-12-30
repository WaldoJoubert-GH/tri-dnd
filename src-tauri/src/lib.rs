mod shared;

use tauri::{WebviewUrl, WebviewWindowBuilder};

pub fn run() {
    let builder = tauri::Builder::default();
    // A second launch shows the first, as two would overwrite each other's state. Not in a debug
    // build, which runs beside the installed app.
    #[cfg(not(debug_assertions))]
    let builder = builder.plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| {
        use tauri::Manager;
        if let Some(w) = app.get_webview_window("main") {
            let _ = w.unminimize();
            let _ = w.set_focus();
        }
    }));
    builder
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .setup(|app| {
            // Built here rather than in tauri.conf.json so the title carries the version.
            WebviewWindowBuilder::new(app, "main", WebviewUrl::default())
                .title(format!("tri-dnd v{}", app.package_info().version))
                .inner_size(1280.0, 800.0)
                .min_inner_size(640.0, 400.0)
                .build()?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            shared::store::state_load,
            shared::store::state_save,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
