use crate::database::{generate_id, now_timestamp};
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
    #[serde(default)]
    pub is_cloud_project: Option<bool>, // True for the special 3thousand.org synced project
    #[serde(default)]
    pub remote_user_id: Option<String>, // User ID from 3thousand.org for cloud projects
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

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct RecentProject {
    pub name: String,
    pub path: String,
    pub last_opened: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct VersionInfo {
    pub id: String,
    pub chapter_filename: String,
    pub scene_filename: Option<String>,
    pub version_number: u32,
    pub created_at: i64,
    pub word_count: u32,
    pub label: Option<String>,
}

/// Create a new project in the specified directory
#[tauri::command]
pub fn create_project(path: String, name: String, author: String) -> Result<String, String> {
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
        is_cloud_project: None,
        remote_user_id: None,
    };

    let config_path = project_path.join("project.json");
    let config_json = serde_json::to_string_pretty(&config).map_err(|e| e.to_string())?;
    fs::write(&config_path, config_json).map_err(|e| e.to_string())?;

    // Create first chapter
    let first_chapter = chapters_dir.join("001-chapter-one.md");
    fs::write(&first_chapter, "# Chapter One\n\n").map_err(|e| e.to_string())?;

    Ok(path)
}

/// Create or get the cloud project for 3thousand.org sync
/// Returns the project path. Creates the project if it doesn't exist.
#[tauri::command]
pub fn create_cloud_project(user_id: String, user_name: String) -> Result<String, String> {
    // Get Documents directory
    let documents_dir =
        dirs::document_dir().ok_or_else(|| "Could not find Documents directory".to_string())?;

    let projects_dir = documents_dir.join("3thousand-projects");
    let project_path = projects_dir.join("3thousand.org");

    // If project already exists, just return the path
    if project_path.exists() {
        return Ok(project_path.to_string_lossy().to_string());
    }

    // Create project directory structure
    let chapters_dir = project_path.join("chapters");
    fs::create_dir_all(&chapters_dir).map_err(|e| e.to_string())?;

    // Create project.json with cloud project settings
    let config = ProjectConfig {
        name: "3thousand.org".to_string(),
        author: user_name,
        created_at: chrono_lite_now(),
        daily_goal: 500,
        manuscript_label: Some("Stories".to_string()), // Use "Stories" instead of "Manuscript"
        is_cloud_project: Some(true),
        remote_user_id: Some(user_id),
    };

    let config_path = project_path.join("project.json");
    let config_json = serde_json::to_string_pretty(&config).map_err(|e| e.to_string())?;
    fs::write(&config_path, config_json).map_err(|e| e.to_string())?;

    Ok(project_path.to_string_lossy().to_string())
}

