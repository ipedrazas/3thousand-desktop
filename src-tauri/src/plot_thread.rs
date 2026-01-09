use rusqlite::Connection;
use serde::{Deserialize, Serialize};
use std::path::PathBuf;

use crate::database::{generate_id, init_database, now_timestamp};

#[derive(Debug, Serialize, Deserialize)]
pub struct PlotThread {
    pub id: String,
    pub name: String,
    pub description: String,
    pub color: String,
    pub created_at: i64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct CreatePlotThreadInput {
    pub name: String,
    pub description: Option<String>,
    pub color: Option<String>,
}

fn get_db_path(project_path: &str) -> PathBuf {
    PathBuf::from(project_path).join("database.sqlite")
}

fn ensure_db(project_path: &str) -> Result<Connection, String> {
    let db_path = get_db_path(project_path);
    init_database(&db_path)?;
    Connection::open(&db_path).map_err(|e| e.to_string())
}

// ============ Plot Thread CRUD ============

#[tauri::command]
pub fn create_plot_thread(
    project_path: String,
    input: CreatePlotThreadInput,
) -> Result<PlotThread, String> {
    let conn = ensure_db(&project_path)?;
    let id = generate_id();
    let created_at = now_timestamp();

    conn.execute(
        "INSERT INTO plot_threads (id, name, description, color, created_at) VALUES (?1, ?2, ?3, ?4, ?5)",
        (
            &id,
            &input.name,
            input.description.as_deref().unwrap_or(""),
            input.color.as_deref().unwrap_or("#22c55e"),
            created_at,
        ),
    )
    .map_err(|e| e.to_string())?;

    Ok(PlotThread {
        id,
        name: input.name,
        description: input.description.unwrap_or_default(),
        color: input.color.unwrap_or_else(|| "#22c55e".to_string()),
        created_at,
    })
}

#[tauri::command]
pub fn list_plot_threads(project_path: String) -> Result<Vec<PlotThread>, String> {
    let conn = ensure_db(&project_path)?;

    let mut stmt = conn
        .prepare("SELECT id, name, description, color, created_at FROM plot_threads ORDER BY name")
        .map_err(|e| e.to_string())?;

    let threads = stmt
        .query_map([], |row| {
            Ok(PlotThread {
                id: row.get(0)?,
                name: row.get(1)?,
                description: row.get(2)?,
                color: row.get(3)?,
                created_at: row.get(4)?,
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();

    Ok(threads)
}

#[tauri::command]
pub fn update_plot_thread(
    project_path: String,
    id: String,
    name: Option<String>,
    description: Option<String>,
    color: Option<String>,
) -> Result<(), String> {
    let conn = ensure_db(&project_path)?;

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

    if updates.is_empty() {
        return Ok(());
    }

    params.push(Box::new(id.clone()));
    let sql = format!(
        "UPDATE plot_threads SET {} WHERE id = ?",
        updates.join(", ")
    );

    let params_refs: Vec<&dyn rusqlite::ToSql> = params.iter().map(|p| p.as_ref()).collect();
    conn.execute(&sql, params_refs.as_slice())
        .map_err(|e| e.to_string())?;

    Ok(())
}

#[tauri::command]
pub fn delete_plot_thread(project_path: String, id: String) -> Result<(), String> {
    let conn = ensure_db(&project_path)?;
    conn.execute("DELETE FROM plot_threads WHERE id = ?1", [&id])
        .map_err(|e| e.to_string())?;
    Ok(())
}

// ============ Chapter-PlotThread Associations ============

#[tauri::command]
pub fn add_plot_thread_to_chapter(
    project_path: String,
    chapter_filename: String,
    plot_thread_id: String,
) -> Result<(), String> {
    let conn = ensure_db(&project_path)?;
    conn.execute(
        "INSERT OR IGNORE INTO chapter_plot_threads (chapter_filename, plot_thread_id) VALUES (?1, ?2)",
        (&chapter_filename, &plot_thread_id),
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn remove_plot_thread_from_chapter(
    project_path: String,
    chapter_filename: String,
    plot_thread_id: String,
) -> Result<(), String> {
    let conn = ensure_db(&project_path)?;
    conn.execute(
        "DELETE FROM chapter_plot_threads WHERE chapter_filename = ?1 AND plot_thread_id = ?2",
        (&chapter_filename, &plot_thread_id),
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn get_chapter_plot_threads(
    project_path: String,
    chapter_filename: String,
) -> Result<Vec<String>, String> {
    let conn = ensure_db(&project_path)?;

    let mut stmt = conn
        .prepare("SELECT plot_thread_id FROM chapter_plot_threads WHERE chapter_filename = ?1")
        .map_err(|e| e.to_string())?;

    let ids = stmt
        .query_map([&chapter_filename], |row| row.get(0))
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();

    Ok(ids)
}

#[tauri::command]
pub fn get_plot_thread_chapters(
    project_path: String,
    plot_thread_id: String,
) -> Result<Vec<String>, String> {
    let conn = ensure_db(&project_path)?;

    let mut stmt = conn
        .prepare("SELECT chapter_filename FROM chapter_plot_threads WHERE plot_thread_id = ?1")
        .map_err(|e| e.to_string())?;

    let filenames = stmt
        .query_map([&plot_thread_id], |row| row.get(0))
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();

    Ok(filenames)
}
