use rusqlite::Connection;
use serde::{Deserialize, Serialize};

use crate::database::{generate_id, now_timestamp};

// ============ Structs ============

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct PlotGridColumn {
    pub id: String,
    pub name: String,
    pub column_type: String,
    pub color: String,
    pub sort_order: i32,
    pub created_at: i64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct PlotGridRow {
    pub id: String,
    pub row_type: String,
    pub chapter_filename: Option<String>,
    pub scene_filename: Option<String>,
    pub label: Option<String>,
    pub sort_order: i32,
    pub created_at: i64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct PlotGridCell {
    pub id: String,
    pub row_id: String,
    pub column_id: String,
    pub content: String,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct CreateColumnInput {
    pub name: String,
    pub column_type: Option<String>,
    pub color: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct CreateManualRowInput {
    pub label: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct PlotGridData {
    pub columns: Vec<PlotGridColumn>,
    pub rows: Vec<PlotGridRow>,
    pub cells: Vec<PlotGridCell>,
}

// ============ Database Helpers ============

fn ensure_db(project_path: &str) -> Result<Connection, String> {
    crate::database::open_project_db(project_path)
}

fn get_next_column_order(conn: &Connection) -> Result<i32, String> {
    let max: Option<i32> = conn
        .query_row("SELECT MAX(sort_order) FROM plot_grid_columns", [], |row| {
            row.get(0)
        })
        .map_err(|e| e.to_string())?;
    Ok(max.unwrap_or(-1) + 1)
}

fn get_next_row_order(conn: &Connection) -> Result<i32, String> {
    let max: Option<i32> = conn
        .query_row("SELECT MAX(sort_order) FROM plot_grid_rows", [], |row| {
            row.get(0)
        })
        .map_err(|e| e.to_string())?;
    Ok(max.unwrap_or(-1) + 1)
}

// ============ Column CRUD ============

#[tauri::command]
pub fn create_plot_grid_column(
    project_path: String,
    input: CreateColumnInput,
) -> Result<PlotGridColumn, String> {
    let conn = ensure_db(&project_path)?;
    let id = generate_id();
    let created_at = now_timestamp();
    let sort_order = get_next_column_order(&conn)?;

    conn.execute(
        "INSERT INTO plot_grid_columns (id, name, column_type, color, sort_order, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        (
            &id,
            &input.name,
            input.column_type.as_deref().unwrap_or("text"),
            input.color.as_deref().unwrap_or("#6366f1"),
            sort_order,
            created_at,
        ),
    )
    .map_err(|e| e.to_string())?;

    Ok(PlotGridColumn {
        id,
        name: input.name,
        column_type: input.column_type.unwrap_or_else(|| "text".to_string()),
        color: input.color.unwrap_or_else(|| "#6366f1".to_string()),
        sort_order,
        created_at,
    })
}

#[tauri::command]
pub fn list_plot_grid_columns(project_path: String) -> Result<Vec<PlotGridColumn>, String> {
    let conn = ensure_db(&project_path)?;

    let mut stmt = conn
        .prepare("SELECT id, name, column_type, color, sort_order, created_at FROM plot_grid_columns ORDER BY sort_order")
        .map_err(|e| e.to_string())?;

    let columns = stmt
        .query_map([], |row| {
            Ok(PlotGridColumn {
                id: row.get(0)?,
                name: row.get(1)?,
                column_type: row.get(2)?,
                color: row.get(3)?,
                sort_order: row.get(4)?,
                created_at: row.get(5)?,
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();

    Ok(columns)
}

#[tauri::command]
pub fn update_plot_grid_column(
    project_path: String,
    id: String,
    name: Option<String>,
    column_type: Option<String>,
    color: Option<String>,
) -> Result<(), String> {
    let conn = ensure_db(&project_path)?;

    let mut updates = vec![];
    let mut params: Vec<Box<dyn rusqlite::ToSql>> = vec![];

    if let Some(ref n) = name {
        updates.push("name = ?");
        params.push(Box::new(n.clone()));
    }
    if let Some(ref t) = column_type {
        updates.push("column_type = ?");
        params.push(Box::new(t.clone()));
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
        "UPDATE plot_grid_columns SET {} WHERE id = ?",
        updates.join(", ")
    );

    let params_refs: Vec<&dyn rusqlite::ToSql> = params.iter().map(|p| p.as_ref()).collect();
    conn.execute(&sql, params_refs.as_slice())
        .map_err(|e| e.to_string())?;

    Ok(())
}

#[tauri::command]
pub fn delete_plot_grid_column(project_path: String, id: String) -> Result<(), String> {
    let conn = ensure_db(&project_path)?;
    conn.execute("DELETE FROM plot_grid_columns WHERE id = ?1", [&id])
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn reorder_plot_grid_columns(
    project_path: String,
    column_ids: Vec<String>,
) -> Result<(), String> {
    let mut conn = ensure_db(&project_path)?;

    // All-or-nothing: a partial reorder leaves duplicate sort positions
    let tx = conn
        .transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)
        .map_err(|e| e.to_string())?;
    for (index, id) in column_ids.iter().enumerate() {
        tx.execute(
            "UPDATE plot_grid_columns SET sort_order = ?1 WHERE id = ?2",
            (index as i32, id),
        )
        .map_err(|e| e.to_string())?;
    }
    tx.commit().map_err(|e| e.to_string())
}

// ============ Row CRUD ============

#[tauri::command]
pub fn create_manual_row(
    project_path: String,
    input: CreateManualRowInput,
) -> Result<PlotGridRow, String> {
    let conn = ensure_db(&project_path)?;
    let id = generate_id();
    let created_at = now_timestamp();
    let sort_order = get_next_row_order(&conn)?;

    conn.execute(
        "INSERT INTO plot_grid_rows (id, row_type, chapter_filename, scene_filename, label, sort_order, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        (
            &id,
            "manual",
            None::<String>,
            None::<String>,
            Some(&input.label),
            sort_order,
            created_at,
        ),
    )
    .map_err(|e| e.to_string())?;

    Ok(PlotGridRow {
        id,
        row_type: "manual".to_string(),
        chapter_filename: None,
        scene_filename: None,
        label: Some(input.label),
        sort_order,
        created_at,
    })
}

#[tauri::command]
pub fn list_plot_grid_rows(project_path: String) -> Result<Vec<PlotGridRow>, String> {
    let conn = ensure_db(&project_path)?;

    let mut stmt = conn
        .prepare("SELECT id, row_type, chapter_filename, scene_filename, label, sort_order, created_at FROM plot_grid_rows ORDER BY sort_order")
        .map_err(|e| e.to_string())?;

    let rows = stmt
        .query_map([], |row| {
            Ok(PlotGridRow {
                id: row.get(0)?,
                row_type: row.get(1)?,
                chapter_filename: row.get(2)?,
                scene_filename: row.get(3)?,
                label: row.get(4)?,
                sort_order: row.get(5)?,
                created_at: row.get(6)?,
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();

    Ok(rows)
}

#[tauri::command]
pub fn update_plot_grid_row(
    project_path: String,
    id: String,
    label: Option<String>,
) -> Result<(), String> {
    let conn = ensure_db(&project_path)?;

    if let Some(ref l) = label {
        conn.execute(
            "UPDATE plot_grid_rows SET label = ?1 WHERE id = ?2 AND row_type = 'manual'",
            (l, &id),
        )
        .map_err(|e| e.to_string())?;
    }

    Ok(())
}

#[tauri::command]
pub fn delete_plot_grid_row(project_path: String, id: String) -> Result<(), String> {
    let conn = ensure_db(&project_path)?;
    // Delete any row type - users have full manual control
    conn.execute("DELETE FROM plot_grid_rows WHERE id = ?1", [&id])
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[derive(Debug, Serialize, Deserialize)]
pub struct CreateChapterRowInput {
    pub chapter_filename: String,
}

#[tauri::command]
pub fn create_chapter_row(
    project_path: String,
    input: CreateChapterRowInput,
) -> Result<PlotGridRow, String> {
    let conn = ensure_db(&project_path)?;
    let id = generate_id();
    let created_at = now_timestamp();
    let sort_order = get_next_row_order(&conn)?;

    conn.execute(
        "INSERT INTO plot_grid_rows (id, row_type, chapter_filename, scene_filename, label, sort_order, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        (
            &id,
            "chapter",
            Some(&input.chapter_filename),
            None::<String>,
            None::<String>,
            sort_order,
            created_at,
        ),
    )
    .map_err(|e| e.to_string())?;

    Ok(PlotGridRow {
        id,
        row_type: "chapter".to_string(),
        chapter_filename: Some(input.chapter_filename),
        scene_filename: None,
        label: None,
        sort_order,
        created_at,
    })
}

#[derive(Debug, Serialize, Deserialize)]
pub struct CreateSceneRowInput {
    pub chapter_filename: String,
    pub scene_filename: String,
}

#[tauri::command]
pub fn create_scene_row(
    project_path: String,
    input: CreateSceneRowInput,
) -> Result<PlotGridRow, String> {
    let conn = ensure_db(&project_path)?;
    let id = generate_id();
    let created_at = now_timestamp();
    let sort_order = get_next_row_order(&conn)?;

    conn.execute(
        "INSERT INTO plot_grid_rows (id, row_type, chapter_filename, scene_filename, label, sort_order, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        (
            &id,
            "scene",
            Some(&input.chapter_filename),
            Some(&input.scene_filename),
            None::<String>,
            sort_order,
            created_at,
        ),
    )
    .map_err(|e| e.to_string())?;

    Ok(PlotGridRow {
        id,
        row_type: "scene".to_string(),
        chapter_filename: Some(input.chapter_filename),
        scene_filename: Some(input.scene_filename),
        label: None,
        sort_order,
        created_at,
    })
}

#[tauri::command]
pub fn reorder_plot_grid_rows(project_path: String, row_ids: Vec<String>) -> Result<(), String> {
    let mut conn = ensure_db(&project_path)?;

    // All-or-nothing: a partial reorder leaves duplicate sort positions
    let tx = conn
        .transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)
        .map_err(|e| e.to_string())?;
    for (index, id) in row_ids.iter().enumerate() {
        tx.execute(
            "UPDATE plot_grid_rows SET sort_order = ?1 WHERE id = ?2",
            (index as i32, id),
        )
        .map_err(|e| e.to_string())?;
    }
    tx.commit().map_err(|e| e.to_string())
}

// ============ Cell CRUD ============

#[tauri::command]
pub fn update_plot_grid_cell(
    project_path: String,
    row_id: String,
    column_id: String,
    content: String,
) -> Result<PlotGridCell, String> {
    let conn = ensure_db(&project_path)?;
    let now = now_timestamp();

    // Try to get existing cell
    let existing: Option<String> = conn
        .query_row(
            "SELECT id FROM plot_grid_cells WHERE row_id = ?1 AND column_id = ?2",
            (&row_id, &column_id),
            |row| row.get(0),
        )
        .ok();

    let cell_id = if let Some(id) = existing {
        // Update existing cell
        conn.execute(
            "UPDATE plot_grid_cells SET content = ?1, updated_at = ?2 WHERE id = ?3",
            (&content, now, &id),
        )
        .map_err(|e| e.to_string())?;
        id
    } else {
        // Create new cell
        let id = generate_id();
        conn.execute(
            "INSERT INTO plot_grid_cells (id, row_id, column_id, content, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            (&id, &row_id, &column_id, &content, now, now),
        )
        .map_err(|e| e.to_string())?;
        id
    };

    // Fetch the cell to return
    let cell = conn
        .query_row(
            "SELECT id, row_id, column_id, content, created_at, updated_at FROM plot_grid_cells WHERE id = ?1",
            [&cell_id],
            |row| {
                Ok(PlotGridCell {
                    id: row.get(0)?,
                    row_id: row.get(1)?,
                    column_id: row.get(2)?,
                    content: row.get(3)?,
                    created_at: row.get(4)?,
                    updated_at: row.get(5)?,
                })
            },
        )
        .map_err(|e| e.to_string())?;

    Ok(cell)
}

#[tauri::command]
pub fn get_plot_grid_cell(
    project_path: String,
    row_id: String,
    column_id: String,
) -> Result<Option<PlotGridCell>, String> {
    let conn = ensure_db(&project_path)?;

    let cell = conn
        .query_row(
            "SELECT id, row_id, column_id, content, created_at, updated_at FROM plot_grid_cells WHERE row_id = ?1 AND column_id = ?2",
            (&row_id, &column_id),
            |row| {
                Ok(PlotGridCell {
                    id: row.get(0)?,
                    row_id: row.get(1)?,
                    column_id: row.get(2)?,
                    content: row.get(3)?,
                    created_at: row.get(4)?,
                    updated_at: row.get(5)?,
                })
            },
        )
        .ok();

    Ok(cell)
}

// ============ Full Grid Loading ============

#[tauri::command]
pub fn load_plot_grid(project_path: String) -> Result<PlotGridData, String> {
    let conn = ensure_db(&project_path)?;

    // Load columns
    let mut col_stmt = conn
        .prepare("SELECT id, name, column_type, color, sort_order, created_at FROM plot_grid_columns ORDER BY sort_order")
        .map_err(|e| e.to_string())?;

    let columns: Vec<PlotGridColumn> = col_stmt
        .query_map([], |row| {
            Ok(PlotGridColumn {
                id: row.get(0)?,
                name: row.get(1)?,
                column_type: row.get(2)?,
                color: row.get(3)?,
                sort_order: row.get(4)?,
                created_at: row.get(5)?,
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();

    // Load rows
    let mut row_stmt = conn
        .prepare("SELECT id, row_type, chapter_filename, scene_filename, label, sort_order, created_at FROM plot_grid_rows ORDER BY sort_order")
        .map_err(|e| e.to_string())?;

    let rows: Vec<PlotGridRow> = row_stmt
        .query_map([], |row| {
            Ok(PlotGridRow {
                id: row.get(0)?,
                row_type: row.get(1)?,
                chapter_filename: row.get(2)?,
                scene_filename: row.get(3)?,
                label: row.get(4)?,
                sort_order: row.get(5)?,
                created_at: row.get(6)?,
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();

    // Load cells
    let mut cell_stmt = conn
        .prepare(
            "SELECT id, row_id, column_id, content, created_at, updated_at FROM plot_grid_cells",
        )
        .map_err(|e| e.to_string())?;

    let cells: Vec<PlotGridCell> = cell_stmt
        .query_map([], |row| {
            Ok(PlotGridCell {
                id: row.get(0)?,
                row_id: row.get(1)?,
                column_id: row.get(2)?,
                content: row.get(3)?,
                created_at: row.get(4)?,
                updated_at: row.get(5)?,
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();

    Ok(PlotGridData {
        columns,
        rows,
        cells,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::database::open_db_at_path;

    fn setup_test_project() -> (tempfile::TempDir, String) {
        let temp_dir = tempfile::tempdir().unwrap();
        let path = temp_dir.path().to_string_lossy().to_string();
        // Initialize database
        let db_path = temp_dir.path().join("database.sqlite");
        open_db_at_path(&db_path).unwrap();
        (temp_dir, path)
    }

    // ============ Column Tests ============

    #[test]
    fn test_create_plot_grid_column() {
        let (_temp, path) = setup_test_project();

        let input = CreateColumnInput {
            name: "Theme".to_string(),
            column_type: Some("text".to_string()),
            color: Some("#ff0000".to_string()),
        };

        let column = create_plot_grid_column(path, input).unwrap();

        assert_eq!(column.name, "Theme");
        assert_eq!(column.column_type, "text");
        assert_eq!(column.color, "#ff0000");
        assert_eq!(column.sort_order, 0);
    }

    #[test]
    fn test_create_column_with_defaults() {
        let (_temp, path) = setup_test_project();

        let input = CreateColumnInput {
            name: "POV".to_string(),
            column_type: None,
            color: None,
        };

        let column = create_plot_grid_column(path, input).unwrap();

        assert_eq!(column.column_type, "text");
        assert_eq!(column.color, "#6366f1");
    }

    #[test]
    fn test_list_plot_grid_columns_ordered() {
        let (_temp, path) = setup_test_project();

        for name in ["Column A", "Column B", "Column C"] {
            create_plot_grid_column(
                path.clone(),
                CreateColumnInput {
                    name: name.to_string(),
                    column_type: None,
                    color: None,
                },
            )
            .unwrap();
        }

        let columns = list_plot_grid_columns(path).unwrap();

        assert_eq!(columns.len(), 3);
        assert_eq!(columns[0].sort_order, 0);
        assert_eq!(columns[1].sort_order, 1);
        assert_eq!(columns[2].sort_order, 2);
    }

    #[test]
    fn test_update_plot_grid_column() {
        let (_temp, path) = setup_test_project();

        let column = create_plot_grid_column(
            path.clone(),
            CreateColumnInput {
                name: "Original".to_string(),
                column_type: None,
                color: None,
            },
        )
        .unwrap();

        update_plot_grid_column(
            path.clone(),
            column.id.clone(),
            Some("Updated".to_string()),
            None,
            Some("#00ff00".to_string()),
        )
        .unwrap();

        let columns = list_plot_grid_columns(path).unwrap();
        let updated = columns.iter().find(|c| c.id == column.id).unwrap();

        assert_eq!(updated.name, "Updated");
        assert_eq!(updated.color, "#00ff00");
    }

    #[test]
    fn test_delete_plot_grid_column() {
        let (_temp, path) = setup_test_project();

        let column = create_plot_grid_column(
            path.clone(),
            CreateColumnInput {
                name: "To Delete".to_string(),
                column_type: None,
                color: None,
            },
        )
        .unwrap();

        assert_eq!(list_plot_grid_columns(path.clone()).unwrap().len(), 1);

        delete_plot_grid_column(path.clone(), column.id).unwrap();

        assert_eq!(list_plot_grid_columns(path).unwrap().len(), 0);
    }

    #[test]
    fn test_reorder_plot_grid_columns() {
        let (_temp, path) = setup_test_project();

        let col1 = create_plot_grid_column(
            path.clone(),
            CreateColumnInput {
                name: "First".to_string(),
                column_type: None,
                color: None,
            },
        )
        .unwrap();

        let col2 = create_plot_grid_column(
            path.clone(),
            CreateColumnInput {
                name: "Second".to_string(),
                column_type: None,
                color: None,
            },
        )
        .unwrap();

        // Reorder: second, first
        reorder_plot_grid_columns(path.clone(), vec![col2.id.clone(), col1.id.clone()]).unwrap();

        let columns = list_plot_grid_columns(path).unwrap();
        assert_eq!(columns[0].name, "Second");
        assert_eq!(columns[1].name, "First");
    }

    // ============ Row Tests ============

    #[test]
    fn test_create_manual_row() {
        let (_temp, path) = setup_test_project();

        let input = CreateManualRowInput {
            label: "Act 1 - Setup".to_string(),
        };

        let row = create_manual_row(path, input).unwrap();

        assert_eq!(row.row_type, "manual");
        assert_eq!(row.label, Some("Act 1 - Setup".to_string()));
        assert!(row.chapter_filename.is_none());
    }

    #[test]
    fn test_create_chapter_row() {
        let (_temp, path) = setup_test_project();

        let input = CreateChapterRowInput {
            chapter_filename: "001-chapter.md".to_string(),
        };

        let row = create_chapter_row(path, input).unwrap();

        assert_eq!(row.row_type, "chapter");
        assert_eq!(row.chapter_filename, Some("001-chapter.md".to_string()));
        assert!(row.scene_filename.is_none());
    }

    #[test]
    fn test_create_scene_row() {
        let (_temp, path) = setup_test_project();

        let input = CreateSceneRowInput {
            chapter_filename: "001-chapter".to_string(),
            scene_filename: "001-scene.md".to_string(),
        };

        let row = create_scene_row(path, input).unwrap();

        assert_eq!(row.row_type, "scene");
        assert_eq!(row.chapter_filename, Some("001-chapter".to_string()));
        assert_eq!(row.scene_filename, Some("001-scene.md".to_string()));
    }

    #[test]
    fn test_list_plot_grid_rows() {
        let (_temp, path) = setup_test_project();

        create_manual_row(
            path.clone(),
            CreateManualRowInput {
                label: "Row 1".to_string(),
            },
        )
        .unwrap();

        create_chapter_row(
            path.clone(),
            CreateChapterRowInput {
                chapter_filename: "001-chapter.md".to_string(),
            },
        )
        .unwrap();

        let rows = list_plot_grid_rows(path).unwrap();

        assert_eq!(rows.len(), 2);
        assert_eq!(rows[0].sort_order, 0);
        assert_eq!(rows[1].sort_order, 1);
    }

    #[test]
    fn test_update_plot_grid_row() {
        let (_temp, path) = setup_test_project();

        let row = create_manual_row(
            path.clone(),
            CreateManualRowInput {
                label: "Original Label".to_string(),
            },
        )
        .unwrap();

        update_plot_grid_row(path.clone(), row.id.clone(), Some("New Label".to_string())).unwrap();

        let rows = list_plot_grid_rows(path).unwrap();
        let updated = rows.iter().find(|r| r.id == row.id).unwrap();

        assert_eq!(updated.label, Some("New Label".to_string()));
    }

    #[test]
    fn test_delete_plot_grid_row() {
        let (_temp, path) = setup_test_project();

        let row = create_manual_row(
            path.clone(),
            CreateManualRowInput {
                label: "To Delete".to_string(),
            },
        )
        .unwrap();

        assert_eq!(list_plot_grid_rows(path.clone()).unwrap().len(), 1);

        delete_plot_grid_row(path.clone(), row.id).unwrap();

        assert_eq!(list_plot_grid_rows(path).unwrap().len(), 0);
    }

    #[test]
    fn test_reorder_plot_grid_rows() {
        let (_temp, path) = setup_test_project();

        let row1 = create_manual_row(
            path.clone(),
            CreateManualRowInput {
                label: "First".to_string(),
            },
        )
        .unwrap();

        let row2 = create_manual_row(
            path.clone(),
            CreateManualRowInput {
                label: "Second".to_string(),
            },
        )
        .unwrap();

        // Reorder
        reorder_plot_grid_rows(path.clone(), vec![row2.id.clone(), row1.id.clone()]).unwrap();

        let rows = list_plot_grid_rows(path).unwrap();
        assert_eq!(rows[0].label, Some("Second".to_string()));
        assert_eq!(rows[1].label, Some("First".to_string()));
    }

    // ============ Cell Tests ============

    #[test]
    fn test_update_plot_grid_cell_create() {
        let (_temp, path) = setup_test_project();

        let column = create_plot_grid_column(
            path.clone(),
            CreateColumnInput {
                name: "Theme".to_string(),
                column_type: None,
                color: None,
            },
        )
        .unwrap();

        let row = create_manual_row(
            path.clone(),
            CreateManualRowInput {
                label: "Row".to_string(),
            },
        )
        .unwrap();

        let cell = update_plot_grid_cell(
            path,
            row.id.clone(),
            column.id.clone(),
            "Love conquers all".to_string(),
        )
        .unwrap();

        assert_eq!(cell.row_id, row.id);
        assert_eq!(cell.column_id, column.id);
        assert_eq!(cell.content, "Love conquers all");
    }

    #[test]
    fn test_update_plot_grid_cell_update() {
        let (_temp, path) = setup_test_project();

        let column = create_plot_grid_column(
            path.clone(),
            CreateColumnInput {
                name: "Theme".to_string(),
                column_type: None,
                color: None,
            },
        )
        .unwrap();

        let row = create_manual_row(
            path.clone(),
            CreateManualRowInput {
                label: "Row".to_string(),
            },
        )
        .unwrap();

        // Create cell
        update_plot_grid_cell(
            path.clone(),
            row.id.clone(),
            column.id.clone(),
            "Original".to_string(),
        )
        .unwrap();

        // Update cell
        let updated = update_plot_grid_cell(
            path,
            row.id.clone(),
            column.id.clone(),
            "Updated content".to_string(),
        )
        .unwrap();

        assert_eq!(updated.content, "Updated content");
    }

    #[test]
    fn test_get_plot_grid_cell() {
        let (_temp, path) = setup_test_project();

        let column = create_plot_grid_column(
            path.clone(),
            CreateColumnInput {
                name: "Test".to_string(),
                column_type: None,
                color: None,
            },
        )
        .unwrap();

        let row = create_manual_row(
            path.clone(),
            CreateManualRowInput {
                label: "Row".to_string(),
            },
        )
        .unwrap();

        // No cell yet
        let cell = get_plot_grid_cell(path.clone(), row.id.clone(), column.id.clone()).unwrap();
        assert!(cell.is_none());

        // Create cell
        update_plot_grid_cell(
            path.clone(),
            row.id.clone(),
            column.id.clone(),
            "Content".to_string(),
        )
        .unwrap();

        // Now cell exists
        let cell = get_plot_grid_cell(path, row.id, column.id).unwrap();
        assert!(cell.is_some());
        assert_eq!(cell.unwrap().content, "Content");
    }

    // ============ Full Grid Tests ============

    #[test]
    fn test_load_plot_grid() {
        let (_temp, path) = setup_test_project();

        // Create columns
        let col1 = create_plot_grid_column(
            path.clone(),
            CreateColumnInput {
                name: "POV".to_string(),
                column_type: None,
                color: None,
            },
        )
        .unwrap();

        let col2 = create_plot_grid_column(
            path.clone(),
            CreateColumnInput {
                name: "Theme".to_string(),
                column_type: None,
                color: None,
            },
        )
        .unwrap();

        // Create rows
        let row1 = create_manual_row(
            path.clone(),
            CreateManualRowInput {
                label: "Act 1".to_string(),
            },
        )
        .unwrap();

        let row2 = create_chapter_row(
            path.clone(),
            CreateChapterRowInput {
                chapter_filename: "001-chapter.md".to_string(),
            },
        )
        .unwrap();

        // Create some cells
        update_plot_grid_cell(
            path.clone(),
            row1.id.clone(),
            col1.id.clone(),
            "Sarah".to_string(),
        )
        .unwrap();

        update_plot_grid_cell(
            path.clone(),
            row2.id.clone(),
            col2.id.clone(),
            "Redemption".to_string(),
        )
        .unwrap();

        // Load full grid
        let grid = load_plot_grid(path).unwrap();

        assert_eq!(grid.columns.len(), 2);
        assert_eq!(grid.rows.len(), 2);
        assert_eq!(grid.cells.len(), 2);
    }

    #[test]
    fn test_load_empty_plot_grid() {
        let (_temp, path) = setup_test_project();

        let grid = load_plot_grid(path).unwrap();

        assert!(grid.columns.is_empty());
        assert!(grid.rows.is_empty());
        assert!(grid.cells.is_empty());
    }
}
