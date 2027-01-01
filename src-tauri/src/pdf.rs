//! Saving a character as a PDF: the page lays it out and hides the rest of itself when printed
//! (src/modules/characters/PdfPanel.tsx), and the webview prints that to a file.

use tauri::{AppHandle, WebviewWindow};

use crate::characters::file_name;

type Res<T> = Result<T, String>;

/// Asks where to save the PDF. False when that's cancelled. Async, so neither the dialog nor the
/// wait for the file blocks the main thread, which does the printing.
#[cfg(windows)]
#[tauri::command]
pub async fn character_pdf(app: AppHandle, window: WebviewWindow, name: String) -> Res<bool> {
    use tauri_plugin_dialog::DialogExt;
    let file = format!("{}.pdf", file_name(&name, "character"));
    let Some(path) = app.dialog().file().set_file_name(file).add_filter("PDF", &["pdf"]).blocking_save_file() else {
        return Ok(false);
    };
    let path = path.into_path().map_err(|e| e.to_string())?;
    let (done, result) = std::sync::mpsc::channel();
    let failed = done.clone();
    window
        .with_webview(move |w| {
            if let Err(e) = print(&w, &path, done) {
                let _ = failed.send(Err(e.message()));
            }
        })
        .map_err(|e| e.to_string())?;
    result.recv().map_err(|e| e.to_string())??;
    Ok(true)
}

/// Only WebView2 can print to a file. Elsewhere the system's print window does it.
#[cfg(not(windows))]
#[tauri::command]
pub async fn character_pdf(_app: AppHandle, window: WebviewWindow, name: String) -> Res<bool> {
    let _ = file_name(&name, "character");
    window.print().map_err(|e| e.to_string())?;
    Ok(false)
}

/// Starts printing to `path` on A4 without margins, as the pages have their own. `done` hears how it went.
#[cfg(windows)]
fn print(w: &tauri::webview::PlatformWebview, path: &std::path::Path, done: std::sync::mpsc::Sender<Res<()>>) -> windows_core::Result<()> {
    use webview2_com::Microsoft::Web::WebView2::Win32::{ICoreWebView2_7, ICoreWebView2Environment6};
    use webview2_com::PrintToPdfCompletedHandler;
    use windows_core::{HSTRING, Interface};

    // SAFETY: with_webview runs this on the thread that owns these objects.
    unsafe {
        let view: ICoreWebView2_7 = w.controller().CoreWebView2()?.cast()?;
        let settings = w.environment().cast::<ICoreWebView2Environment6>()?.CreatePrintSettings()?;
        settings.SetPageWidth(210.0 / 25.4)?;
        settings.SetPageHeight(297.0 / 25.4)?;
        settings.SetMarginTop(0.0)?;
        settings.SetMarginBottom(0.0)?;
        settings.SetMarginLeft(0.0)?;
        settings.SetMarginRight(0.0)?;
        settings.SetShouldPrintBackgrounds(true)?;
        settings.SetShouldPrintHeaderAndFooter(false)?;
        let handler = PrintToPdfCompletedHandler::create(Box::new(move |result, written| {
            let _ = done.send(match result {
                Ok(()) if written => Ok(()),
                Ok(()) => Err("The PDF couldn't be saved. If it's open in another app, close it there first.".into()),
                Err(e) => Err(e.message()),
            });
            Ok(())
        }));
        view.PrintToPdf(&HSTRING::from(path), &settings, &handler)
    }
}
