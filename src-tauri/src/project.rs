use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;

#[derive(Debug, Serialize, Deserialize)]
pub struct ProjectConfig {
    pub name: String,
    pub author: String,
    pub created_at: String,
    pub daily_goal: u32,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ChapterInfo {
    pub filename: String,
    pub title: String,
    pub order: u32,
    pub word_count: u32,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct RecentProject {
    pub name: String,
    pub path: String,
    pub last_opened: String,
}

/// Create a new project in the specified directory
#[tauri::command]
pub fn create_project(
    path: String,
    name: String,
    author: String,
) -> Result<String, String> {
    let project_path = PathBuf::from(&path);

    // Create project directory structure
    let chapters_dir = project_path.join("chapters");
    fs::create_dir_all(&chapters_dir).map_err(|e| e.to_string())?;

    // Create project.json
    let config = ProjectConfig {
        name: name.clone(),
        author,
        created_at: chrono_lite_now(),
        daily_goal: 500,
    };

    let config_path = project_path.join("project.json");
    let config_json = serde_json::to_string_pretty(&config).map_err(|e| e.to_string())?;
    fs::write(&config_path, config_json).map_err(|e| e.to_string())?;

    // Create first chapter
    let first_chapter = chapters_dir.join("001-chapter-one.md");
    fs::write(&first_chapter, "# Chapter One\n\n").map_err(|e| e.to_string())?;

    Ok(path)
}

/// Open an existing project and return its config
#[tauri::command]
pub fn open_project(path: String) -> Result<ProjectConfig, String> {
    let project_path = PathBuf::from(&path);
    let config_path = project_path.join("project.json");

    let config_json = fs::read_to_string(&config_path).map_err(|e| e.to_string())?;
    let config: ProjectConfig = serde_json::from_str(&config_json).map_err(|e| e.to_string())?;

    Ok(config)
}

/// Get list of recent projects (stored in app data dir)
#[tauri::command]
pub fn get_recent_projects(app_data_dir: String) -> Result<Vec<RecentProject>, String> {
    let recent_path = PathBuf::from(&app_data_dir).join("recent_projects.json");

    if !recent_path.exists() {
        return Ok(vec![]);
    }

    let json = fs::read_to_string(&recent_path).map_err(|e| e.to_string())?;
    let projects: Vec<RecentProject> = serde_json::from_str(&json).map_err(|e| e.to_string())?;

    Ok(projects)
}

/// Save chapter content to markdown file
#[tauri::command]
pub fn save_chapter(
    project_path: String,
    filename: String,
    content: String,
) -> Result<u32, String> {
    let chapter_path = PathBuf::from(&project_path)
        .join("chapters")
        .join(&filename);

    fs::write(&chapter_path, &content).map_err(|e| e.to_string())?;

    // Return word count
    let word_count = content.split_whitespace().count() as u32;
    Ok(word_count)
}

/// Read chapter content from markdown file
#[tauri::command]
pub fn read_chapter(project_path: String, filename: String) -> Result<String, String> {
    let chapter_path = PathBuf::from(&project_path)
        .join("chapters")
        .join(&filename);

    fs::read_to_string(&chapter_path).map_err(|e| e.to_string())
}

/// Delete a chapter file
#[tauri::command]
pub fn delete_chapter(project_path: String, filename: String) -> Result<(), String> {
    let chapter_path = PathBuf::from(&project_path)
        .join("chapters")
        .join(&filename);

    fs::remove_file(&chapter_path).map_err(|e| e.to_string())
}

/// List all chapters in a project
#[tauri::command]
pub fn list_chapters(project_path: String) -> Result<Vec<ChapterInfo>, String> {
    let chapters_dir = PathBuf::from(&project_path).join("chapters");

    let mut chapters: Vec<ChapterInfo> = vec![];

    if let Ok(entries) = fs::read_dir(&chapters_dir) {
        for (index, entry) in entries.enumerate() {
            if let Ok(entry) = entry {
                let path = entry.path();
                if path.extension().map_or(false, |ext| ext == "md") {
                    let filename = path.file_name()
                        .unwrap_or_default()
                        .to_string_lossy()
                        .to_string();

                    // Read file to get title and word count
                    let content = fs::read_to_string(&path).unwrap_or_default();
                    let title = extract_title(&content, &filename);
                    let word_count = content.split_whitespace().count() as u32;

                    chapters.push(ChapterInfo {
                        filename,
                        title,
                        order: index as u32,
                        word_count,
                    });
                }
            }
        }
    }

    // Sort by filename (which should have numeric prefix)
    chapters.sort_by(|a, b| a.filename.cmp(&b.filename));

    Ok(chapters)
}

/// Extract title from markdown content (first h1) or derive from filename
fn extract_title(content: &str, filename: &str) -> String {
    // Look for first h1 heading
    for line in content.lines() {
        let trimmed = line.trim();
        if trimmed.starts_with("# ") {
            return trimmed[2..].to_string();
        }
    }

    // Fall back to filename without extension and prefix
    filename
        .trim_end_matches(".md")
        .split('-')
        .skip(1)
        .collect::<Vec<_>>()
        .join(" ")
        .split_whitespace()
        .map(|w| {
            let mut chars = w.chars();
            match chars.next() {
                None => String::new(),
                Some(first) => first.to_uppercase().chain(chars).collect(),
            }
        })
        .collect::<Vec<_>>()
        .join(" ")
}

/// Simple timestamp without external crate
fn chrono_lite_now() -> String {
    use std::time::{SystemTime, UNIX_EPOCH};
    let duration = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default();
    format!("{}", duration.as_secs())
}