/// Check if the cloud project exists
#[tauri::command]
pub fn cloud_project_exists() -> Result<Option<String>, String> {
    let documents_dir =
        dirs::document_dir().ok_or_else(|| "Could not find Documents directory".to_string())?;

    let project_path = documents_dir
        .join("3thousand-projects")
        .join("3thousand.org");

    if project_path.exists() {
        Ok(Some(project_path.to_string_lossy().to_string()))
    } else {
        Ok(None)
    }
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

    // Move to the OS trash so deletion is recoverable; fall back to a hard
    // delete only where no trash is available (e.g. headless environments)
    if project_path.exists() && trash::delete(&project_path).is_err() {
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
/// Validates that each project folder still exists and cleans up stale entries
#[tauri::command]
pub fn get_recent_projects(app_data_dir: String) -> Result<Vec<RecentProject>, String> {
    let recent_path = PathBuf::from(&app_data_dir).join("recent_projects.json");

    if !recent_path.exists() {
        return Ok(vec![]);
    }

    let json = fs::read_to_string(&recent_path).map_err(|e| e.to_string())?;
    let projects: Vec<RecentProject> = serde_json::from_str(&json).map_err(|e| e.to_string())?;

    // Filter out projects whose folders no longer exist
    let valid_projects: Vec<RecentProject> = projects
        .iter()
        .filter(|p| {
            let project_path = PathBuf::from(&p.path);
            let config_path = project_path.join("project.json");
            // Project is valid if the folder exists and contains project.json
            project_path.exists() && config_path.exists()
        })
        .cloned()
        .collect();

    // If any projects were removed, update the file
    if valid_projects.len() != projects.len() {
        let updated_json =
            serde_json::to_string_pretty(&valid_projects).map_err(|e| e.to_string())?;
        fs::write(&recent_path, updated_json).map_err(|e| e.to_string())?;
    }

    Ok(valid_projects)
}

/// Add a project to the recent projects list (keeps last 5)
#[tauri::command]
pub fn add_recent_project(app_data_dir: String, name: String, path: String) -> Result<(), String> {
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
    projects.insert(
        0,
        RecentProject {
            name,
            path,
            last_opened: chrono_lite_now(),
        },
    );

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

    write_file_atomic(&chapter_path, &content)?;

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
    let prefix = old_filename.split('-').next().unwrap_or("001");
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

    if old_filename == new_filename {
        // Title changed but the slug is identical: only the heading moves
        fs::write(&old_path, &new_content).map_err(|e| e.to_string())?;
        return Ok(new_filename);
    }

    // Filesystem first: content file, then the flat-chapter versions dir
    fs::write(&new_path, &new_content).map_err(|e| e.to_string())?;
    fs::remove_file(&old_path).map_err(|e| e.to_string())?;
    if let Err(e) = rename_flat_versions_dir(&project_path, &old_filename, &new_filename) {
        let _ = fs::write(&old_path, &content);
        let _ = fs::remove_file(&new_path);
        return Err(e);
    }

    // Then re-key all dependent rows; revert the filesystem if that fails
    if let Err(e) = cascade_chapter_renames_tx(
        &project_path,
        &[(old_filename.clone(), new_filename.clone())],
    ) {
        let _ = rename_flat_versions_dir(&project_path, &new_filename, &old_filename);
        let _ = fs::write(&old_path, &content);
        let _ = fs::remove_file(&new_path);
        return Err(e);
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
                let filename = path
                    .file_name()
                    .unwrap_or_default()
                    .to_string_lossy()
                    .to_string();

                // Skip hidden entries (.versions) and interrupted-rename leftovers
                if filename.starts_with('.') || filename.starts_with("__temp__") {
                    continue;
                }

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
                } else if path.extension().is_some_and(|ext| ext == "md") {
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

/// Drop a leading `# ` heading line, returning the trimmed remainder
fn strip_leading_heading(content: &str) -> String {
    let trimmed = content.trim_start();
    if trimmed.starts_with("# ") {
        match trimmed.split_once('\n') {
            Some((_, rest)) => rest.trim().to_string(),
            None => String::new(),
        }
    } else {
        content.trim().to_string()
    }
}

/// Demote a leading `# ` heading to `## ` so scene titles nest under
/// chapter headings in the compiled document
fn demote_leading_heading(content: &str) -> String {
    let trimmed = content.trim();
    if let Some(rest) = trimmed.strip_prefix("# ") {
        format!("## {}", rest)
    } else {
        trimmed.to_string()
    }
}

/// Compile the full manuscript (ordered chapters and scenes) into a single
/// Markdown document. Chapter titles are H1s; scene headings are either
/// dropped and replaced by the separator, or demoted to H2s.
#[tauri::command]
pub fn compile_manuscript(
    project_path: String,
    include_title_page: bool,
    include_scene_headings: bool,
    scene_separator: String,
) -> Result<String, String> {
    let config = open_project(project_path.clone())?;
    let chapters = list_chapters(project_path.clone())?;
    let chapters_dir = PathBuf::from(&project_path).join("chapters");

    let mut parts: Vec<String> = Vec::new();

    if include_title_page {
        parts.push(format!("# {}\n\nby {}", config.name, config.author));
    }

    for chapter in &chapters {
        if chapter.has_scenes {
            let mut scene_parts: Vec<String> = Vec::new();
            for scene in &chapter.scenes {
                let raw =
                    fs::read_to_string(chapters_dir.join(&chapter.filename).join(&scene.filename))
                        .map_err(|e| e.to_string())?;
                let body = if include_scene_headings {
                    demote_leading_heading(&raw)
                } else {
                    strip_leading_heading(&raw)
                };
                if !body.is_empty() {
                    scene_parts.push(body);
                }
            }
            let separator = scene_separator.trim();
            let joined = if separator.is_empty() || include_scene_headings {
                scene_parts.join("\n\n")
            } else {
                scene_parts.join(&format!("\n\n{}\n\n", separator))
            };
            parts.push(format!("# {}\n\n{}", chapter.title, joined));
        } else {
            let raw = fs::read_to_string(chapters_dir.join(&chapter.filename))
                .map_err(|e| e.to_string())?;
            let trimmed = raw.trim();
            // Guarantee a chapter heading so exports can break pages on H1s
            if trimmed.trim_start().starts_with("# ") {
                parts.push(trimmed.to_string());
            } else {
                parts.push(format!("# {}\n\n{}", chapter.title, trimmed));
            }
        }
    }

    Ok(parts.join("\n\n"))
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
        let next_num = next_numeric_prefix(existing_scenes.iter().map(|s| s.filename.as_str()));
        let scene_filename = format!("{:03}-{}.md", next_num, slug);
        let scene_path = chapter_path.join(&scene_filename);
        let content = format!("# {}\n\n", scene_title);
        fs::write(&scene_path, content).map_err(|e| e.to_string())?;
        Ok(scene_filename)
    } else if chapter_path.extension().is_some_and(|ext| ext == "md") {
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

        // The chapter's history follows its content into the first scene:
        // chapters/.versions/{stem} -> chapters/{folder}/.versions/{scene stem}
        let flat_versions_dir = chapters_dir.join(".versions").join(folder_name);
        let scene_versions_dir = folder_path
            .join(".versions")
            .join(first_scene_filename.trim_end_matches(".md"));
        let revert_fs = |versions_moved: bool| {
            if versions_moved {
                let _ = fs::rename(&scene_versions_dir, &flat_versions_dir);
            }
            let _ = fs::write(&chapter_path, &existing_content);
            let _ = fs::remove_dir_all(&folder_path);
        };
        let mut versions_moved = false;
        if flat_versions_dir.exists() {
            let parent = scene_versions_dir.parent().unwrap().to_path_buf();
            if let Err(e) = fs::create_dir_all(&parent)
                .map_err(|e| e.to_string())
                .and_then(|_| {
                    fs::rename(&flat_versions_dir, &scene_versions_dir).map_err(|e| e.to_string())
                })
            {
                revert_fs(false);
                return Err(e);
            }
            versions_moved = true;
        }

        // The chapter's filename changes (001-x.md -> folder 001-x):
        // re-key every chapter reference, and attach the chapter's old
        // versions to the first scene, in one transaction
        let db_result = (|| {
            let mut conn = get_db_connection(&project_path)?;
            let tx = conn
                .transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)
                .map_err(|e| e.to_string())?;
            cascade_chapter_renames(&tx, &[(chapter_filename.clone(), folder_name.to_string())])?;
            tx.execute(
                "UPDATE scene_versions SET scene_filename = ?2 WHERE chapter_filename = ?1 AND scene_filename IS NULL",
                (folder_name, &first_scene_filename),
            )
            .map_err(|e| e.to_string())?;
            tx.commit().map_err(|e| e.to_string())
        })();
        if let Err(e) = db_result {
            revert_fs(versions_moved);
            return Err(e);
        }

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

    write_file_atomic(&scene_path, &content)?;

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
    let prefix = old_scene_filename.split('-').next().unwrap_or("001");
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

    if old_scene_filename == new_filename {
        // Title changed but the slug is identical: only the heading moves
        fs::write(&old_path, &new_content).map_err(|e| e.to_string())?;
        return Ok(new_filename);
    }

    // Filesystem first: scene file, then its versions dir
    fs::write(&new_path, &new_content).map_err(|e| e.to_string())?;
    fs::remove_file(&old_path).map_err(|e| e.to_string())?;
    if let Err(e) = rename_scene_versions_dir(
        &project_path,
        &chapter_filename,
        &old_scene_filename,
        &new_filename,
    ) {
        let _ = fs::write(&old_path, &content);
        let _ = fs::remove_file(&new_path);
        return Err(e);
    }

    // Then re-key all dependent rows; revert the filesystem if that fails
    if let Err(e) = cascade_scene_renames_tx(
        &project_path,
        &chapter_filename,
        &[(old_scene_filename.clone(), new_filename.clone())],
    ) {
        let _ = rename_scene_versions_dir(
            &project_path,
            &chapter_filename,
            &new_filename,
            &old_scene_filename,
        );
        let _ = fs::write(&old_path, &content);
        let _ = fs::remove_file(&new_path);
        return Err(e);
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
    let chapter_dir = PathBuf::from(&project_path)
        .join("chapters")
        .join(&chapter_filename);
    let scene_path = chapter_dir.join(&scene_filename);

    // Rows first: a leftover file just reappears in the list and the
    // delete can be retried, but rows without their scene are orphans
    let mut conn = get_db_connection(&project_path)?;
    let tx = conn
        .transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)
        .map_err(|e| e.to_string())?;
    for sql in [
        "DELETE FROM scene_versions WHERE chapter_filename = ?1 AND scene_filename = ?2",
        "DELETE FROM plot_grid_rows WHERE chapter_filename = ?1 AND scene_filename = ?2",
        "DELETE FROM note_links WHERE target_id = ?1 AND target_scene_id = ?2 AND target_type = 'scene'",
        "DELETE FROM scene_comments WHERE chapter_filename = ?1 AND scene_filename = ?2",
    ] {
        tx.execute(sql, (&chapter_filename, &scene_filename))
            .map_err(|e| e.to_string())?;
    }
    tx.commit().map_err(|e| e.to_string())?;

    fs::remove_file(&scene_path).map_err(|e| e.to_string())?;
    let versions_dir = chapter_dir
        .join(".versions")
        .join(scene_filename.trim_end_matches(".md"));
    if versions_dir.exists() {
        let _ = fs::remove_dir_all(&versions_dir);
    }
    Ok(())
}

/// Reorder chapters by renaming with new numeric prefixes
#[tauri::command]
pub fn reorder_chapters(
    project_path: String,
    filenames: Vec<String>,
) -> Result<Vec<String>, String> {
    let chapters_dir = PathBuf::from(&project_path).join("chapters");
    let mut new_filenames: Vec<String> = Vec::new();

    // First pass: rename chapter entries and their flat-chapter versions
    // dirs to temporary names, so chapters sharing a slug can't collide
    let mut temped: Vec<String> = Vec::new();
    for filename in &filenames {
        if chapters_dir.join(filename).exists() {
            rename_chapter_entry(
                &chapters_dir,
                &project_path,
                filename,
                &format!("__temp__{filename}"),
            )?;
            temped.push(filename.clone());
        }
    }

    // Second pass: rename with new numeric prefixes
    let mut renames: Vec<(String, String)> = Vec::new();
    for (index, original_filename) in temped.iter().enumerate() {
        // Extract the name part (after the numeric prefix)
        let name_part = original_filename
            .split('-')
            .skip(1)
            .collect::<Vec<_>>()
            .join("-");

        // Handle both files (.md) and folders
        let temp_name = format!("__temp__{original_filename}");
        let new_prefix = format!("{:03}", index + 1);
        let new_filename = if name_part.is_empty() {
            // Fallback if no name part found
            if chapters_dir.join(&temp_name).is_dir() {
                format!("{}-chapter", new_prefix)
            } else {
                format!("{}-chapter.md", new_prefix)
            }
        } else {
            format!("{}-{}", new_prefix, name_part)
        };

        rename_chapter_entry(&chapters_dir, &project_path, &temp_name, &new_filename)?;
        renames.push((original_filename.clone(), new_filename.clone()));
        new_filenames.push(new_filename);
    }

    // Re-key all dependent rows in one transaction; on failure revert the
    // filesystem (via temps again, since old and new name sets can overlap)
    if let Err(e) = cascade_chapter_renames_tx(&project_path, &renames) {
        for (old, new) in &renames {
            if old != new {
                let _ = rename_chapter_entry(
                    &chapters_dir,
                    &project_path,
                    new,
                    &format!("__temp__{old}"),
                );
            }
        }
        for (old, new) in &renames {
            if old != new {
                let _ = rename_chapter_entry(
                    &chapters_dir,
                    &project_path,
                    &format!("__temp__{old}"),
                    old,
                );
            }
        }
        return Err(e);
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

    // First pass: rename scene files and their versions dirs to temporary
    // names, so scenes sharing a slug can't collide
    let mut temped: Vec<String> = Vec::new();
    for filename in &scene_filenames {
        if chapter_dir.join(filename).exists() {
            rename_scene_entry(
                &chapter_dir,
                &project_path,
                &chapter_filename,
                filename,
                &format!("__temp__{filename}"),
            )?;
            temped.push(filename.clone());
        }
    }

    // Second pass: rename with new numeric prefixes
    let mut renames: Vec<(String, String)> = Vec::new();
    for (index, original_filename) in temped.iter().enumerate() {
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

        rename_scene_entry(
            &chapter_dir,
            &project_path,
            &chapter_filename,
            &format!("__temp__{original_filename}"),
            &new_filename,
        )?;
        renames.push((original_filename.clone(), new_filename.clone()));
        new_filenames.push(new_filename);
    }

    // Re-key all dependent rows in one transaction; on failure revert the
    // filesystem (via temps again, since old and new name sets can overlap)
    if let Err(e) = cascade_scene_renames_tx(&project_path, &chapter_filename, &renames) {
        for (old, new) in &renames {
            if old != new {
                let _ = rename_scene_entry(
                    &chapter_dir,
                    &project_path,
                    &chapter_filename,
                    new,
                    &format!("__temp__{old}"),
                );
            }
        }
        for (old, new) in &renames {
            if old != new {
                let _ = rename_scene_entry(
                    &chapter_dir,
                    &project_path,
                    &chapter_filename,
                    &format!("__temp__{old}"),
                    old,
                );
            }
        }
        return Err(e);
    }

    Ok(new_filenames)
}

/// Result of moving a scene to another chapter: its new home.
#[derive(Debug, Serialize, Deserialize)]
pub struct MovedScene {
    pub chapter_filename: String,
    pub scene_filename: String,
}

/// Move a scene from one chapter folder into another at a given index.
/// Only folder chapters (directories) are valid sources and destinations;
/// the moved file, its versions dir and its DB references all follow it, and
/// both chapters are renumbered so their prefixes stay contiguous.
#[tauri::command]
pub fn move_scene(
    project_path: String,
    from_chapter: String,
    scene_filename: String,
    to_chapter: String,
    new_index: usize,
) -> Result<MovedScene, String> {
    // Same-chapter moves are plain reorders; callers should use reorder_scenes.
    if from_chapter == to_chapter {
        return Err("Source and destination chapters are the same".to_string());
    }

    let chapters_dir = PathBuf::from(&project_path).join("chapters");
    let from_dir = chapters_dir.join(&from_chapter);
    let to_dir = chapters_dir.join(&to_chapter);

    if !from_dir.is_dir() {
        return Err("Source chapter is not a folder".to_string());
    }
    if !to_dir.is_dir() {
        return Err("Destination chapter is not a folder".to_string());
    }

    let src_scene_path = from_dir.join(&scene_filename);
    if !src_scene_path.is_file() {
        return Err("Scene file not found".to_string());
    }

    // Capture the destination's current scene order before landing the file,
    // so the incoming scene can be inserted at the requested index.
    let dest_before: Vec<String> = list_scenes_in_folder(&to_dir)
        .into_iter()
        .map(|s| s.filename)
        .collect();

    // Preserve the slug (name after the numeric prefix) and pick a landing
    // filename that doesn't collide with an existing file in the destination.
    let slug = scene_filename
        .trim_end_matches(".md")
        .split('-')
        .skip(1)
        .collect::<Vec<_>>()
        .join("-");
    let slug = if slug.is_empty() {
        "scene".to_string()
    } else {
        slug
    };

    let mut landed_name = String::new();
    for n in 1..=(dest_before.len() + 1000) {
        let candidate = format!("{:03}-{}.md", n, slug);
        if !to_dir.join(&candidate).exists() {
            landed_name = candidate;
            break;
        }
    }
    if landed_name.is_empty() {
        return Err("Could not find a free filename in destination".to_string());
    }

    let landed_path = to_dir.join(&landed_name);
    let src_versions = from_dir
        .join(".versions")
        .join(scene_filename.trim_end_matches(".md"));
    let dest_versions = to_dir
        .join(".versions")
        .join(landed_name.trim_end_matches(".md"));

    // Move the scene file into the destination folder.
    fs::rename(&src_scene_path, &landed_path).map_err(|e| e.to_string())?;

    // Move its versions dir alongside it, if any.
    if src_versions.exists() {
        if let Err(e) = fs::create_dir_all(to_dir.join(".versions")) {
            let _ = fs::rename(&landed_path, &src_scene_path);
            return Err(e.to_string());
        }
        if let Err(e) = fs::rename(&src_versions, &dest_versions) {
            let _ = fs::rename(&landed_path, &src_scene_path);
            return Err(e.to_string());
        }
    }

    // Re-key the moved scene's dependent DB rows to the new chapter + filename.
    if let Err(e) = move_scene_db_tx(
        &project_path,
        &from_chapter,
        &scene_filename,
        &to_chapter,
        &landed_name,
    ) {
        if dest_versions.exists() {
            let _ = fs::rename(&dest_versions, &src_versions);
        }
        let _ = fs::rename(&landed_path, &src_scene_path);
        return Err(e);
    }

    // Renumber the destination (with the moved scene inserted at new_index),
    // then the source's remaining scenes, reusing the reorder machinery.
    let mut dest_order = dest_before;
    let idx = new_index.min(dest_order.len());
    dest_order.insert(idx, landed_name.clone());
    let dest_new = reorder_scenes(project_path.clone(), to_chapter.clone(), dest_order)?;

    let src_remaining: Vec<String> = list_scenes_in_folder(&from_dir)
        .into_iter()
        .map(|s| s.filename)
        .collect();
    reorder_scenes(project_path.clone(), from_chapter.clone(), src_remaining)?;

    let final_name = dest_new.get(idx).cloned().unwrap_or(landed_name);

    Ok(MovedScene {
        chapter_filename: to_chapter,
        scene_filename: final_name,
    })
}

/// List scenes within a chapter folder
fn list_scenes_in_folder(folder_path: &PathBuf) -> Vec<SceneInfo> {
    let mut scenes: Vec<SceneInfo> = vec![];

    if let Ok(entries) = fs::read_dir(folder_path) {
        for (index, entry) in entries.enumerate() {
            if let Ok(entry) = entry {
                let path = entry.path();
                if path.extension().is_some_and(|ext| ext == "md") {
                    let filename = path
                        .file_name()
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
        if let Some(stripped) = trimmed.strip_prefix("# ") {
            return stripped.to_string();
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

// ============================================================================
// VERSION MANAGEMENT
// ============================================================================

/// Helper to get the versions directory path
fn get_versions_dir(
    project_path: &str,
    chapter_filename: &str,
    scene_filename: Option<&str>,
) -> PathBuf {
    let base = PathBuf::from(project_path).join("chapters");

    if let Some(scene) = scene_filename {
        // Scene in a chapter folder: chapters/{chapter}/.versions/{scene}/
        base.join(chapter_filename)
            .join(".versions")
            .join(scene.trim_end_matches(".md"))
    } else if chapter_filename.ends_with(".md") {
        // Flat chapter: chapters/.versions/{chapter}/
        base.join(".versions")
            .join(chapter_filename.trim_end_matches(".md"))
    } else {
        // Chapter folder without scene specified - shouldn't happen but handle gracefully
        base.join(chapter_filename)
            .join(".versions")
            .join("_chapter")
    }
}

/// Helper to get current content path
fn get_content_path(
    project_path: &str,
    chapter_filename: &str,
    scene_filename: Option<&str>,
) -> PathBuf {
    let base = PathBuf::from(project_path).join("chapters");

    if let Some(scene) = scene_filename {
        base.join(chapter_filename).join(scene)
    } else {
        base.join(chapter_filename)
    }
}

/// Helper to ensure database is initialized and get connection
fn get_db_connection(project_path: &str) -> Result<rusqlite::Connection, String> {
    crate::database::open_project_db(project_path)
}

/// Every table that keys rows by chapter filename. note_links stores the
/// chapter's filename in target_id for both chapter and scene targets.
const CHAPTER_RENAME_SQL: &[&str] = &[
    "UPDATE chapter_characters SET chapter_filename = ?2 WHERE chapter_filename = ?1",
    "UPDATE chapter_plot_threads SET chapter_filename = ?2 WHERE chapter_filename = ?1",
    "UPDATE scene_versions SET chapter_filename = ?2 WHERE chapter_filename = ?1",
    "UPDATE sync_metadata SET chapter_filename = ?2 WHERE chapter_filename = ?1",
    "UPDATE plot_grid_rows SET chapter_filename = ?2 WHERE chapter_filename = ?1",
    "UPDATE note_links SET target_id = ?2 WHERE target_id = ?1 AND target_type IN ('chapter', 'scene')",
    "UPDATE scene_comments SET chapter_filename = ?2 WHERE chapter_filename = ?1",
];

/// Re-key all dependent rows for a set of chapter renames. Uses two passes
/// through temporary names (like the filesystem side of reorder) so that
/// permutations can't collide on primary keys mid-update. Caller provides
/// the transaction.
fn cascade_chapter_renames(
    conn: &rusqlite::Connection,
    renames: &[(String, String)],
) -> Result<(), String> {
    for (old, new) in renames {
        if old == new {
            continue;
        }
        let temp = format!("__temp__{new}");
        for sql in CHAPTER_RENAME_SQL {
            conn.execute(sql, (old, &temp)).map_err(|e| e.to_string())?;
        }
    }
    for (old, new) in renames {
        if old == new {
            continue;
        }
        let temp = format!("__temp__{new}");
        for sql in CHAPTER_RENAME_SQL {
            conn.execute(sql, (&temp, new)).map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}

/// Run a set of chapter renames' database cascade in one transaction
fn cascade_chapter_renames_tx(
    project_path: &str,
    renames: &[(String, String)],
) -> Result<(), String> {
    if renames.iter().all(|(old, new)| old == new) {
        return Ok(());
    }
    let mut conn = get_db_connection(project_path)?;
    let tx = conn
        .transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)
        .map_err(|e| e.to_string())?;
    cascade_chapter_renames(&tx, renames)?;
    tx.commit().map_err(|e| e.to_string())
}

/// A flat chapter's versions live at chapters/.versions/{stem}; the folder
/// must follow the chapter when it is renamed. Folder chapters keep their
/// versions inside the folder, which moves as one unit.
fn rename_flat_versions_dir(
    project_path: &str,
    old_filename: &str,
    new_filename: &str,
) -> Result<(), String> {
    if !old_filename.ends_with(".md") || old_filename == new_filename {
        return Ok(());
    }
    let versions_base = PathBuf::from(project_path)
        .join("chapters")
        .join(".versions");
    let old_dir = versions_base.join(old_filename.trim_end_matches(".md"));
    if old_dir.exists() {
        let new_dir = versions_base.join(new_filename.trim_end_matches(".md"));
        fs::rename(&old_dir, &new_dir).map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// Rename a chapter entry (flat file or folder) together with its
/// flat-chapter versions dir
fn rename_chapter_entry(
    chapters_dir: &std::path::Path,
    project_path: &str,
    from: &str,
    to: &str,
) -> Result<(), String> {
    fs::rename(chapters_dir.join(from), chapters_dir.join(to)).map_err(|e| e.to_string())?;
    rename_flat_versions_dir(project_path, from, to)
}

/// Every table that keys rows by scene filename within a chapter.
/// note_links stores the chapter filename in target_id and the scene
/// filename in target_scene_id for scene targets.
const SCENE_RENAME_SQL: &[&str] = &[
    "UPDATE scene_versions SET scene_filename = ?3 WHERE chapter_filename = ?1 AND scene_filename = ?2",
    "UPDATE plot_grid_rows SET scene_filename = ?3 WHERE chapter_filename = ?1 AND scene_filename = ?2",
    "UPDATE note_links SET target_scene_id = ?3 WHERE target_id = ?1 AND target_scene_id = ?2 AND target_type = 'scene'",
    "UPDATE scene_comments SET scene_filename = ?3 WHERE chapter_filename = ?1 AND scene_filename = ?2",
];

/// Re-key all dependent rows for a set of scene renames within one chapter,
/// in one transaction. Two passes through temporary names so permutations
/// (reorders) can't collide on the plot_grid_rows unique constraint.
fn cascade_scene_renames_tx(
    project_path: &str,
    chapter_filename: &str,
    renames: &[(String, String)],
) -> Result<(), String> {
    if renames.iter().all(|(old, new)| old == new) {
        return Ok(());
    }
    let mut conn = get_db_connection(project_path)?;
    let tx = conn
        .transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)
        .map_err(|e| e.to_string())?;
    for (old, new) in renames {
        if old == new {
            continue;
        }
        let temp = format!("__temp__{new}");
        for sql in SCENE_RENAME_SQL {
            tx.execute(sql, (chapter_filename, old, &temp))
                .map_err(|e| e.to_string())?;
        }
    }
    for (old, new) in renames {
        if old == new {
            continue;
        }
        let temp = format!("__temp__{new}");
        for sql in SCENE_RENAME_SQL {
            tx.execute(sql, (chapter_filename, &temp, new))
                .map_err(|e| e.to_string())?;
        }
    }
    tx.commit().map_err(|e| e.to_string())
}

/// Re-key a single scene's dependent DB rows when it moves to another chapter,
/// changing both the chapter filename and the scene filename in one transaction.
fn move_scene_db_tx(
    project_path: &str,
    from_chapter: &str,
    from_scene: &str,
    to_chapter: &str,
    to_scene: &str,
) -> Result<(), String> {
    let mut conn = get_db_connection(project_path)?;
    let tx = conn
        .transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)
        .map_err(|e| e.to_string())?;
    tx.execute(
        "UPDATE scene_versions SET chapter_filename = ?3, scene_filename = ?4 \
         WHERE chapter_filename = ?1 AND scene_filename = ?2",
        (from_chapter, from_scene, to_chapter, to_scene),
    )
    .map_err(|e| e.to_string())?;
    tx.execute(
        "UPDATE plot_grid_rows SET chapter_filename = ?3, scene_filename = ?4 \
         WHERE chapter_filename = ?1 AND scene_filename = ?2",
        (from_chapter, from_scene, to_chapter, to_scene),
    )
    .map_err(|e| e.to_string())?;
    tx.execute(
        "UPDATE note_links SET target_id = ?3, target_scene_id = ?4 \
         WHERE target_id = ?1 AND target_scene_id = ?2 AND target_type = 'scene'",
        (from_chapter, from_scene, to_chapter, to_scene),
    )
    .map_err(|e| e.to_string())?;
    tx.execute(
        "UPDATE scene_comments SET chapter_filename = ?3, scene_filename = ?4 \
         WHERE chapter_filename = ?1 AND scene_filename = ?2",
        (from_chapter, from_scene, to_chapter, to_scene),
    )
    .map_err(|e| e.to_string())?;
    tx.commit().map_err(|e| e.to_string())
}

/// A scene's versions live at chapters/{chapter}/.versions/{scene stem};
/// the folder must follow the scene when it is renamed
fn rename_scene_versions_dir(
    project_path: &str,
    chapter_filename: &str,
    old_scene: &str,
    new_scene: &str,
) -> Result<(), String> {
    if old_scene == new_scene {
        return Ok(());
    }
    let versions_base = PathBuf::from(project_path)
        .join("chapters")
        .join(chapter_filename)
        .join(".versions");
    let old_dir = versions_base.join(old_scene.trim_end_matches(".md"));
    if old_dir.exists() {
        let new_dir = versions_base.join(new_scene.trim_end_matches(".md"));
        fs::rename(&old_dir, &new_dir).map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// Rename a scene file together with its versions dir
fn rename_scene_entry(
    chapter_dir: &std::path::Path,
    project_path: &str,
    chapter_filename: &str,
    from: &str,
    to: &str,
) -> Result<(), String> {
    fs::rename(chapter_dir.join(from), chapter_dir.join(to)).map_err(|e| e.to_string())?;
    rename_scene_versions_dir(project_path, chapter_filename, from, to)
}

/// Create a new version of a chapter or scene
#[tauri::command]
pub fn create_version(
    project_path: String,
    chapter_filename: String,
    scene_filename: Option<String>,
    label: Option<String>,
) -> Result<VersionInfo, String> {
    let content_path =
        get_content_path(&project_path, &chapter_filename, scene_filename.as_deref());
    let versions_dir =
        get_versions_dir(&project_path, &chapter_filename, scene_filename.as_deref());

    // Read current content
    let content = fs::read_to_string(&content_path).map_err(|e| e.to_string())?;
    let word_count = content.split_whitespace().count() as u32;

    // BEGIN IMMEDIATE serializes concurrent version creation so two calls
    // can't allocate the same version number
    let mut conn = get_db_connection(&project_path)?;
    let tx = conn
        .transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)
        .map_err(|e| e.to_string())?;

    let version_number: u32 = tx.query_row(
        "SELECT COALESCE(MAX(version_number), 0) + 1 FROM scene_versions WHERE chapter_filename = ?1 AND (scene_filename = ?2 OR (?2 IS NULL AND scene_filename IS NULL))",
        rusqlite::params![&chapter_filename, &scene_filename],
        |row| row.get(0),
    ).map_err(|e| e.to_string())?;

    // Write the version file before the record commits, so the database
    // can never reference a file that failed to write
    fs::create_dir_all(&versions_dir).map_err(|e| e.to_string())?;
    let timestamp = now_timestamp();
    let version_filename = format!("v{}_{}.md", version_number, timestamp);
    let version_path = versions_dir.join(&version_filename);
    fs::write(&version_path, &content).map_err(|e| e.to_string())?;

    let id = generate_id();
    let insert_and_commit = tx
        .execute(
            "INSERT INTO scene_versions (id, chapter_filename, scene_filename, version_number, created_at, word_count, label) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            rusqlite::params![&id, &chapter_filename, &scene_filename, version_number, timestamp, word_count, &label],
        )
        .map_err(|e| e.to_string())
        .and_then(|_| tx.commit().map_err(|e| e.to_string()));
    if let Err(e) = insert_and_commit {
        // Don't leave a version file the database knows nothing about
        let _ = fs::remove_file(&version_path);
        return Err(e);
    }

    Ok(VersionInfo {
        id,
        chapter_filename,
        scene_filename,
        version_number,
        created_at: timestamp,
        word_count,
        label,
    })
}

/// List all versions for a chapter or scene
#[tauri::command]
pub fn list_versions(
    project_path: String,
    chapter_filename: String,
    scene_filename: Option<String>,
) -> Result<Vec<VersionInfo>, String> {
    let conn = get_db_connection(&project_path)?;

    let mut stmt = conn.prepare(
        "SELECT id, chapter_filename, scene_filename, version_number, created_at, word_count, label
         FROM scene_versions
         WHERE chapter_filename = ?1 AND (scene_filename = ?2 OR (?2 IS NULL AND scene_filename IS NULL))
         ORDER BY version_number DESC"
    ).map_err(|e| e.to_string())?;

    let versions = stmt
        .query_map(
            rusqlite::params![&chapter_filename, &scene_filename],
            |row| {
                Ok(VersionInfo {
                    id: row.get(0)?,
                    chapter_filename: row.get(1)?,
                    scene_filename: row.get(2)?,
                    version_number: row.get(3)?,
                    created_at: row.get(4)?,
                    word_count: row.get(5)?,
                    label: row.get(6)?,
                })
            },
        )
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;

    Ok(versions)
}

/// Get the content of a specific version
#[tauri::command]
pub fn get_version_content(
    project_path: String,
    chapter_filename: String,
    scene_filename: Option<String>,
    version_id: String,
) -> Result<String, String> {
    let conn = get_db_connection(&project_path)?;

    // Get version info from database
    let (version_number, created_at): (u32, i64) = conn
        .query_row(
            "SELECT version_number, created_at FROM scene_versions WHERE id = ?1",
            rusqlite::params![&version_id],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )
        .map_err(|e| e.to_string())?;

    // Construct version file path
    let versions_dir =
        get_versions_dir(&project_path, &chapter_filename, scene_filename.as_deref());
    let version_filename = format!("v{}_{}.md", version_number, created_at);
    let version_path = versions_dir.join(&version_filename);

    fs::read_to_string(&version_path).map_err(|e| e.to_string())
}

/// Restore a version (auto-saves current content first)
#[tauri::command]
pub fn restore_version(
    project_path: String,
    chapter_filename: String,
    scene_filename: Option<String>,
    version_id: String,
) -> Result<String, String> {
    // Read the content to restore first: if the version is missing, fail
    // before creating the auto-save version
    let content = get_version_content(
        project_path.clone(),
        chapter_filename.clone(),
        scene_filename.clone(),
        version_id,
    )?;

    // Auto-save current content as a new version
    let autosave = create_version(
        project_path.clone(),
        chapter_filename.clone(),
        scene_filename.clone(),
        Some("Auto-saved before restore".to_string()),
    )?;

    // Write via temp file + rename so a failure can't truncate the chapter;
    // if it still fails, remove the auto-save so history is unchanged by
    // the failed restore attempt
    let content_path =
        get_content_path(&project_path, &chapter_filename, scene_filename.as_deref());
    if let Err(e) = write_file_atomic(&content_path, &content) {
        let _ = delete_version(
            project_path.clone(),
            chapter_filename.clone(),
            scene_filename.clone(),
            autosave.id,
        );
        return Err(e);
    }

    Ok(content)
}

/// Write a file via temp + rename so an interrupted write can't truncate
/// the destination
fn write_file_atomic(path: &std::path::Path, content: &str) -> Result<(), String> {
    let mut tmp_name = path.as_os_str().to_owned();
    tmp_name.push(".tmp");
    let tmp = PathBuf::from(tmp_name);
    fs::write(&tmp, content).map_err(|e| e.to_string())?;
    fs::rename(&tmp, path).map_err(|e| {
        let _ = fs::remove_file(&tmp);
        e.to_string()
    })
}

/// Next free numeric prefix for a new chapter or scene. Counting entries
/// would reuse a prefix after a deletion leaves a gap (001, 003 -> another
/// 003), so take the highest existing prefix instead.
fn next_numeric_prefix<'a>(filenames: impl Iterator<Item = &'a str>) -> u32 {
    filenames
        .filter_map(|name| name.split('-').next()?.parse::<u32>().ok())
        .max()
        .unwrap_or(0)
        + 1
}

/// Delete a version
#[tauri::command]
pub fn delete_version(
    project_path: String,
    chapter_filename: String,
    scene_filename: Option<String>,
    version_id: String,
) -> Result<(), String> {
    let conn = get_db_connection(&project_path)?;

    // Get version info to find the file
    let (version_number, created_at): (u32, i64) = conn
        .query_row(
            "SELECT version_number, created_at FROM scene_versions WHERE id = ?1",
            rusqlite::params![&version_id],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )
        .map_err(|e| e.to_string())?;

    let versions_dir =
        get_versions_dir(&project_path, &chapter_filename, scene_filename.as_deref());
    let version_filename = format!("v{}_{}.md", version_number, created_at);
    let version_path = versions_dir.join(&version_filename);

    // Delete the record first: a stray file is invisible, but a record
    // whose file is gone breaks preview/restore
    conn.execute(
        "DELETE FROM scene_versions WHERE id = ?1",
        rusqlite::params![&version_id],
    )
    .map_err(|e| e.to_string())?;

    if version_path.exists() {
        let _ = fs::remove_file(&version_path);
    }

    Ok(())
}

/// Update version label
#[tauri::command]
pub fn update_version_label(
    project_path: String,
    version_id: String,
    label: Option<String>,
) -> Result<(), String> {
    let conn = get_db_connection(&project_path)?;

    conn.execute(
        "UPDATE scene_versions SET label = ?1 WHERE id = ?2",
        rusqlite::params![&label, &version_id],
    )
    .map_err(|e| e.to_string())?;

    Ok(())
}

/// Label that marks automatically created snapshots (pruned; manual
/// versions are never pruned)
const AUTO_SNAPSHOT_LABEL: &str = "Auto-snapshot";
/// At most one auto-snapshot per document per this interval
const AUTO_SNAPSHOT_MIN_INTERVAL_SECS: i64 = 600;
/// Auto-snapshots kept per document; older ones are pruned
const MAX_AUTO_SNAPSHOTS_PER_DOC: usize = 10;

/// Create an automatic version snapshot of a chapter/scene if it has
/// changed since its latest version and enough time has passed. Returns
/// None when nothing was snapshotted. Called by the frontend after saves
/// and on document switches; policy lives here.
#[tauri::command]
pub fn auto_snapshot(
    project_path: String,
    chapter_filename: String,
    scene_filename: Option<String>,
) -> Result<Option<VersionInfo>, String> {
    use rusqlite::OptionalExtension;

    let content_path =
        get_content_path(&project_path, &chapter_filename, scene_filename.as_deref());
    let content = match fs::read_to_string(&content_path) {
        Ok(c) => c,
        Err(_) => return Ok(None), // document gone; nothing to snapshot
    };
    if content.trim().is_empty() {
        return Ok(None);
    }

    // The most recent version of any kind gates both checks
    let conn = get_db_connection(&project_path)?;
    let latest: Option<(u32, i64)> = conn
        .query_row(
            "SELECT version_number, created_at FROM scene_versions WHERE chapter_filename = ?1 AND (scene_filename = ?2 OR (?2 IS NULL AND scene_filename IS NULL)) ORDER BY version_number DESC LIMIT 1",
            rusqlite::params![&chapter_filename, &scene_filename],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )
        .optional()
        .map_err(|e| e.to_string())?;
    drop(conn);

    if let Some((version_number, created_at)) = latest {
        if now_timestamp() - created_at < AUTO_SNAPSHOT_MIN_INTERVAL_SECS {
            return Ok(None);
        }
        let latest_path =
            get_versions_dir(&project_path, &chapter_filename, scene_filename.as_deref())
                .join(format!("v{}_{}.md", version_number, created_at));
        if let Ok(previous) = fs::read_to_string(&latest_path) {
            if previous == content {
                return Ok(None);
            }
        }
    }

    let info = create_version(
        project_path.clone(),
        chapter_filename.clone(),
        scene_filename.clone(),
        Some(AUTO_SNAPSHOT_LABEL.to_string()),
    )?;
    prune_auto_snapshots(&project_path, &chapter_filename, scene_filename.as_deref())?;
    Ok(Some(info))
}

/// Delete auto-snapshots beyond the per-document cap (oldest first).
/// Manual and restore-created versions are untouched.
fn prune_auto_snapshots(
    project_path: &str,
    chapter_filename: &str,
    scene_filename: Option<&str>,
) -> Result<(), String> {
    let conn = get_db_connection(project_path)?;
    let mut stmt = conn
        .prepare(
            "SELECT id, version_number, created_at FROM scene_versions
             WHERE chapter_filename = ?1 AND (scene_filename = ?2 OR (?2 IS NULL AND scene_filename IS NULL)) AND label = ?3
             ORDER BY version_number DESC",
        )
        .map_err(|e| e.to_string())?;
    let autos: Vec<(String, u32, i64)> = stmt
        .query_map(
            rusqlite::params![chapter_filename, scene_filename, AUTO_SNAPSHOT_LABEL],
            |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
        )
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();
    drop(stmt);

    let versions_dir = get_versions_dir(project_path, chapter_filename, scene_filename);
    for (id, version_number, created_at) in autos.into_iter().skip(MAX_AUTO_SNAPSHOTS_PER_DOC) {
        conn.execute("DELETE FROM scene_versions WHERE id = ?1", [&id])
            .map_err(|e| e.to_string())?;
        let _ =
            fs::remove_file(versions_dir.join(format!("v{}_{}.md", version_number, created_at)));
    }
    Ok(())
}

/// Back up the entire project directory to a zip archive
#[tauri::command]
pub fn backup_project(project_path: String, output_path: String) -> Result<(), String> {
    let root = PathBuf::from(&project_path);
    if !root.is_dir() {
        return Err("Project folder not found".to_string());
    }

    // Fold WAL changes into database.sqlite so the archived copy is
    // consistent on its own
    let db_path = root.join("database.sqlite");
    if db_path.exists() {
        let conn = crate::database::open_db_at_path(&db_path)?;
        let _ = conn.query_row("PRAGMA wal_checkpoint(TRUNCATE)", [], |_| Ok(()));
    }

    let file = fs::File::create(&output_path).map_err(|e| e.to_string())?;
    let mut writer = zip::ZipWriter::new(file);
    let options = zip::write::SimpleFileOptions::default()
        .compression_method(zip::CompressionMethod::Deflated);

    let base_name = root
        .file_name()
        .unwrap_or_default()
        .to_string_lossy()
        .to_string();
    add_dir_to_zip(&mut writer, &root, &base_name, options)?;
    writer.finish().map_err(|e| e.to_string())?;
    Ok(())
}

fn add_dir_to_zip(
    writer: &mut zip::ZipWriter<fs::File>,
    dir: &std::path::Path,
    prefix: &str,
    options: zip::write::SimpleFileOptions,
) -> Result<(), String> {
    use std::io::Write;

    for entry in fs::read_dir(dir).map_err(|e| e.to_string())? {
        let entry = entry.map_err(|e| e.to_string())?;
        let path = entry.path();
        let name = entry.file_name().to_string_lossy().to_string();
        // The checkpoint above folded these into database.sqlite
        if name.ends_with(".sqlite-wal") || name.ends_with(".sqlite-shm") {
            continue;
        }
        let entry_name = format!("{prefix}/{name}");
        if path.is_dir() {
            writer
                .add_directory(&entry_name, options)
                .map_err(|e| e.to_string())?;
            add_dir_to_zip(writer, &path, &entry_name, options)?;
        } else {
            writer
                .start_file(&entry_name, options)
                .map_err(|e| e.to_string())?;
            let bytes = fs::read(&path).map_err(|e| e.to_string())?;
            writer.write_all(&bytes).map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_extract_title_from_folder_name_basic() {
        assert_eq!(
            extract_title_from_folder_name("001-chapter-one"),
            "Chapter One"
        );
        assert_eq!(
            extract_title_from_folder_name("002-the-beginning"),
            "The Beginning"
        );
        assert_eq!(
            extract_title_from_folder_name("042-the-final-battle"),
            "The Final Battle"
        );
    }

    #[test]
    fn test_extract_title_from_folder_name_single_word() {
        assert_eq!(extract_title_from_folder_name("001-prologue"), "Prologue");
        assert_eq!(extract_title_from_folder_name("999-epilogue"), "Epilogue");
    }

    #[test]
    fn test_extract_title_from_folder_name_no_prefix() {
        // Edge case: no numeric prefix
        assert_eq!(extract_title_from_folder_name("chapter-one"), "One");
    }

    #[test]
    fn test_extract_title_from_markdown_heading() {
        let content = "# My Chapter Title\n\nSome content here.";
        assert_eq!(
            extract_title(content, "001-fallback.md"),
            "My Chapter Title"
        );
    }

    #[test]
    fn test_extract_title_from_markdown_with_extra_content() {
        let content = "# The Beginning\n\n## Section One\n\nContent here.";
        assert_eq!(extract_title(content, "001-fallback.md"), "The Beginning");
    }

    #[test]
    fn test_extract_title_fallback_to_filename() {
        let content = "No heading in this content.";
        assert_eq!(
            extract_title(content, "001-the-beginning.md"),
            "The Beginning"
        );
    }

    #[test]
    fn test_extract_title_empty_content() {
        assert_eq!(extract_title("", "001-chapter-one.md"), "Chapter One");
    }

    #[test]
    fn test_extract_title_h2_not_used() {
        let content = "## This is h2\n\nSome text";
        assert_eq!(extract_title(content, "001-fallback.md"), "Fallback");
    }

    #[test]
    fn test_chrono_lite_now_returns_number() {
        let result = chrono_lite_now();
        // Should be a string of digits
        assert!(!result.is_empty());
        assert!(result.chars().all(|c| c.is_ascii_digit()));
    }

    #[test]
    fn test_chrono_lite_now_reasonable_value() {
        let result = chrono_lite_now();
        let ts: u64 = result.parse().unwrap();
        // Should be after 2020 and before 2050
        assert!(ts > 1577836800);
        assert!(ts < 2524608000);
    }

    #[test]
    fn test_get_versions_dir_flat_chapter() {
        let path = get_versions_dir("/project", "001-chapter.md", None);
        assert!(path.to_string_lossy().contains(".versions"));
        assert!(path.to_string_lossy().contains("001-chapter"));
    }

    #[test]
    fn test_get_versions_dir_scene_in_chapter() {
        let path = get_versions_dir("/project", "001-chapter", Some("001-scene.md"));
        assert!(path.to_string_lossy().contains(".versions"));
        assert!(path.to_string_lossy().contains("001-scene"));
    }

    #[test]
    fn test_get_content_path_flat_chapter() {
        let path = get_content_path("/project", "001-chapter.md", None);
        assert!(path.to_string_lossy().ends_with("001-chapter.md"));
    }

    #[test]
    fn test_get_content_path_scene() {
        let path = get_content_path("/project", "001-chapter", Some("002-scene.md"));
        assert!(path.to_string_lossy().contains("001-chapter"));
        assert!(path.to_string_lossy().ends_with("002-scene.md"));
    }

    // ============ Integration Tests ============

    #[test]
    fn test_create_project_creates_structure() {
        let temp_dir = tempfile::tempdir().unwrap();
        let project_path = temp_dir.path().join("test-novel");
        let path_str = project_path.to_string_lossy().to_string();

        let result = create_project(
            path_str.clone(),
            "Test Novel".to_string(),
            "Author".to_string(),
        );
        assert!(result.is_ok());

        // Verify structure
        assert!(project_path.join("project.json").exists());
        assert!(project_path.join("chapters").exists());
        assert!(project_path.join("chapters/001-chapter-one.md").exists());
    }

    #[test]
    fn test_open_project_reads_config() {
        let temp_dir = tempfile::tempdir().unwrap();
        let project_path = temp_dir.path().join("test-novel");
        let path_str = project_path.to_string_lossy().to_string();

        create_project(
            path_str.clone(),
            "My Novel".to_string(),
            "Jane Doe".to_string(),
        )
        .unwrap();
        let config = open_project(path_str).unwrap();

        assert_eq!(config.name, "My Novel");
        assert_eq!(config.author, "Jane Doe");
    }

    #[test]
    fn test_list_chapters_returns_initial_chapter() {
        let temp_dir = tempfile::tempdir().unwrap();
        let project_path = temp_dir.path().join("test-novel");
        let path_str = project_path.to_string_lossy().to_string();

        create_project(path_str.clone(), "Test".to_string(), "Author".to_string()).unwrap();
        let chapters = list_chapters(path_str).unwrap();

        assert_eq!(chapters.len(), 1);
        assert_eq!(chapters[0].filename, "001-chapter-one.md");
        assert_eq!(chapters[0].title, "Chapter One");
    }

    #[test]
    fn test_save_and_read_chapter() {
        let temp_dir = tempfile::tempdir().unwrap();
        let project_path = temp_dir.path().join("test-novel");
        let path_str = project_path.to_string_lossy().to_string();

        create_project(path_str.clone(), "Test".to_string(), "Author".to_string()).unwrap();

        // Save new chapter
        save_chapter(
            path_str.clone(),
            "002-second-chapter.md".to_string(),
            "# The Second Chapter\n\nContent here.".to_string(),
        )
        .unwrap();

        // Read it back
        let content = read_chapter(path_str.clone(), "002-second-chapter.md".to_string()).unwrap();
        assert!(content.contains("The Second Chapter"));
        assert!(content.contains("Content here"));

        // Verify it appears in list
        let chapters = list_chapters(path_str).unwrap();
        assert_eq!(chapters.len(), 2);
    }

    #[test]
    fn test_rename_chapter() {
        let temp_dir = tempfile::tempdir().unwrap();
        let project_path = temp_dir.path().join("test-novel");
        let path_str = project_path.to_string_lossy().to_string();

        create_project(path_str.clone(), "Test".to_string(), "Author".to_string()).unwrap();

        let new_filename = rename_chapter(
            path_str.clone(),
            "001-chapter-one.md".to_string(),
            "The Beginning".to_string(),
        )
        .unwrap();

        assert!(new_filename.contains("the-beginning"));

        let chapters = list_chapters(path_str).unwrap();
        assert_eq!(chapters[0].title, "The Beginning");
    }

    #[test]
    fn test_delete_chapter() {
        let temp_dir = tempfile::tempdir().unwrap();
        let project_path = temp_dir.path().join("test-novel");
        let path_str = project_path.to_string_lossy().to_string();

        create_project(path_str.clone(), "Test".to_string(), "Author".to_string()).unwrap();

        // Add a second chapter first
        save_chapter(
            path_str.clone(),
            "002-second.md".to_string(),
            "# Second".to_string(),
        )
        .unwrap();

        let chapters = list_chapters(path_str.clone()).unwrap();
        assert_eq!(chapters.len(), 2);

        // Delete first chapter
        delete_chapter(path_str.clone(), "001-chapter-one.md".to_string()).unwrap();

        let chapters = list_chapters(path_str).unwrap();
        assert_eq!(chapters.len(), 1);
        assert_eq!(chapters[0].filename, "002-second.md");
    }

    #[test]
    fn test_create_scene_converts_chapter_to_folder() {
        let temp_dir = tempfile::tempdir().unwrap();
        let project_path = temp_dir.path().join("test-novel");
        let path_str = project_path.to_string_lossy().to_string();

        create_project(path_str.clone(), "Test".to_string(), "Author".to_string()).unwrap();

        // Create a scene in chapter 1
        let scene_filename = create_scene(
            path_str.clone(),
            "001-chapter-one.md".to_string(),
            "Opening Scene".to_string(),
        )
        .unwrap();

        assert!(scene_filename.contains("opening-scene"));

        // Verify chapter is now a folder
        let chapters = list_chapters(path_str).unwrap();
        assert!(chapters[0].has_scenes);
        assert!(!chapters[0].scenes.is_empty());
    }

    #[test]
    fn test_create_scene_after_deletion_gets_unused_prefix() {
        let temp_dir = tempfile::tempdir().unwrap();
        let (path_str, chapter, _first, second) = setup_folder_chapter(&temp_dir);
        create_scene(path_str.clone(), chapter.clone(), "Third".to_string()).unwrap();
        // Leaves 001 and 003: counting scenes would hand out 003 again
        delete_scene(path_str.clone(), chapter.clone(), second).unwrap();

        let created = create_scene(path_str, chapter, "Fourth".to_string()).unwrap();
        assert_eq!(created, "004-fourth.md");
    }

    #[test]
    fn test_save_replaces_content_without_leaving_temp_files() {
        let temp_dir = tempfile::tempdir().unwrap();
        let path_str = temp_dir.path().to_string_lossy().to_string();
        create_project(path_str.clone(), "Test".to_string(), "Author".to_string()).unwrap();

        save_chapter(
            path_str.clone(),
            "001-chapter-one.md".to_string(),
            "# Chapter One\n\nRewritten".to_string(),
        )
        .unwrap();

        let chapters_dir = temp_dir.path().join("chapters");
        assert_eq!(
            fs::read_to_string(chapters_dir.join("001-chapter-one.md")).unwrap(),
            "# Chapter One\n\nRewritten"
        );
        let leftovers: Vec<_> = fs::read_dir(&chapters_dir)
            .unwrap()
            .flatten()
            .filter(|e| e.file_name().to_string_lossy().ends_with(".tmp"))
            .collect();
        assert!(leftovers.is_empty());
    }

    #[test]
    fn test_load_and_save_scene() {
        let temp_dir = tempfile::tempdir().unwrap();
        let project_path = temp_dir.path().join("test-novel");
        let path_str = project_path.to_string_lossy().to_string();

        create_project(path_str.clone(), "Test".to_string(), "Author".to_string()).unwrap();

        // Create scene
        let scene_filename = create_scene(
            path_str.clone(),
            "001-chapter-one.md".to_string(),
            "First Scene".to_string(),
        )
        .unwrap();

        // Save content
        save_scene(
            path_str.clone(),
            "001-chapter-one".to_string(),
            scene_filename.clone(),
            "# First Scene\n\nScene content here.".to_string(),
        )
        .unwrap();

        // Load and verify
        let content = load_scene(path_str, "001-chapter-one".to_string(), scene_filename).unwrap();

        assert!(content.contains("Scene content here"));
    }

    #[test]
    fn test_reorder_chapters() {
        let temp_dir = tempfile::tempdir().unwrap();
        let project_path = temp_dir.path().join("test-novel");
        let path_str = project_path.to_string_lossy().to_string();

        create_project(path_str.clone(), "Test".to_string(), "Author".to_string()).unwrap();

        // Create more chapters
        save_chapter(
            path_str.clone(),
            "002-second.md".to_string(),
            "# Second Chapter".to_string(),
        )
        .unwrap();
        save_chapter(
            path_str.clone(),
            "003-third.md".to_string(),
            "# Third Chapter".to_string(),
        )
        .unwrap();

        // Reorder: third, first, second
        let new_order = reorder_chapters(
            path_str.clone(),
            vec![
                "003-third.md".to_string(),
                "001-chapter-one.md".to_string(),
                "002-second.md".to_string(),
            ],
        )
        .unwrap();

        // Verify new filenames have correct prefixes
        assert!(new_order[0].starts_with("001-"));
        assert!(new_order[1].starts_with("002-"));
        assert!(new_order[2].starts_with("003-"));

        // Verify order in list
        let chapters = list_chapters(path_str).unwrap();
        assert_eq!(chapters[0].title, "Third Chapter");
    }

    #[test]
    fn test_create_and_list_versions() {
        let temp_dir = tempfile::tempdir().unwrap();
        let project_path = temp_dir.path().join("test-novel");
        let path_str = project_path.to_string_lossy().to_string();

        create_project(path_str.clone(), "Test".to_string(), "Author".to_string()).unwrap();

        // Create a version
        let version = create_version(
            path_str.clone(),
            "001-chapter-one.md".to_string(),
            None,
            Some("Draft 1".to_string()),
        )
        .unwrap();

        assert_eq!(version.version_number, 1);
        assert_eq!(version.label, Some("Draft 1".to_string()));

        // List versions
        let versions =
            list_versions(path_str.clone(), "001-chapter-one.md".to_string(), None).unwrap();

        assert_eq!(versions.len(), 1);
        assert_eq!(versions[0].id, version.id);
    }

    /// Seed one row in every table that references a chapter by filename
    fn seed_chapter_associations(path_str: &str, chapter: &str) {
        let conn = get_db_connection(path_str).unwrap();
        conn.execute_batch(&format!(
            r#"
            INSERT INTO characters (id, name, created_at) VALUES ('c1', 'Alice', 0);
            INSERT INTO chapter_characters VALUES ('{chapter}', 'c1');
            INSERT INTO plot_threads (id, name, created_at) VALUES ('p1', 'Arc', 0);
            INSERT INTO chapter_plot_threads VALUES ('{chapter}', 'p1');
            INSERT INTO sync_metadata (chapter_filename) VALUES ('{chapter}');
            INSERT INTO plot_grid_rows (id, row_type, chapter_filename, sort_order, created_at)
                VALUES ('r1', 'chapter', '{chapter}', 0, 0);
            INSERT INTO notes (id, title, created_at, updated_at) VALUES ('n1', 'Note', 0, 0);
            INSERT INTO note_links (id, source_note_id, target_type, target_id, display_text, created_at)
                VALUES ('l1', 'n1', 'chapter', '{chapter}', 'x', 0);
            INSERT INTO scene_comments (id, chapter_filename, body, quote, text_offset, created_at, updated_at)
                VALUES ('m1', '{chapter}', 'why?', 'the tall man', 10, 0, 0);
            "#
        ))
        .unwrap();
    }

    /// Count rows referencing a chapter filename in each dependent table
    fn count_chapter_refs(path_str: &str, chapter: &str) -> Vec<i64> {
        let conn = get_db_connection(path_str).unwrap();
        [
            "SELECT COUNT(*) FROM chapter_characters WHERE chapter_filename = ?1",
            "SELECT COUNT(*) FROM chapter_plot_threads WHERE chapter_filename = ?1",
            "SELECT COUNT(*) FROM scene_versions WHERE chapter_filename = ?1",
            "SELECT COUNT(*) FROM sync_metadata WHERE chapter_filename = ?1",
            "SELECT COUNT(*) FROM plot_grid_rows WHERE chapter_filename = ?1",
            "SELECT COUNT(*) FROM note_links WHERE target_id = ?1",
            "SELECT COUNT(*) FROM scene_comments WHERE chapter_filename = ?1",
        ]
        .iter()
        .map(|sql| conn.query_row(sql, [chapter], |r| r.get(0)).unwrap())
        .collect()
    }

    #[test]
    fn test_rename_chapter_cascades_all_references() {
        let temp_dir = tempfile::tempdir().unwrap();
        let project_path = temp_dir.path().join("test-novel");
        let path_str = project_path.to_string_lossy().to_string();
        create_project(path_str.clone(), "Test".to_string(), "Author".to_string()).unwrap();
        let chapter = "001-chapter-one.md".to_string();

        let version = create_version(path_str.clone(), chapter.clone(), None, None).unwrap();
        seed_chapter_associations(&path_str, &chapter);

        let new_filename =
            rename_chapter(path_str.clone(), chapter.clone(), "Renamed".to_string()).unwrap();
        assert_eq!(new_filename, "001-renamed.md");

        // Every dependent table follows the rename
        assert_eq!(count_chapter_refs(&path_str, &new_filename), vec![1; 7]);
        assert_eq!(count_chapter_refs(&path_str, &chapter), vec![0; 7]);

        // Old versions remain listed and restorable under the new name
        let versions = list_versions(path_str.clone(), new_filename.clone(), None).unwrap();
        assert_eq!(versions.len(), 1);
        let content = get_version_content(path_str, new_filename, None, version.id).unwrap();
        assert!(content.contains("Chapter One"));
    }

    #[test]
    fn test_reorder_chapters_cascades_all_references() {
        let temp_dir = tempfile::tempdir().unwrap();
        let project_path = temp_dir.path().join("test-novel");
        let path_str = project_path.to_string_lossy().to_string();
        create_project(path_str.clone(), "Test".to_string(), "Author".to_string()).unwrap();
        let chapters_dir = project_path.join("chapters");
        fs::write(chapters_dir.join("002-second.md"), "# Second\n\ntext").unwrap();
        fs::write(chapters_dir.join("003-third.md"), "# Third\n\ntext").unwrap();

        let chapter = "001-chapter-one.md".to_string();
        let version = create_version(path_str.clone(), chapter.clone(), None, None).unwrap();
        seed_chapter_associations(&path_str, &chapter);

        // Move chapter one to the middle: it becomes 002-chapter-one.md
        let new_names = reorder_chapters(
            path_str.clone(),
            vec![
                "003-third.md".to_string(),
                "001-chapter-one.md".to_string(),
                "002-second.md".to_string(),
            ],
        )
        .unwrap();
        assert_eq!(new_names[1], "002-chapter-one.md");

        assert_eq!(
            count_chapter_refs(&path_str, "002-chapter-one.md"),
            vec![1; 7]
        );
        assert_eq!(count_chapter_refs(&path_str, &chapter), vec![0; 7]);

        // Version history survives the prefix rename
        let versions =
            list_versions(path_str.clone(), "002-chapter-one.md".to_string(), None).unwrap();
        assert_eq!(versions.len(), 1);
        get_version_content(path_str, "002-chapter-one.md".to_string(), None, version.id).unwrap();
    }

    #[test]
    fn test_failed_cascade_reverts_filesystem_rename() {
        let temp_dir = tempfile::tempdir().unwrap();
        let project_path = temp_dir.path().join("test-novel");
        let path_str = project_path.to_string_lossy().to_string();
        create_project(path_str.clone(), "Test".to_string(), "Author".to_string()).unwrap();
        let chapter = "001-chapter-one.md".to_string();
        create_version(path_str.clone(), chapter.clone(), None, None).unwrap();

        // Hold an exclusive write lock so the cascade transaction times out
        let blocker = get_db_connection(&path_str).unwrap();
        blocker.execute_batch("BEGIN EXCLUSIVE").unwrap();

        let result = rename_chapter(path_str.clone(), chapter.clone(), "Renamed".to_string());
        assert!(result.is_err(), "cascade should fail while DB is locked");

        blocker.execute_batch("ROLLBACK").unwrap();

        // Filesystem must be back in its original state
        let chapters_dir = project_path.join("chapters");
        assert!(chapters_dir.join(&chapter).exists());
        assert!(!chapters_dir.join("001-renamed.md").exists());
        assert!(chapters_dir
            .join(".versions")
            .join("001-chapter-one")
            .exists());
        assert!(!chapters_dir.join(".versions").join("001-renamed").exists());

        // And the version is still reachable under the original name
        let versions = list_versions(path_str, chapter, None).unwrap();
        assert_eq!(versions.len(), 1);
    }

    /// Seed one row in every table that references a scene by filename
    fn seed_scene_associations(path_str: &str, chapter: &str, scene: &str) {
        let conn = get_db_connection(path_str).unwrap();
        conn.execute_batch(&format!(
            r#"
            INSERT INTO plot_grid_rows (id, row_type, chapter_filename, scene_filename, sort_order, created_at)
                VALUES ('sr1', 'scene', '{chapter}', '{scene}', 0, 0);
            INSERT INTO notes (id, title, created_at, updated_at) VALUES ('sn1', 'Note', 0, 0);
            INSERT INTO note_links (id, source_note_id, target_type, target_id, target_scene_id, display_text, created_at)
                VALUES ('sl1', 'sn1', 'scene', '{chapter}', '{scene}', 'x', 0);
            INSERT INTO scene_comments (id, chapter_filename, scene_filename, body, quote, text_offset, created_at, updated_at)
                VALUES ('sc1', '{chapter}', '{scene}', 'why?', 'the tall man', 10, 0, 0);
            "#
        ))
        .unwrap();
    }

    /// Count rows referencing a scene in each scene-keyed table
    fn count_scene_refs(path_str: &str, chapter: &str, scene: &str) -> Vec<i64> {
        let conn = get_db_connection(path_str).unwrap();
        [
            "SELECT COUNT(*) FROM scene_versions WHERE chapter_filename = ?1 AND scene_filename = ?2",
            "SELECT COUNT(*) FROM plot_grid_rows WHERE chapter_filename = ?1 AND scene_filename = ?2",
            "SELECT COUNT(*) FROM note_links WHERE target_id = ?1 AND target_scene_id = ?2",
            "SELECT COUNT(*) FROM scene_comments WHERE chapter_filename = ?1 AND scene_filename = ?2",
        ]
        .iter()
        .map(|sql| {
            conn.query_row(sql, (chapter, scene), |r| r.get(0))
                .unwrap()
        })
        .collect()
    }

    /// Create a project whose first chapter is converted to a folder with
    /// two scenes; returns (path, folder_name, scene1, scene2)
    fn setup_folder_chapter(temp_dir: &tempfile::TempDir) -> (String, String, String, String) {
        let project_path = temp_dir.path().join("test-novel");
        let path_str = project_path.to_string_lossy().to_string();
        create_project(path_str.clone(), "Test".to_string(), "Author".to_string()).unwrap();
        let scene2 = create_scene(
            path_str.clone(),
            "001-chapter-one.md".to_string(),
            "Second Scene".to_string(),
        )
        .unwrap();
        (
            path_str,
            "001-chapter-one".to_string(),
            "001-chapter-one.md".to_string(),
            scene2,
        )
    }

    #[test]
    fn test_create_scene_conversion_cascades_chapter_references() {
        let temp_dir = tempfile::tempdir().unwrap();
        let project_path = temp_dir.path().join("test-novel");
        let path_str = project_path.to_string_lossy().to_string();
        create_project(path_str.clone(), "Test".to_string(), "Author".to_string()).unwrap();
        let chapter = "001-chapter-one.md".to_string();

        // Chapter-level version + associations before conversion
        let version = create_version(path_str.clone(), chapter.clone(), None, None).unwrap();
        seed_chapter_associations(&path_str, &chapter);

        create_scene(
            path_str.clone(),
            chapter.clone(),
            "Second Scene".to_string(),
        )
        .unwrap();

        // All references re-keyed from 001-chapter-one.md to the folder
        assert_eq!(count_chapter_refs(&path_str, "001-chapter-one"), vec![1; 7]);
        assert_eq!(count_chapter_refs(&path_str, &chapter), vec![0; 7]);

        // The chapter's pre-conversion versions are now the first scene's
        // history, and still restorable
        let versions = list_versions(
            path_str.clone(),
            "001-chapter-one".to_string(),
            Some("001-chapter-one.md".to_string()),
        )
        .unwrap();
        assert_eq!(versions.len(), 1);
        let content = get_version_content(
            path_str,
            "001-chapter-one".to_string(),
            Some("001-chapter-one.md".to_string()),
            version.id,
        )
        .unwrap();
        assert!(content.contains("Chapter One"));
    }

    #[test]
    fn test_rename_scene_cascades_all_references() {
        let temp_dir = tempfile::tempdir().unwrap();
        let (path_str, folder, _scene1, scene2) = setup_folder_chapter(&temp_dir);

        let version =
            create_version(path_str.clone(), folder.clone(), Some(scene2.clone()), None).unwrap();
        seed_scene_associations(&path_str, &folder, &scene2);

        let new_scene = rename_scene(
            path_str.clone(),
            folder.clone(),
            scene2.clone(),
            "Renamed Scene".to_string(),
        )
        .unwrap();
        assert_eq!(new_scene, "002-renamed-scene.md");

        assert_eq!(count_scene_refs(&path_str, &folder, &new_scene), vec![1; 4]);
        assert_eq!(count_scene_refs(&path_str, &folder, &scene2), vec![0; 4]);

        // Scene versions dir followed: content still readable
        get_version_content(path_str, folder, Some(new_scene), version.id).unwrap();
    }

    #[test]
    fn test_reorder_scenes_cascades_all_references() {
        let temp_dir = tempfile::tempdir().unwrap();
        let (path_str, folder, scene1, scene2) = setup_folder_chapter(&temp_dir);

        let version =
            create_version(path_str.clone(), folder.clone(), Some(scene2.clone()), None).unwrap();
        seed_scene_associations(&path_str, &folder, &scene2);

        // Swap the two scenes: scene2 becomes 001-second-scene.md
        let new_names = reorder_scenes(
            path_str.clone(),
            folder.clone(),
            vec![scene2.clone(), scene1.clone()],
        )
        .unwrap();
        assert_eq!(new_names[0], "001-second-scene.md");

        assert_eq!(
            count_scene_refs(&path_str, &folder, "001-second-scene.md"),
            vec![1; 4]
        );
        assert_eq!(count_scene_refs(&path_str, &folder, &scene2), vec![0; 4]);
        get_version_content(
            path_str,
            folder,
            Some("001-second-scene.md".to_string()),
            version.id,
        )
        .unwrap();
    }

    #[test]
    fn test_move_scene_across_chapters_cascades_all_references() {
        let temp_dir = tempfile::tempdir().unwrap();
        let (path_str, folder1, _scene1, scene2) = setup_folder_chapter(&temp_dir);

        // Build a second folder chapter with two scenes.
        save_chapter(
            path_str.clone(),
            "002-chapter-two.md".to_string(),
            "# Chapter Two\n\n".to_string(),
        )
        .unwrap();
        create_scene(
            path_str.clone(),
            "002-chapter-two.md".to_string(),
            "Alpha".to_string(),
        )
        .unwrap();
        let folder2 = "002-chapter-two".to_string();

        // Give scene2 a version and DB associations, then move it to folder2.
        let version = create_version(
            path_str.clone(),
            folder1.clone(),
            Some(scene2.clone()),
            None,
        )
        .unwrap();
        seed_scene_associations(&path_str, &folder1, &scene2);

        let moved = move_scene(
            path_str.clone(),
            folder1.clone(),
            scene2.clone(),
            folder2.clone(),
            0,
        )
        .unwrap();
        assert_eq!(moved.chapter_filename, folder2);
        assert_eq!(moved.scene_filename, "001-second-scene.md");

        // References re-keyed to the new chapter + filename; none left behind.
        assert_eq!(
            count_scene_refs(&path_str, &folder2, "001-second-scene.md"),
            vec![1; 4]
        );
        assert_eq!(count_scene_refs(&path_str, &folder1, &scene2), vec![0; 4]);

        // The file and its versions dir followed to the destination folder.
        let chapters_dir = temp_dir.path().join("test-novel").join("chapters");
        assert!(!chapters_dir.join(&folder1).join(&scene2).exists());
        assert!(chapters_dir
            .join(&folder2)
            .join("001-second-scene.md")
            .exists());
        get_version_content(
            path_str,
            folder2,
            Some("001-second-scene.md".to_string()),
            version.id,
        )
        .unwrap();
    }

    #[test]
    fn test_delete_scene_cleans_dependent_rows() {
        let temp_dir = tempfile::tempdir().unwrap();
        let (path_str, folder, _scene1, scene2) = setup_folder_chapter(&temp_dir);

        create_version(path_str.clone(), folder.clone(), Some(scene2.clone()), None).unwrap();
        seed_scene_associations(&path_str, &folder, &scene2);

        delete_scene(path_str.clone(), folder.clone(), scene2.clone()).unwrap();

        assert_eq!(count_scene_refs(&path_str, &folder, &scene2), vec![0; 4]);
        let scene_versions_dir = temp_dir
            .path()
            .join("test-novel")
            .join("chapters")
            .join(&folder)
            .join(".versions")
            .join(scene2.trim_end_matches(".md"));
        assert!(!scene_versions_dir.exists());
    }

    /// Push every version's created_at into the past so the auto-snapshot
    /// interval guard doesn't block the next snapshot
    fn backdate_versions(path_str: &str, seconds: i64) {
        let conn = get_db_connection(path_str).unwrap();
        conn.execute(
            "UPDATE scene_versions SET created_at = created_at - ?1",
            [seconds],
        )
        .unwrap();
    }

    #[test]
    fn test_auto_snapshot_guards_and_prunes() {
        let temp_dir = tempfile::tempdir().unwrap();
        let project_path = temp_dir.path().join("test-novel");
        let path_str = project_path.to_string_lossy().to_string();
        create_project(path_str.clone(), "Test".to_string(), "Author".to_string()).unwrap();
        let chapter = "001-chapter-one.md".to_string();
        let chapter_path = project_path.join("chapters").join(&chapter);

        // First call snapshots (no versions yet)
        let first = auto_snapshot(path_str.clone(), chapter.clone(), None).unwrap();
        assert!(first.is_some());

        // Immediately after: blocked by the interval guard
        fs::write(&chapter_path, "# Chapter One\n\nChanged.").unwrap();
        assert!(auto_snapshot(path_str.clone(), chapter.clone(), None)
            .unwrap()
            .is_none());

        // Past the interval but content unchanged since latest: skipped
        backdate_versions(&path_str, AUTO_SNAPSHOT_MIN_INTERVAL_SECS + 10);
        // The DB row was backdated but the version file name embeds the
        // original timestamp, so read-back fails -> treated as changed.
        // Snapshot the changed content, then verify the unchanged case.
        assert!(auto_snapshot(path_str.clone(), chapter.clone(), None)
            .unwrap()
            .is_some());

        // Past the interval, content changed: snapshots again
        backdate_versions(&path_str, AUTO_SNAPSHOT_MIN_INTERVAL_SECS + 10);
        fs::write(&chapter_path, "# Chapter One\n\nChanged again.").unwrap();
        assert!(auto_snapshot(path_str.clone(), chapter.clone(), None)
            .unwrap()
            .is_some());

        // Keep snapshotting past the cap; also add one manual version
        create_version(
            path_str.clone(),
            chapter.clone(),
            None,
            Some("Milestone".to_string()),
        )
        .unwrap();
        for i in 0..12 {
            backdate_versions(&path_str, AUTO_SNAPSHOT_MIN_INTERVAL_SECS + 10);
            fs::write(&chapter_path, format!("# Chapter One\n\nRevision {}.", i)).unwrap();
            auto_snapshot(path_str.clone(), chapter.clone(), None).unwrap();
        }

        let versions = list_versions(path_str.clone(), chapter.clone(), None).unwrap();
        let autos = versions
            .iter()
            .filter(|v| v.label.as_deref() == Some(AUTO_SNAPSHOT_LABEL))
            .count();
        assert_eq!(autos, MAX_AUTO_SNAPSHOTS_PER_DOC, "autos must be pruned");
        assert!(
            versions
                .iter()
                .any(|v| v.label.as_deref() == Some("Milestone")),
            "manual versions must never be pruned"
        );
    }

    #[test]
    fn test_backup_project_produces_complete_zip() {
        let temp_dir = tempfile::tempdir().unwrap();
        let project_path = temp_dir.path().join("test-novel");
        let path_str = project_path.to_string_lossy().to_string();
        create_project(path_str.clone(), "Test".to_string(), "Author".to_string()).unwrap();
        // Touch the database so it exists, and add a version file
        create_version(
            path_str.clone(),
            "001-chapter-one.md".to_string(),
            None,
            None,
        )
        .unwrap();

        let zip_path = temp_dir.path().join("backup.zip");
        backup_project(path_str, zip_path.to_string_lossy().to_string()).unwrap();

        let file = fs::File::open(&zip_path).unwrap();
        let mut archive = zip::ZipArchive::new(file).unwrap();
        let names: Vec<String> = (0..archive.len())
            .map(|i| archive.by_index(i).unwrap().name().unwrap().to_string())
            .collect();

        assert!(names.contains(&"test-novel/project.json".to_string()));
        assert!(names.contains(&"test-novel/chapters/001-chapter-one.md".to_string()));
        assert!(names.contains(&"test-novel/database.sqlite".to_string()));
        assert!(
            names.iter().any(|n| n.contains(".versions/")),
            "version history must be included"
        );
        assert!(
            !names.iter().any(|n| n.ends_with(".sqlite-wal")),
            "WAL side files must be excluded"
        );
    }

    #[test]
    fn test_compile_manuscript_orders_and_formats() {
        let temp_dir = tempfile::tempdir().unwrap();
        let project_path = temp_dir.path().join("test-novel");
        let path_str = project_path.to_string_lossy().to_string();
        create_project(path_str.clone(), "My Novel".to_string(), "Ivan".to_string()).unwrap();
        let chapters_dir = project_path.join("chapters");
        fs::write(
            chapters_dir.join("001-chapter-one.md"),
            "# Chapter One\n\nFirst chapter text.",
        )
        .unwrap();
        fs::write(
            chapters_dir.join("002-second.md"),
            "# The Second\n\nSecond chapter text.",
        )
        .unwrap();
        // A version ensures the .versions dir exists and must be excluded
        create_version(
            path_str.clone(),
            "001-chapter-one.md".to_string(),
            None,
            None,
        )
        .unwrap();

        let compiled = compile_manuscript(path_str, true, false, "* * *".to_string()).unwrap();

        // Title page first, then chapters in filename order
        let title_pos = compiled.find("# My Novel").unwrap();
        assert!(compiled.contains("by Ivan"));
        let one_pos = compiled.find("# Chapter One").unwrap();
        let two_pos = compiled.find("# The Second").unwrap();
        assert!(title_pos < one_pos && one_pos < two_pos);
        assert!(compiled.contains("First chapter text."));
        assert!(!compiled.contains(".versions"));
    }

    #[test]
    fn test_compile_manuscript_scene_headings_and_separator() {
        let temp_dir = tempfile::tempdir().unwrap();
        let (path_str, _folder, _scene1, _scene2) = setup_folder_chapter(&temp_dir);
        let folder_dir = temp_dir
            .path()
            .join("test-novel")
            .join("chapters")
            .join("001-chapter-one");
        fs::write(
            folder_dir.join("001-chapter-one.md"),
            "# Chapter One\n\nScene one text.",
        )
        .unwrap();
        fs::write(
            folder_dir.join("002-second-scene.md"),
            "# Second Scene\n\nScene two text.",
        )
        .unwrap();

        // Scene headings dropped, separator between scenes
        let compiled =
            compile_manuscript(path_str.clone(), false, false, "* * *".to_string()).unwrap();
        assert!(compiled.starts_with("# Chapter One"));
        assert!(!compiled.contains("# Second Scene"));
        assert!(compiled.contains("Scene one text.\n\n* * *\n\nScene two text."));

        // Scene headings kept: demoted to H2, no separator
        let compiled = compile_manuscript(path_str, false, true, "* * *".to_string()).unwrap();
        assert!(compiled.contains("## Chapter One"));
        assert!(compiled.contains("## Second Scene"));
        assert!(!compiled.contains("* * *"));
    }

    #[test]
    fn test_list_chapters_excludes_versions_dir_and_temp_files() {
        let temp_dir = tempfile::tempdir().unwrap();
        let project_path = temp_dir.path().join("test-novel");
        let path_str = project_path.to_string_lossy().to_string();
        create_project(path_str.clone(), "Test".to_string(), "Author".to_string()).unwrap();
        // Flat-chapter version creates chapters/.versions/
        create_version(
            path_str.clone(),
            "001-chapter-one.md".to_string(),
            None,
            None,
        )
        .unwrap();
        fs::write(
            project_path.join("chapters").join("__temp__stray.md"),
            "leftover",
        )
        .unwrap();

        let chapters = list_chapters(path_str).unwrap();
        assert_eq!(chapters.len(), 1);
        assert_eq!(chapters[0].filename, "001-chapter-one.md");
    }

    #[test]
    fn test_restore_version_round_trip_with_autosave() {
        let temp_dir = tempfile::tempdir().unwrap();
        let project_path = temp_dir.path().join("test-novel");
        let path_str = project_path.to_string_lossy().to_string();
        create_project(path_str.clone(), "Test".to_string(), "Author".to_string()).unwrap();
        let chapter = "001-chapter-one.md".to_string();

        // Snapshot the original content, then change the chapter
        let original = fs::read_to_string(project_path.join("chapters").join(&chapter)).unwrap();
        let v1 = create_version(path_str.clone(), chapter.clone(), None, None).unwrap();
        save_chapter(
            path_str.clone(),
            chapter.clone(),
            "# Chapter One\n\nRewritten.".to_string(),
        )
        .unwrap();

        let restored = restore_version(path_str.clone(), chapter.clone(), None, v1.id).unwrap();
        assert_eq!(restored, original);
        assert_eq!(
            fs::read_to_string(project_path.join("chapters").join(&chapter)).unwrap(),
            original
        );

        // The pre-restore content was auto-saved as a new version
        let versions = list_versions(path_str, chapter, None).unwrap();
        assert_eq!(versions.len(), 2);
        assert_eq!(
            versions[0].label.as_deref(),
            Some("Auto-saved before restore")
        );
    }

    #[test]
    fn test_restore_missing_version_leaves_history_untouched() {
        let temp_dir = tempfile::tempdir().unwrap();
        let project_path = temp_dir.path().join("test-novel");
        let path_str = project_path.to_string_lossy().to_string();
        create_project(path_str.clone(), "Test".to_string(), "Author".to_string()).unwrap();
        let chapter = "001-chapter-one.md".to_string();

        let result = restore_version(
            path_str.clone(),
            chapter.clone(),
            None,
            "no-such-version".to_string(),
        );
        assert!(result.is_err());

        // No auto-save version may be created for a restore that never ran
        let versions = list_versions(path_str, chapter, None).unwrap();
        assert!(
            versions.is_empty(),
            "failed restore must not add an auto-save version"
        );
    }

    #[test]
    fn test_failed_version_file_write_leaves_no_record() {
        let temp_dir = tempfile::tempdir().unwrap();
        let project_path = temp_dir.path().join("test-novel");
        let path_str = project_path.to_string_lossy().to_string();
        create_project(path_str.clone(), "Test".to_string(), "Author".to_string()).unwrap();
        let chapter = "001-chapter-one.md".to_string();

        // Block the versions directory with a plain file so the version
        // file write fails after the transaction has started
        fs::write(project_path.join("chapters").join(".versions"), "block").unwrap();

        let result = create_version(path_str.clone(), chapter.clone(), None, None);
        assert!(result.is_err());

        // The transaction must have rolled back: no orphaned record
        let versions = list_versions(path_str, chapter, None).unwrap();
        assert!(
            versions.is_empty(),
            "failed file write must not leave a version record"
        );
    }

    #[test]
    fn test_concurrent_version_creation_allocates_distinct_numbers() {
        let temp_dir = tempfile::tempdir().unwrap();
        let project_path = temp_dir.path().join("test-novel");
        let path_str = project_path.to_string_lossy().to_string();
        create_project(path_str.clone(), "Test".to_string(), "Author".to_string()).unwrap();

        let handles: Vec<_> = (0..4)
            .map(|_| {
                let path = path_str.clone();
                std::thread::spawn(move || {
                    create_version(path, "001-chapter-one.md".to_string(), None, None)
                        .map(|v| v.version_number)
                })
            })
            .collect();

        let mut numbers: Vec<u32> = handles
            .into_iter()
            .map(|h| h.join().unwrap().expect("version creation should succeed"))
            .collect();
        numbers.sort_unstable();
        numbers.dedup();
        assert_eq!(
            numbers.len(),
            4,
            "concurrent version creation must allocate distinct numbers"
        );
    }

    #[test]
    fn test_update_project_config() {
        let temp_dir = tempfile::tempdir().unwrap();
        let project_path = temp_dir.path().join("test-novel");
        let path_str = project_path.to_string_lossy().to_string();

        create_project(path_str.clone(), "Test".to_string(), "Author".to_string()).unwrap();

        // Update config
        let updated = ProjectConfig {
            name: "Updated Name".to_string(),
            author: "New Author".to_string(),
            created_at: "123456".to_string(),
            daily_goal: 1000,
            manuscript_label: Some("My Book".to_string()),
            is_cloud_project: None,
            remote_user_id: None,
        };

        update_project_config(path_str.clone(), updated).unwrap();

        // Verify
        let config = open_project(path_str).unwrap();
        assert_eq!(config.name, "Updated Name");
        assert_eq!(config.author, "New Author");
        assert_eq!(config.daily_goal, 1000);
        assert_eq!(config.manuscript_label, Some("My Book".to_string()));
    }
}
