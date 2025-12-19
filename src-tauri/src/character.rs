use rusqlite::Connection;
use serde::{Deserialize, Serialize};
use std::path::PathBuf;

use crate::database::{generate_id, init_database, now_timestamp};

#[derive(Debug, Serialize, Deserialize)]
pub struct Character {
    pub id: String,
    pub name: String,
    pub description: String,
    pub color: String,
    pub group_id: Option<String>,
    pub created_at: i64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct CharacterGroup {
    pub id: String,
    pub name: String,
    pub created_at: i64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct CreateCharacterInput {
    pub name: String,
    pub description: Option<String>,
    pub color: Option<String>,
    pub group_id: Option<String>,
}

fn get_db_path(project_path: &str) -> PathBuf {
    PathBuf::from(project_path).join("database.sqlite")
}

fn ensure_db(project_path: &str) -> Result<Connection, String> {
    let db_path = get_db_path(project_path);
    init_database(&db_path)?;
    Connection::open(&db_path).map_err(|e| e.to_string())
}

// ============ Character CRUD ============

#[tauri::command]
pub fn create_character(project_path: String, input: CreateCharacterInput) -> Result<Character, String> {
    let conn = ensure_db(&project_path)?;
    let id = generate_id();
    let created_at = now_timestamp();

    conn.execute(
        "INSERT INTO characters (id, name, description, color, group_id, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        (
            &id,
            &input.name,
            input.description.as_deref().unwrap_or(""),
            input.color.as_deref().unwrap_or("#6366f1"),
            &input.group_id,
            created_at,
        ),
    )
    .map_err(|e| e.to_string())?;

    Ok(Character {
        id,
        name: input.name,
        description: input.description.unwrap_or_default(),
        color: input.color.unwrap_or_else(|| "#6366f1".to_string()),
        group_id: input.group_id,
        created_at,
    })
}

#[tauri::command]
pub fn list_characters(project_path: String) -> Result<Vec<Character>, String> {
    let conn = ensure_db(&project_path)?;

    let mut stmt = conn
        .prepare("SELECT id, name, description, color, group_id, created_at FROM characters ORDER BY name")
        .map_err(|e| e.to_string())?;

    let characters = stmt
        .query_map([], |row| {
            Ok(Character {
                id: row.get(0)?,
                name: row.get(1)?,
                description: row.get(2)?,
                color: row.get(3)?,
                group_id: row.get(4)?,
                created_at: row.get(5)?,
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();

    Ok(characters)
}

#[tauri::command]
pub fn update_character(
    project_path: String,
    id: String,
    name: Option<String>,
    description: Option<String>,
    color: Option<String>,
    group_id: Option<String>,
) -> Result<(), String> {
    let conn = ensure_db(&project_path)?;

    // Build dynamic update query
    let mut updates = vec![];
    let mut params: Vec<Box<dyn rusqlite::ToSql>> = vec![];

    if let Some(ref n) = name {
        updates.push("name = ?");
        params.push(Box::new(n.clone()));
    }
    if let Some(ref d) = description {
        updates.push("description = ?");
        params.push(Box::new(d.clone()));
    }
    if let Some(ref c) = color {
        updates.push("color = ?");
        params.push(Box::new(c.clone()));
    }
    if group_id.is_some() {
        updates.push("group_id = ?");
        params.push(Box::new(group_id.clone()));
    }

    if updates.is_empty() {
        return Ok(());
    }

    params.push(Box::new(id.clone()));
    let sql = format!("UPDATE characters SET {} WHERE id = ?", updates.join(", "));

    let params_refs: Vec<&dyn rusqlite::ToSql> = params.iter().map(|p| p.as_ref()).collect();
    conn.execute(&sql, params_refs.as_slice())
        .map_err(|e| e.to_string())?;

    Ok(())
}

#[tauri::command]
pub fn delete_character(project_path: String, id: String) -> Result<(), String> {
    let conn = ensure_db(&project_path)?;
    conn.execute("DELETE FROM characters WHERE id = ?1", [&id])
        .map_err(|e| e.to_string())?;
    Ok(())
}

// ============ Character Groups ============

#[tauri::command]
pub fn create_character_group(project_path: String, name: String) -> Result<CharacterGroup, String> {
    let conn = ensure_db(&project_path)?;
    let id = generate_id();
    let created_at = now_timestamp();

    conn.execute(
        "INSERT INTO character_groups (id, name, created_at) VALUES (?1, ?2, ?3)",
        (&id, &name, created_at),
    )
    .map_err(|e| e.to_string())?;

    Ok(CharacterGroup { id, name, created_at })
}

#[tauri::command]
pub fn list_character_groups(project_path: String) -> Result<Vec<CharacterGroup>, String> {
    let conn = ensure_db(&project_path)?;

    let mut stmt = conn
        .prepare("SELECT id, name, created_at FROM character_groups ORDER BY name")
        .map_err(|e| e.to_string())?;

    let groups = stmt
        .query_map([], |row| {
            Ok(CharacterGroup {
                id: row.get(0)?,
                name: row.get(1)?,
                created_at: row.get(2)?,
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();

    Ok(groups)
}

#[tauri::command]
pub fn delete_character_group(project_path: String, id: String) -> Result<(), String> {
    let conn = ensure_db(&project_path)?;
    conn.execute("DELETE FROM character_groups WHERE id = ?1", [&id])
        .map_err(|e| e.to_string())?;
    Ok(())
}

// ============ Chapter-Character Associations ============

#[tauri::command]
pub fn add_character_to_chapter(
    project_path: String,
    chapter_filename: String,
    character_id: String,
) -> Result<(), String> {
    let conn = ensure_db(&project_path)?;
    conn.execute(
        "INSERT OR IGNORE INTO chapter_characters (chapter_filename, character_id) VALUES (?1, ?2)",
        (&chapter_filename, &character_id),
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn remove_character_from_chapter(
    project_path: String,
    chapter_filename: String,
    character_id: String,
) -> Result<(), String> {
    let conn = ensure_db(&project_path)?;
    conn.execute(
        "DELETE FROM chapter_characters WHERE chapter_filename = ?1 AND character_id = ?2",
        (&chapter_filename, &character_id),
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn get_chapter_characters(project_path: String, chapter_filename: String) -> Result<Vec<String>, String> {
    let conn = ensure_db(&project_path)?;

    let mut stmt = conn
        .prepare("SELECT character_id FROM chapter_characters WHERE chapter_filename = ?1")
        .map_err(|e| e.to_string())?;

    let ids = stmt
        .query_map([&chapter_filename], |row| row.get(0))
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();

    Ok(ids)
}

#[tauri::command]
pub fn get_character_chapters(project_path: String, character_id: String) -> Result<Vec<String>, String> {
    let conn = ensure_db(&project_path)?;

    let mut stmt = conn
        .prepare("SELECT chapter_filename FROM chapter_characters WHERE character_id = ?1")
        .map_err(|e| e.to_string())?;

    let filenames = stmt
        .query_map([&character_id], |row| row.get(0))
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();

    Ok(filenames)
}
