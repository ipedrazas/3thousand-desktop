use crate::database::generate_id;
use base64::{engine::general_purpose::STANDARD, Engine};
use std::fs;
use std::path::{Component, Path, PathBuf};

/// Resolve "images/<filename>" inside the project, rejecting anything that
/// could point elsewhere (e.g. "images/../project.json").
fn resolve_image_path(project_path: &str, relative_path: &str) -> Result<PathBuf, String> {
    let invalid = || "Invalid image path".to_string();
    let filename = relative_path.strip_prefix("images/").ok_or_else(invalid)?;

    let mut components = Path::new(filename).components();
    match (components.next(), components.next()) {
        (Some(Component::Normal(name)), None) => {
            Ok(PathBuf::from(project_path).join("images").join(name))
        }
        _ => Err(invalid()),
    }
}

/// Save an image to the project's images folder
/// Returns the relative path (e.g., "images/abc123.png")
#[tauri::command]
pub fn save_image(
    project_path: String,
    image_data: String,
    extension: String,
) -> Result<String, String> {
    // The extension becomes part of the filename, so it must not contain separators
    if extension.is_empty() || !extension.chars().all(|c| c.is_ascii_alphanumeric()) {
        return Err("Invalid image extension".to_string());
    }

    // Create images directory if it doesn't exist
    let images_dir = PathBuf::from(&project_path).join("images");
    fs::create_dir_all(&images_dir)
        .map_err(|e| format!("Failed to create images directory: {}", e))?;

    // Generate unique filename
    let filename = format!("{}.{}", generate_id(), extension.to_lowercase());
    let file_path = images_dir.join(&filename);

    // Decode base64 image data
    let image_bytes = STANDARD
        .decode(&image_data)
        .map_err(|e| format!("Failed to decode image data: {}", e))?;

    // Write to file
    fs::write(&file_path, image_bytes).map_err(|e| format!("Failed to write image: {}", e))?;

    // Return relative path for storage in note content
    Ok(format!("images/{}", filename))
}

/// Delete an image from the project's images folder
#[tauri::command]
pub fn delete_image(project_path: String, relative_path: String) -> Result<(), String> {
    let file_path = resolve_image_path(&project_path, &relative_path)?;

    if file_path.exists() {
        fs::remove_file(&file_path).map_err(|e| format!("Failed to delete image: {}", e))?;
    }

    Ok(())
}

/// List all images in the project's images folder
#[tauri::command]
pub fn list_images(project_path: String) -> Result<Vec<String>, String> {
    let images_dir = PathBuf::from(&project_path).join("images");

    if !images_dir.exists() {
        return Ok(vec![]);
    }

    let mut images = Vec::new();
    let entries =
        fs::read_dir(&images_dir).map_err(|e| format!("Failed to read images directory: {}", e))?;

    for entry in entries.flatten() {
        if let Some(filename) = entry.file_name().to_str() {
            let ext = filename.split('.').next_back().unwrap_or("").to_lowercase();
            if ["png", "jpg", "jpeg", "gif", "webp", "svg"].contains(&ext.as_str()) {
                images.push(format!("images/{}", filename));
            }
        }
    }

    Ok(images)
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;

    fn project() -> (TempDir, String) {
        let dir = TempDir::new().unwrap();
        let path = dir.path().to_string_lossy().to_string();
        (dir, path)
    }

    #[test]
    fn test_save_and_delete_image() {
        let (dir, path) = project();
        let saved = save_image(path.clone(), STANDARD.encode(b"img"), "PNG".to_string()).unwrap();
        assert!(saved.starts_with("images/") && saved.ends_with(".png"));
        assert_eq!(fs::read(dir.path().join(&saved)).unwrap(), b"img");

        delete_image(path, saved.clone()).unwrap();
        assert!(!dir.path().join(&saved).exists());
    }

    #[test]
    fn test_delete_image_rejects_paths_outside_images() {
        let (dir, path) = project();
        fs::create_dir_all(dir.path().join("images")).unwrap();
        let config = dir.path().join("project.json");
        fs::write(&config, "{}").unwrap();

        for bad in [
            "images/../project.json",
            "images//etc/hosts",
            "images/sub/../../project.json",
            "images/..",
            "images/",
            "project.json",
        ] {
            assert!(
                delete_image(path.clone(), bad.to_string()).is_err(),
                "{bad}"
            );
        }
        assert!(config.exists());
    }

    #[test]
    fn test_save_image_rejects_invalid_extension() {
        let (dir, path) = project();
        for bad in ["", "png/../../x", "../x", "p.ng"] {
            assert!(
                save_image(path.clone(), STANDARD.encode(b"img"), bad.to_string()).is_err(),
                "{bad}"
            );
        }
        assert!(!dir.path().join("images").exists());
    }
}
