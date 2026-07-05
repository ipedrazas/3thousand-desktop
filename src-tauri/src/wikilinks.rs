use regex::Regex;
use rusqlite::Connection;
use serde::{Deserialize, Serialize};
use std::path::PathBuf;

use crate::database::{generate_id, now_timestamp};

#[derive(Debug, Serialize, Deserialize)]
pub struct NoteLink {
    pub id: String,
    pub source_note_id: String,
    pub target_type: String,
    pub target_id: String,
    pub target_scene_id: Option<String>,
    pub display_text: String,
    pub created_at: i64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct LinkTarget {
    pub target_type: String,
    pub target_id: String,
    pub target_scene_id: Option<String>,
    pub display_name: String,
    pub color: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct Backlink {
    pub note_id: String,
    pub note_title: String,
    pub display_text: String,
}

fn ensure_db(project_path: &str) -> Result<Connection, String> {
    crate::database::open_project_db(project_path)
}

/// Extract title from chapter/scene filename (e.g., "001-chapter-one.md" -> "Chapter One")
fn filename_to_title(filename: &str) -> String {
    let name = filename
        .trim_end_matches(".md")
        .split('-')
        .skip(1) // Skip the numeric prefix
        .collect::<Vec<_>>()
        .join(" ");

    // Capitalize first letter of each word
    name.split_whitespace()
        .map(|word| {
            let mut chars = word.chars();
            match chars.next() {
                None => String::new(),
                Some(first) => first.to_uppercase().collect::<String>() + chars.as_str(),
            }
        })
        .collect::<Vec<_>>()
        .join(" ")
}

/// Get all characters from the database
fn get_all_characters(conn: &Connection) -> Result<Vec<LinkTarget>, String> {
    let mut stmt = conn
        .prepare("SELECT id, name, color FROM characters ORDER BY name")
        .map_err(|e| e.to_string())?;

    let targets = stmt
        .query_map([], |row| {
            Ok(LinkTarget {
                target_type: "character".to_string(),
                target_id: row.get(0)?,
                target_scene_id: None,
                display_name: row.get(1)?,
                color: row.get(2)?,
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();

    Ok(targets)
}

/// Get all chapters from the filesystem
fn get_all_chapters(project_path: &str) -> Result<Vec<LinkTarget>, String> {
    let chapters_dir = PathBuf::from(project_path).join("chapters");
    if !chapters_dir.exists() {
        return Ok(vec![]);
    }

    let mut targets = Vec::new();
    let entries = std::fs::read_dir(&chapters_dir).map_err(|e| e.to_string())?;

    for entry in entries.flatten() {
        let path = entry.path();
        let filename = entry.file_name().to_string_lossy().to_string();

        if path.is_file() && filename.ends_with(".md") {
            targets.push(LinkTarget {
                target_type: "chapter".to_string(),
                target_id: filename.clone(),
                target_scene_id: None,
                display_name: filename_to_title(&filename),
                color: None,
            });
        } else if path.is_dir() {
            // This is a chapter folder (with scenes)
            targets.push(LinkTarget {
                target_type: "chapter".to_string(),
                target_id: filename.clone(),
                target_scene_id: None,
                display_name: filename_to_title(&filename),
                color: None,
            });
        }
    }

    targets.sort_by(|a, b| a.display_name.cmp(&b.display_name));
    Ok(targets)
}

/// Get all scenes from the filesystem
fn get_all_scenes(project_path: &str) -> Result<Vec<LinkTarget>, String> {
    let chapters_dir = PathBuf::from(project_path).join("chapters");
    if !chapters_dir.exists() {
        return Ok(vec![]);
    }

    let mut targets = Vec::new();
    let entries = std::fs::read_dir(&chapters_dir).map_err(|e| e.to_string())?;

    for entry in entries.flatten() {
        let path = entry.path();
        let chapter_filename = entry.file_name().to_string_lossy().to_string();

        if path.is_dir() {
            // This is a chapter folder with scenes
            if let Ok(scene_entries) = std::fs::read_dir(&path) {
                for scene_entry in scene_entries.flatten() {
                    let scene_path = scene_entry.path();
                    let scene_filename = scene_entry.file_name().to_string_lossy().to_string();

                    if scene_path.is_file() && scene_filename.ends_with(".md") {
                        targets.push(LinkTarget {
                            target_type: "scene".to_string(),
                            target_id: chapter_filename.clone(),
                            target_scene_id: Some(scene_filename.clone()),
                            display_name: filename_to_title(&scene_filename),
                            color: None,
                        });
                    }
                }
            }
        }
    }

    targets.sort_by(|a, b| a.display_name.cmp(&b.display_name));
    Ok(targets)
}

/// Get all notes from the database
fn get_all_notes(conn: &Connection) -> Result<Vec<LinkTarget>, String> {
    let mut stmt = conn
        .prepare("SELECT id, title FROM notes ORDER BY title")
        .map_err(|e| e.to_string())?;

    let targets = stmt
        .query_map([], |row| {
            Ok(LinkTarget {
                target_type: "note".to_string(),
                target_id: row.get(0)?,
                target_scene_id: None,
                display_name: row.get(1)?,
                color: None,
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();

    Ok(targets)
}

/// Get all possible link targets for autocomplete
#[tauri::command]
pub fn get_link_targets(project_path: String) -> Result<Vec<LinkTarget>, String> {
    let conn = ensure_db(&project_path)?;

    let mut all_targets = Vec::new();

    // Get characters
    all_targets.extend(get_all_characters(&conn)?);

    // Get chapters
    all_targets.extend(get_all_chapters(&project_path)?);

    // Get scenes
    all_targets.extend(get_all_scenes(&project_path)?);

    // Get notes
    all_targets.extend(get_all_notes(&conn)?);

    Ok(all_targets)
}

/// Resolve a wikilink display text to its target
/// Priority: Character > Chapter > Scene > Note
#[tauri::command]
pub fn resolve_wikilink(
    project_path: String,
    display_text: String,
) -> Result<Option<LinkTarget>, String> {
    let conn = ensure_db(&project_path)?;
    let search_text = display_text.to_lowercase();

    // 1. Try exact character name match (case-insensitive)
    let characters = get_all_characters(&conn)?;
    if let Some(target) = characters
        .iter()
        .find(|c| c.display_name.to_lowercase() == search_text)
    {
        return Ok(Some(target.clone()));
    }

    // 2. Try exact chapter title match
    let chapters = get_all_chapters(&project_path)?;
    if let Some(target) = chapters
        .iter()
        .find(|c| c.display_name.to_lowercase() == search_text)
    {
        return Ok(Some(target.clone()));
    }

    // 3. Try exact scene title match
    let scenes = get_all_scenes(&project_path)?;
    if let Some(target) = scenes
        .iter()
        .find(|s| s.display_name.to_lowercase() == search_text)
    {
        return Ok(Some(target.clone()));
    }

    // 4. Try exact note title match
    let notes = get_all_notes(&conn)?;
    if let Some(target) = notes
        .iter()
        .find(|n| n.display_name.to_lowercase() == search_text)
    {
        return Ok(Some(target.clone()));
    }

    // 5. Try partial matches in same priority order
    if let Some(target) = characters
        .iter()
        .find(|c| c.display_name.to_lowercase().contains(&search_text))
    {
        return Ok(Some(target.clone()));
    }

    if let Some(target) = chapters
        .iter()
        .find(|c| c.display_name.to_lowercase().contains(&search_text))
    {
        return Ok(Some(target.clone()));
    }

    if let Some(target) = scenes
        .iter()
        .find(|s| s.display_name.to_lowercase().contains(&search_text))
    {
        return Ok(Some(target.clone()));
    }

    if let Some(target) = notes
        .iter()
        .find(|n| n.display_name.to_lowercase().contains(&search_text))
    {
        return Ok(Some(target.clone()));
    }

    Ok(None)
}

/// Parse wikilinks from content and sync to database
#[tauri::command]
pub fn sync_note_links(
    project_path: String,
    note_id: String,
    content: String,
) -> Result<Vec<NoteLink>, String> {
    let now = now_timestamp();

    // Parse and resolve all wikilinks before touching the database so the
    // delete + reinsert below is one short transaction
    let wikilink_regex = Regex::new(r"\[\[([^\]]+)\]\]").map_err(|e| e.to_string())?;

    let mut links = Vec::new();
    for cap in wikilink_regex.captures_iter(&content) {
        let display_text = cap.get(1).map(|m| m.as_str()).unwrap_or("");
        if display_text.is_empty() {
            continue;
        }

        if let Ok(Some(target)) = resolve_wikilink(project_path.clone(), display_text.to_string()) {
            links.push(NoteLink {
                id: generate_id(),
                source_note_id: note_id.clone(),
                target_type: target.target_type,
                target_id: target.target_id,
                target_scene_id: target.target_scene_id,
                display_text: display_text.to_string(),
                created_at: now,
            });
        }
    }

    // Replace the note's links atomically: a failure keeps the previous set
    let mut conn = ensure_db(&project_path)?;
    let tx = conn
        .transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)
        .map_err(|e| e.to_string())?;
    tx.execute(
        "DELETE FROM note_links WHERE source_note_id = ?1",
        [&note_id],
    )
    .map_err(|e| e.to_string())?;
    for link in &links {
        tx.execute(
            "INSERT OR IGNORE INTO note_links (id, source_note_id, target_type, target_id, target_scene_id, display_text, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            (&link.id, &link.source_note_id, &link.target_type, &link.target_id, &link.target_scene_id, &link.display_text, link.created_at),
        )
        .map_err(|e| e.to_string())?;
    }
    tx.commit().map_err(|e| e.to_string())?;

    Ok(links)
}

/// Get backlinks for a character
#[tauri::command]
pub fn get_character_backlinks(
    project_path: String,
    character_id: String,
) -> Result<Vec<Backlink>, String> {
    let conn = ensure_db(&project_path)?;

    let mut stmt = conn
        .prepare(
            r#"
            SELECT nl.source_note_id, n.title, nl.display_text
            FROM note_links nl
            JOIN notes n ON nl.source_note_id = n.id
            WHERE nl.target_type = 'character' AND nl.target_id = ?1
            ORDER BY n.updated_at DESC
            "#,
        )
        .map_err(|e| e.to_string())?;

    let backlinks = stmt
        .query_map([&character_id], |row| {
            Ok(Backlink {
                note_id: row.get(0)?,
                note_title: row.get(1)?,
                display_text: row.get(2)?,
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();

    Ok(backlinks)
}

/// Get backlinks for a chapter
#[tauri::command]
pub fn get_chapter_backlinks(
    project_path: String,
    chapter_filename: String,
) -> Result<Vec<Backlink>, String> {
    let conn = ensure_db(&project_path)?;

    let mut stmt = conn
        .prepare(
            r#"
            SELECT nl.source_note_id, n.title, nl.display_text
            FROM note_links nl
            JOIN notes n ON nl.source_note_id = n.id
            WHERE nl.target_type = 'chapter' AND nl.target_id = ?1
            ORDER BY n.updated_at DESC
            "#,
        )
        .map_err(|e| e.to_string())?;

    let backlinks = stmt
        .query_map([&chapter_filename], |row| {
            Ok(Backlink {
                note_id: row.get(0)?,
                note_title: row.get(1)?,
                display_text: row.get(2)?,
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();

    Ok(backlinks)
}

/// Get backlinks for a scene
#[tauri::command]
pub fn get_scene_backlinks(
    project_path: String,
    chapter_filename: String,
    scene_filename: String,
) -> Result<Vec<Backlink>, String> {
    let conn = ensure_db(&project_path)?;

    let mut stmt = conn
        .prepare(
            r#"
            SELECT nl.source_note_id, n.title, nl.display_text
            FROM note_links nl
            JOIN notes n ON nl.source_note_id = n.id
            WHERE nl.target_type = 'scene' AND nl.target_id = ?1 AND nl.target_scene_id = ?2
            ORDER BY n.updated_at DESC
            "#,
        )
        .map_err(|e| e.to_string())?;

    let backlinks = stmt
        .query_map([&chapter_filename, &scene_filename], |row| {
            Ok(Backlink {
                note_id: row.get(0)?,
                note_title: row.get(1)?,
                display_text: row.get(2)?,
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();

    Ok(backlinks)
}

/// Get backlinks for a note
#[tauri::command]
pub fn get_note_backlinks(project_path: String, note_id: String) -> Result<Vec<Backlink>, String> {
    let conn = ensure_db(&project_path)?;

    let mut stmt = conn
        .prepare(
            r#"
            SELECT nl.source_note_id, n.title, nl.display_text
            FROM note_links nl
            JOIN notes n ON nl.source_note_id = n.id
            WHERE nl.target_type = 'note' AND nl.target_id = ?1
            ORDER BY n.updated_at DESC
            "#,
        )
        .map_err(|e| e.to_string())?;

    let backlinks = stmt
        .query_map([&note_id], |row| {
            Ok(Backlink {
                note_id: row.get(0)?,
                note_title: row.get(1)?,
                display_text: row.get(2)?,
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();

    Ok(backlinks)
}
