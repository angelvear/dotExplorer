//! Núcleo en Rust de DotExplorer: acceso al sistema de archivos de Windows,
//! unidades, carpetas de usuario y operaciones seguras (Papelera de Reciclaje).

use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::UNIX_EPOCH;

#[cfg(windows)]
use std::os::windows::fs::MetadataExt;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct QuickPlace {
    pub id: String,
    pub label: String,
    pub path: String,
    pub kind: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct QuickAccessData {
    pub home: String,
    pub places: Vec<QuickPlace>,
    pub drives: Vec<QuickPlace>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FsEntry {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
    pub size: u64,
    pub extension: String,
    pub modified_ms: u64,
    pub is_hidden: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DirectoryListing {
    pub path: String,
    pub parent: Option<String>,
    pub entries: Vec<FsEntry>,
}

fn is_hidden_entry(name: &str, meta: &fs::Metadata) -> bool {
    if name.starts_with('.') {
        return true;
    }
    #[cfg(windows)]
    {
        const FILE_ATTRIBUTE_HIDDEN: u32 = 0x2;
        const FILE_ATTRIBUTE_SYSTEM: u32 = 0x4;
        let attrs = meta.file_attributes();
        return (attrs & (FILE_ATTRIBUTE_HIDDEN | FILE_ATTRIBUTE_SYSTEM)) != 0;
    }
    #[cfg(not(windows))]
    {
        let _ = meta;
        false
    }
}

fn validate_entry_name(name: &str) -> Result<String, String> {
    let trimmed = name.trim();
    if trimmed.is_empty() {
        return Err("El nombre no puede estar vacío.".into());
    }
    if trimmed == "." || trimmed == ".." {
        return Err("Nombre no válido.".into());
    }
    const INVALID_CHARS: [char; 9] = ['<', '>', ':', '"', '/', '\\', '|', '?', '*'];
    if trimmed.chars().any(|c| INVALID_CHARS.contains(&c) || c.is_control()) {
        return Err("El nombre contiene caracteres no permitidos en Windows.".into());
    }
    Ok(trimmed.to_string())
}

fn detect_home_dir() -> PathBuf {
    if let Ok(profile) = std::env::var("USERPROFILE") {
        let p = PathBuf::from(profile);
        if p.exists() {
            return p;
        }
    }
    if let Ok(home) = std::env::var("HOME") {
        let p = PathBuf::from(home);
        if p.exists() {
            return p;
        }
    }
    PathBuf::from("C:\\")
}

#[tauri::command]
fn get_quick_access() -> QuickAccessData {
    let home = detect_home_dir();
    let mut places = Vec::new();

    places.push(QuickPlace {
        id: "home".into(),
        label: "Usuario".into(),
        path: home.to_string_lossy().into_owned(),
        kind: "home".into(),
    });

    let candidates = [
        ("desktop", "Escritorio", "Desktop"),
        ("downloads", "Descargas", "Downloads"),
        ("documents", "Documentos", "Documents"),
        ("pictures", "Imágenes", "Pictures"),
        ("music", "Música", "Music"),
        ("videos", "Vídeos", "Videos"),
    ];

    for (id, label, folder) in candidates {
        let candidate = home.join(folder);
        if candidate.is_dir() {
            places.push(QuickPlace {
                id: id.into(),
                label: label.into(),
                path: candidate.to_string_lossy().into_owned(),
                kind: id.into(),
            });
        }
    }

    let mut drives = Vec::new();
    #[cfg(windows)]
    {
        for letter in b'A'..=b'Z' {
            let root = format!("{}:\\", letter as char);
            if Path::new(&root).exists() {
                drives.push(QuickPlace {
                    id: format!("drive-{}", (letter as char).to_ascii_lowercase()),
                    label: format!("Disco ({}:)", letter as char),
                    path: root,
                    kind: "drive".into(),
                });
            }
        }
    }

    QuickAccessData {
        home: home.to_string_lossy().into_owned(),
        places,
        drives,
    }
}

#[tauri::command]
fn list_directory(path: String, show_hidden: bool) -> Result<DirectoryListing, String> {
    let target = PathBuf::from(path.trim());
    if !target.exists() {
        return Err(format!("La ruta no existe: {}", target.display()));
    }
    if !target.is_dir() {
        return Err(format!("La ruta no es una carpeta: {}", target.display()));
    }

    let read_dir = fs::read_dir(&target)
        .map_err(|e| format!("No se pudo leer la carpeta: {e}"))?;

    let mut entries = Vec::new();
    for item in read_dir.flatten() {
        let entry_path = item.path();
        let name = item.file_name().to_string_lossy().into_owned();
        let meta = match item.metadata() {
            Ok(m) => m,
            Err(_) => continue,
        };

        let hidden = is_hidden_entry(&name, &meta);
        if hidden && !show_hidden {
            continue;
        }

        let is_dir = meta.is_dir();
        let size = if is_dir { 0 } else { meta.len() };
        let extension = if is_dir {
            String::new()
        } else {
            entry_path
                .extension()
                .map(|e| format!(".{}", e.to_string_lossy().to_ascii_lowercase()))
                .unwrap_or_default()
        };

        let modified_ms = meta
            .modified()
            .ok()
            .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
            .map(|d| d.as_millis() as u64)
            .unwrap_or(0);

        entries.push(FsEntry {
            name,
            path: entry_path.to_string_lossy().into_owned(),
            is_dir,
            size,
            extension,
            modified_ms,
            is_hidden: hidden,
        });
    }

    entries.sort_by(|a, b| {
        b.is_dir
            .cmp(&a.is_dir)
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
    });

    let parent = target
        .parent()
        .map(|p| p.to_string_lossy().into_owned())
        .filter(|p| !p.is_empty());

    Ok(DirectoryListing {
        path: target.to_string_lossy().into_owned(),
        parent,
        entries,
    })
}

#[tauri::command]
fn open_entry(path: String) -> Result<(), String> {
    let target = Path::new(&path);
    if !target.exists() {
        return Err("El elemento ya no existe.".into());
    }
    open::that(target).map_err(|e| format!("No se pudo abrir el archivo: {e}"))
}

#[tauri::command]
fn reveal_in_explorer(path: String) -> Result<(), String> {
    let target = Path::new(&path);
    if !target.exists() {
        return Err("El elemento ya no existe.".into());
    }
    #[cfg(windows)]
    {
        Command::new("explorer")
            .arg(format!("/select,{}", target.display()))
            .spawn()
            .map_err(|e| format!("No se pudo abrir el Explorador de Windows: {e}"))?;
        return Ok(());
    }
    #[cfg(not(windows))]
    {
        open::that(target.parent().unwrap_or(target))
            .map_err(|e| format!("No se pudo abrir la ubicación: {e}"))
    }
}

#[tauri::command]
fn create_folder(parent: String, name: String) -> Result<String, String> {
    let clean = validate_entry_name(&name)?;
    let new_path = Path::new(&parent).join(&clean);
    if new_path.exists() {
        return Err("Ya existe un archivo o carpeta con ese nombre.".into());
    }
    fs::create_dir(&new_path).map_err(|e| format!("No se pudo crear la carpeta: {e}"))?;
    Ok(new_path.to_string_lossy().into_owned())
}

#[tauri::command]
fn rename_entry(path: String, new_name: String) -> Result<String, String> {
    let clean = validate_entry_name(&new_name)?;
    let source = Path::new(&path);
    if !source.exists() {
        return Err("El elemento ya no existe.".into());
    }
    let parent = source
        .parent()
        .ok_or_else(|| "No se puede renombrar una unidad raíz.".to_string())?;
    let dest = parent.join(&clean);
    if dest.exists() {
        return Err("Ya existe un elemento con ese nombre en esta carpeta.".into());
    }
    fs::rename(source, &dest).map_err(|e| format!("No se pudo renombrar: {e}"))?;
    Ok(dest.to_string_lossy().into_owned())
}

#[tauri::command]
fn move_to_trash(paths: Vec<String>) -> Result<usize, String> {
    if paths.is_empty() {
        return Ok(0);
    }
    let existing: Vec<PathBuf> = paths
        .into_iter()
        .map(PathBuf::from)
        .filter(|p| p.exists())
        .collect();
    let count = existing.len();
    if count == 0 {
        return Ok(0);
    }
    trash::delete_all(&existing)
        .map_err(|e| format!("No se pudo enviar a la Papelera de Reciclaje: {e}"))?;
    Ok(count)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            get_quick_access,
            list_directory,
            open_entry,
            reveal_in_explorer,
            create_folder,
            rename_entry,
            move_to_trash
        ])
        .run(tauri::generate_context!())
        .expect("error al iniciar DotExplorer");
}
