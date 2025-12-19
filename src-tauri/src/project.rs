use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ProjectConfig {
    pub name: String,
    pub author: String,
    pub created_at: String,
    pub daily_goal: u32,
    #[serde(default)]
    pub manuscript_label: Option<String>, // Custom label for "Manuscript" section
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct SceneInfo {
    pub filename: String,
    pub title: String,
    pub order: u32,
    pub word_count: u32,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ChapterInfo {
    pub filename: String,
    pub title: String,
    pub order: u32,
    pub word_count: u32,
    pub has_scenes: bool,
    pub scenes: Vec<SceneInfo>,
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
        manuscript_label: None,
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

/// Update project config (e.g., manuscript_label)
#[tauri::command]
pub fn update_project_config(path: String, config: ProjectConfig) -> Result<(), String> {
    let project_path = PathBuf::from(&path);
    let config_path = project_path.join("project.json");

    let config_json = serde_json::to_string_pretty(&config).map_err(|e| e.to_string())?;
    fs::write(&config_path, config_json).map_err(|e| e.to_string())?;

    Ok(())
}

/// Delete a project (removes the entire project folder)
#[tauri::command]
pub fn delete_project(path: String, app_data_dir: String) -> Result<(), String> {
    let project_path = PathBuf::from(&path);

    // Remove project folder
    if project_path.exists() {
        fs::remove_dir_all(&project_path).map_err(|e| e.to_string())?;
    }

    // Remove from recent projects
    let recent_path = PathBuf::from(&app_data_dir).join("recent_projects.json");
    if recent_path.exists() {
        let json = fs::read_to_string(&recent_path).map_err(|e| e.to_string())?;
        let mut projects: Vec<RecentProject> = serde_json::from_str(&json).unwrap_or_default();
        projects.retain(|p| p.path != path);
        let json = serde_json::to_string_pretty(&projects).map_err(|e| e.to_string())?;
        fs::write(&recent_path, json).map_err(|e| e.to_string())?;
    }

    Ok(())
}

/// Remove a project from recent projects list (without deleting files)
#[tauri::command]
pub fn remove_from_recent_projects(path: String, app_data_dir: String) -> Result<(), String> {
    let recent_path = PathBuf::from(&app_data_dir).join("recent_projects.json");
    if recent_path.exists() {
        let json = fs::read_to_string(&recent_path).map_err(|e| e.to_string())?;
        let mut projects: Vec<RecentProject> = serde_json::from_str(&json).unwrap_or_default();
        projects.retain(|p| p.path != path);
        let json = serde_json::to_string_pretty(&projects).map_err(|e| e.to_string())?;
        fs::write(&recent_path, json).map_err(|e| e.to_string())?;
    }

    Ok(())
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

/// Add a project to the recent projects list (keeps last 5)
#[tauri::command]
pub fn add_recent_project(
    app_data_dir: String,
    name: String,
    path: String,
) -> Result<(), String> {
    let recent_path = PathBuf::from(&app_data_dir).join("recent_projects.json");

    // Load existing projects
    let mut projects: Vec<RecentProject> = if recent_path.exists() {
        let json = fs::read_to_string(&recent_path).map_err(|e| e.to_string())?;
        serde_json::from_str(&json).unwrap_or_default()
    } else {
        // Ensure app data dir exists
        fs::create_dir_all(&app_data_dir).map_err(|e| e.to_string())?;
        vec![]
    };

    // Remove existing entry with same path (if any)
    projects.retain(|p| p.path != path);

    // Add new entry at the beginning
    projects.insert(0, RecentProject {
        name,
        path,
        last_opened: chrono_lite_now(),
    });

    // Keep only last 5
    projects.truncate(5);

    // Save back
    let json = serde_json::to_string_pretty(&projects).map_err(|e| e.to_string())?;
    fs::write(&recent_path, json).map_err(|e| e.to_string())?;

    Ok(())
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

/// Rename a chapter (updates title in content and renames file)
#[tauri::command]
pub fn rename_chapter(
    project_path: String,
    old_filename: String,
    new_title: String,
) -> Result<String, String> {
    let chapters_dir = PathBuf::from(&project_path).join("chapters");
    let old_path = chapters_dir.join(&old_filename);

    // Read existing content
    let content = fs::read_to_string(&old_path).map_err(|e| e.to_string())?;

    // Update or add h1 heading
    let new_content = if content.lines().any(|l| l.trim().starts_with("# ")) {
        // Replace existing h1
        content
            .lines()
            .map(|line| {
                if line.trim().starts_with("# ") {
                    format!("# {}", new_title)
                } else {
                    line.to_string()
                }
            })
            .collect::<Vec<_>>()
            .join("\n")
    } else {
        // Add h1 at the beginning
        format!("# {}\n\n{}", new_title, content)
    };

    // Generate new filename (keep numeric prefix)
    let prefix = old_filename
        .split('-')
        .next()
        .unwrap_or("001");
    let slug = new_title
        .to_lowercase()
        .chars()
        .map(|c| if c.is_alphanumeric() { c } else { '-' })
        .collect::<String>()
        .split('-')
        .filter(|s| !s.is_empty())
        .collect::<Vec<_>>()
        .join("-");
    let new_filename = format!("{}-{}.md", prefix, slug);
    let new_path = chapters_dir.join(&new_filename);

    // Write to new file
    fs::write(&new_path, &new_content).map_err(|e| e.to_string())?;

    // Remove old file if filename changed
    if old_filename != new_filename {
        fs::remove_file(&old_path).map_err(|e| e.to_string())?;
    }

    Ok(new_filename)
}

/// List all chapters in a project (supports both flat .md files and folders with scenes)
#[tauri::command]
pub fn list_chapters(project_path: String) -> Result<Vec<ChapterInfo>, String> {
    let chapters_dir = PathBuf::from(&project_path).join("chapters");

    let mut chapters: Vec<ChapterInfo> = vec![];

    if let Ok(entries) = fs::read_dir(&chapters_dir) {
        for (index, entry) in entries.enumerate() {
            if let Ok(entry) = entry {
                let path = entry.path();
                let filename = path.file_name()
                    .unwrap_or_default()
                    .to_string_lossy()
                    .to_string();

                if path.is_dir() {
                    // Chapter folder with scenes
                    let scenes = list_scenes_in_folder(&path);
                    let total_word_count: u32 = scenes.iter().map(|s| s.word_count).sum();
                    let title = extract_title_from_folder_name(&filename);

                    chapters.push(ChapterInfo {
                        filename,
                        title,
                        order: index as u32,
                        word_count: total_word_count,
                        has_scenes: true,
                        scenes,
                    });
                } else if path.extension().map_or(false, |ext| ext == "md") {
                    // Flat chapter file
                    let content = fs::read_to_string(&path).unwrap_or_default();
                    let title = extract_title(&content, &filename);
                    let word_count = content.split_whitespace().count() as u32;

                    chapters.push(ChapterInfo {
                        filename,
                        title,
                        order: index as u32,
                        word_count,
                        has_scenes: false,
                        scenes: vec![],
                    });
                }
            }
        }
    }

    // Sort by filename (which should have numeric prefix)
    chapters.sort_by(|a, b| a.filename.cmp(&b.filename));

    Ok(chapters)
}

/// Create a scene in a chapter (converts flat file to folder if needed)
#[tauri::command]
pub fn create_scene(
    project_path: String,
    chapter_filename: String,
    scene_title: String,
) -> Result<String, String> {
    let chapters_dir = PathBuf::from(&project_path).join("chapters");
    let chapter_path = chapters_dir.join(&chapter_filename);

    // Generate scene filename
    let slug = scene_title
        .to_lowercase()
        .chars()
        .map(|c| if c.is_alphanumeric() { c } else { '-' })
        .collect::<String>()
        .split('-')
        .filter(|s| !s.is_empty())
        .collect::<Vec<_>>()
        .join("-");

    if chapter_path.is_dir() {
        // Already a folder - add new scene
        let existing_scenes = list_scenes_in_folder(&chapter_path);
        let next_num = existing_scenes.len() + 1;
        let scene_filename = format!("{:03}-{}.md", next_num, slug);
        let scene_path = chapter_path.join(&scene_filename);
        let content = format!("# {}\n\n", scene_title);
        fs::write(&scene_path, content).map_err(|e| e.to_string())?;
        Ok(scene_filename)
    } else if chapter_path.extension().map_or(false, |ext| ext == "md") {
        // Flat file - convert to folder
        let existing_content = fs::read_to_string(&chapter_path).map_err(|e| e.to_string())?;
        let existing_title = extract_title(&existing_content, &chapter_filename);

        // Create folder (remove .md extension)
        let folder_name = chapter_filename.trim_end_matches(".md");
        let folder_path = chapters_dir.join(folder_name);
        fs::create_dir_all(&folder_path).map_err(|e| e.to_string())?;

        // Move existing content to first scene
        let existing_slug = existing_title
            .to_lowercase()
            .chars()
            .map(|c| if c.is_alphanumeric() { c } else { '-' })
            .collect::<String>()
            .split('-')
            .filter(|s| !s.is_empty())
            .collect::<Vec<_>>()
            .join("-");
        let first_scene_filename = format!("001-{}.md", existing_slug);
        let first_scene_path = folder_path.join(&first_scene_filename);
        fs::write(&first_scene_path, &existing_content).map_err(|e| e.to_string())?;

        // Create new scene
        let new_scene_filename = format!("002-{}.md", slug);
        let new_scene_path = folder_path.join(&new_scene_filename);
        let new_content = format!("# {}\n\n", scene_title);
        fs::write(&new_scene_path, new_content).map_err(|e| e.to_string())?;

        // Remove original file
        fs::remove_file(&chapter_path).map_err(|e| e.to_string())?;

        Ok(new_scene_filename)
    } else {
        Err("Invalid chapter".to_string())
    }
}

/// Read scene content from a chapter folder
#[tauri::command]
pub fn load_scene(
    project_path: String,
    chapter_filename: String,
    scene_filename: String,
) -> Result<String, String> {
    let scene_path = PathBuf::from(&project_path)
        .join("chapters")
        .join(&chapter_filename)
        .join(&scene_filename);

    fs::read_to_string(&scene_path).map_err(|e| e.to_string())
}

/// Save scene content to a chapter folder
#[tauri::command]
pub fn save_scene(
    project_path: String,
    chapter_filename: String,
    scene_filename: String,
    content: String,
) -> Result<u32, String> {
    let scene_path = PathBuf::from(&project_path)
        .join("chapters")
        .join(&chapter_filename)
        .join(&scene_filename);

    fs::write(&scene_path, &content).map_err(|e| e.to_string())?;

    let word_count = content.split_whitespace().count() as u32;
    Ok(word_count)
}

/// Rename a scene within a chapter
#[tauri::command]
pub fn rename_scene(
    project_path: String,
    chapter_filename: String,
    old_scene_filename: String,
    new_title: String,
) -> Result<String, String> {
    let chapter_dir = PathBuf::from(&project_path)
        .join("chapters")
        .join(&chapter_filename);
    let old_path = chapter_dir.join(&old_scene_filename);

    // Read existing content
    let content = fs::read_to_string(&old_path).map_err(|e| e.to_string())?;

    // Update or add h1 heading
    let new_content = if content.lines().any(|l| l.trim().starts_with("# ")) {
        content
            .lines()
            .map(|line| {
                if line.trim().starts_with("# ") {
                    format!("# {}", new_title)
                } else {
                    line.to_string()
                }
            })
            .collect::<Vec<_>>()
            .join("\n")
    } else {
        format!("# {}\n\n{}", new_title, content)
    };

    // Generate new filename (keep numeric prefix)
    let prefix = old_scene_filename
        .split('-')
        .next()
        .unwrap_or("001");
    let slug = new_title
        .to_lowercase()
        .chars()
        .map(|c| if c.is_alphanumeric() { c } else { '-' })
        .collect::<String>()
        .split('-')
        .filter(|s| !s.is_empty())
        .collect::<Vec<_>>()
        .join("-");
    let new_filename = format!("{}-{}.md", prefix, slug);
    let new_path = chapter_dir.join(&new_filename);

    // Write to new file
    fs::write(&new_path, &new_content).map_err(|e| e.to_string())?;

    // Remove old file if filename changed
    if old_scene_filename != new_filename {
        fs::remove_file(&old_path).map_err(|e| e.to_string())?;
    }

    Ok(new_filename)
}

/// Delete a scene from a chapter
#[tauri::command]
pub fn delete_scene(
    project_path: String,
    chapter_filename: String,
    scene_filename: String,
) -> Result<(), String> {
    let scene_path = PathBuf::from(&project_path)
        .join("chapters")
        .join(&chapter_filename)
        .join(&scene_filename);

    fs::remove_file(&scene_path).map_err(|e| e.to_string())
}

/// Reorder chapters by renaming with new numeric prefixes
#[tauri::command]
pub fn reorder_chapters(
    project_path: String,
    filenames: Vec<String>,
) -> Result<Vec<String>, String> {
    let chapters_dir = PathBuf::from(&project_path).join("chapters");
    let mut new_filenames: Vec<String> = Vec::new();

    // First pass: rename to temporary names to avoid conflicts
    let mut temp_names: Vec<(PathBuf, PathBuf)> = Vec::new();
    for filename in &filenames {
        let old_path = chapters_dir.join(filename);
        let temp_name = format!("__temp__{}", filename);
        let temp_path = chapters_dir.join(&temp_name);
        if old_path.exists() {
            fs::rename(&old_path, &temp_path).map_err(|e| e.to_string())?;
            temp_names.push((temp_path, chapters_dir.join(filename)));
        }
    }

    // Second pass: rename with new numeric prefixes
    for (index, (temp_path, _)) in temp_names.iter().enumerate() {
        let original_filename = temp_path
            .file_name()
            .unwrap_or_default()
            .to_string_lossy()
            .replace("__temp__", "");

        // Extract the name part (after the numeric prefix)
        let name_part = original_filename
            .split('-')
            .skip(1)
            .collect::<Vec<_>>()
            .join("-");

        // Handle both files (.md) and folders
        let new_prefix = format!("{:03}", index + 1);
        let new_filename = if name_part.is_empty() {
            // Fallback if no name part found
            if temp_path.is_dir() {
                format!("{}-chapter", new_prefix)
            } else {
                format!("{}-chapter.md", new_prefix)
            }
        } else {
            format!("{}-{}", new_prefix, name_part)
        };

        let new_path = chapters_dir.join(&new_filename);
        fs::rename(temp_path, &new_path).map_err(|e| e.to_string())?;
        new_filenames.push(new_filename);
    }

    Ok(new_filenames)
}

/// Reorder scenes within a chapter by renaming with new numeric prefixes
#[tauri::command]
pub fn reorder_scenes(
    project_path: String,
    chapter_filename: String,
    scene_filenames: Vec<String>,
) -> Result<Vec<String>, String> {
    let chapter_dir = PathBuf::from(&project_path)
        .join("chapters")
        .join(&chapter_filename);

    if !chapter_dir.is_dir() {
        return Err("Chapter is not a folder".to_string());
    }

    let mut new_filenames: Vec<String> = Vec::new();

    // First pass: rename to temporary names to avoid conflicts
    let mut temp_names: Vec<PathBuf> = Vec::new();
    for filename in &scene_filenames {
        let old_path = chapter_dir.join(filename);
        let temp_name = format!("__temp__{}", filename);
        let temp_path = chapter_dir.join(&temp_name);
        if old_path.exists() {
            fs::rename(&old_path, &temp_path).map_err(|e| e.to_string())?;
            temp_names.push(temp_path);
        }
    }

    // Second pass: rename with new numeric prefixes
    for (index, temp_path) in temp_names.iter().enumerate() {
        let original_filename = temp_path
            .file_name()
            .unwrap_or_default()
            .to_string_lossy()
            .replace("__temp__", "");

        // Extract the name part (after the numeric prefix, before .md)
        let name_without_ext = original_filename.trim_end_matches(".md");
        let name_part = name_without_ext
            .split('-')
            .skip(1)
            .collect::<Vec<_>>()
            .join("-");

        let new_prefix = format!("{:03}", index + 1);
        let new_filename = if name_part.is_empty() {
            format!("{}-scene.md", new_prefix)
        } else {
            format!("{}-{}.md", new_prefix, name_part)
        };

        let new_path = chapter_dir.join(&new_filename);
        fs::rename(temp_path, &new_path).map_err(|e| e.to_string())?;
        new_filenames.push(new_filename);
    }

    Ok(new_filenames)
}

/// List scenes within a chapter folder
fn list_scenes_in_folder(folder_path: &PathBuf) -> Vec<SceneInfo> {
    let mut scenes: Vec<SceneInfo> = vec![];

    if let Ok(entries) = fs::read_dir(folder_path) {
        for (index, entry) in entries.enumerate() {
            if let Ok(entry) = entry {
                let path = entry.path();
                if path.extension().map_or(false, |ext| ext == "md") {
                    let filename = path.file_name()
                        .unwrap_or_default()
                        .to_string_lossy()
                        .to_string();

                    let content = fs::read_to_string(&path).unwrap_or_default();
                    let title = extract_title(&content, &filename);
                    let word_count = content.split_whitespace().count() as u32;

                    scenes.push(SceneInfo {
                        filename,
                        title,
                        order: index as u32,
                        word_count,
                    });
                }
            }
        }
    }

    // Sort by filename (numeric prefix)
    scenes.sort_by(|a, b| a.filename.cmp(&b.filename));
    scenes
}

/// Extract title from folder name (e.g., "001-chapter-one" -> "Chapter One")
fn extract_title_from_folder_name(folder_name: &str) -> String {
    folder_name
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
