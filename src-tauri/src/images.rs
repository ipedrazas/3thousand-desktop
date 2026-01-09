use crate::database::generate_id;
use base64::{engine::general_purpose::STANDARD, Engine};
use std::fs;
use std::path::PathBuf;

/// Save an image to the project's images folder
/// Returns the relative path (e.g., "images/abc123.png")
#[tauri::command]
pub fn save_image(
    project_path: String,
    image_data: String,
    extension: String,
) -> Result<String, String> {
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
    let file_path = PathBuf::from(&project_path).join(&relative_path);

    // Safety check: ensure we're only deleting from images folder
    if !relative_path.starts_with("images/") {
        return Err("Invalid image path".to_string());
    }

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
