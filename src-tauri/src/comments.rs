//! Margin notes ("comments") anchored to a range of text inside a chapter
//! or scene.
//!
//! The manuscript files on disk stay pure markdown: a comment's anchor
//! lives here as the quoted text plus its surrounding context and the
//! plain-text offset it was created at. The frontend re-resolves that
//! anchor against the document each time a chapter or scene is opened, and
//! writes the anchor back whenever an edit moves it, so the recorded offset
//! stays close to the truth.

use rusqlite::Connection;
use serde::{Deserialize, Serialize};

use crate::database::{generate_id, now_timestamp};

#[derive(Debug, Serialize, Deserialize)]
pub struct SceneComment {
    pub id: String,
    pub chapter_filename: String,
    pub scene_filename: Option<String>,
    /// Set when the comment points at a note in the Notes section
    pub note_id: Option<String>,
    pub body: String,
    /// The text the comment was anchored to
    pub quote: String,
    /// Text immediately before/after the quote, used to disambiguate when
    /// the same quote occurs more than once
    pub prefix: String,
    pub suffix: String,
    /// Plain-text offset the quote started at when last anchored
    pub text_offset: i64,
    pub resolved: bool,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Deserialize)]
pub struct CreateCommentInput {
    pub chapter_filename: String,
    pub scene_filename: Option<String>,
    pub note_id: Option<String>,
    pub body: Option<String>,
    pub quote: String,
    pub prefix: Option<String>,
    pub suffix: Option<String>,
    pub text_offset: i64,
}

/// One comment's re-anchored position, as observed in the editor
#[derive(Debug, Deserialize)]
pub struct AnchorUpdate {
    pub id: String,
    pub quote: String,
    pub prefix: String,
    pub suffix: String,
    pub text_offset: i64,
}

const COMMENT_COLUMNS: &str = "id, chapter_filename, scene_filename, note_id, body, quote, \
     prefix, suffix, text_offset, resolved, created_at, updated_at";

fn comment_from_row(row: &rusqlite::Row) -> rusqlite::Result<SceneComment> {
    Ok(SceneComment {
        id: row.get(0)?,
        chapter_filename: row.get(1)?,
        scene_filename: row.get(2)?,
        note_id: row.get(3)?,
        body: row.get(4)?,
        quote: row.get(5)?,
        prefix: row.get(6)?,
        suffix: row.get(7)?,
        text_offset: row.get(8)?,
        resolved: row.get::<_, i64>(9)? != 0,
        created_at: row.get(10)?,
        updated_at: row.get(11)?,
    })
}

fn ensure_db(project_path: &str) -> Result<Connection, String> {
    crate::database::open_project_db(project_path)
}

/// List every comment anchored in one chapter or scene, oldest first.
/// scene_filename is None for flat chapters.
#[tauri::command]
pub fn list_scene_comments(
    project_path: String,
    chapter_filename: String,
    scene_filename: Option<String>,
) -> Result<Vec<SceneComment>, String> {
    let conn = ensure_db(&project_path)?;
    let mut stmt = conn
        .prepare(&format!(
            "SELECT {COMMENT_COLUMNS} FROM scene_comments
             WHERE chapter_filename = ?1
               AND (scene_filename = ?2 OR (?2 IS NULL AND scene_filename IS NULL))
             ORDER BY created_at ASC"
        ))
        .map_err(|e| e.to_string())?;

    let comments = stmt
        .query_map((&chapter_filename, &scene_filename), comment_from_row)
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();

    Ok(comments)
}

/// Count open (unresolved) comments per chapter/scene across the project,
/// for badges in the chapter list
#[tauri::command]
pub fn count_open_scene_comments(
    project_path: String,
) -> Result<Vec<(String, Option<String>, i64)>, String> {
    let conn = ensure_db(&project_path)?;
    let mut stmt = conn
        .prepare(
            "SELECT chapter_filename, scene_filename, COUNT(*) FROM scene_comments
             WHERE resolved = 0
             GROUP BY chapter_filename, scene_filename",
        )
        .map_err(|e| e.to_string())?;

    let counts = stmt
        .query_map([], |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)))
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();

    Ok(counts)
}

/// Create a comment anchored to the given quote
#[tauri::command]
pub fn create_scene_comment(
    project_path: String,
    input: CreateCommentInput,
) -> Result<SceneComment, String> {
    if input.quote.trim().is_empty() {
        return Err("A comment needs some selected text to anchor to".to_string());
    }

    let conn = ensure_db(&project_path)?;
    let id = generate_id();
    let now = now_timestamp();
    let comment = SceneComment {
        id,
        chapter_filename: input.chapter_filename,
        scene_filename: input.scene_filename,
        note_id: input.note_id,
        body: input.body.unwrap_or_default(),
        quote: input.quote,
        prefix: input.prefix.unwrap_or_default(),
        suffix: input.suffix.unwrap_or_default(),
        text_offset: input.text_offset,
        resolved: false,
        created_at: now,
        updated_at: now,
    };

    conn.execute(
        "INSERT INTO scene_comments (id, chapter_filename, scene_filename, note_id, body, \
         quote, prefix, suffix, text_offset, resolved, created_at, updated_at) \
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, 0, ?10, ?10)",
        (
            &comment.id,
            &comment.chapter_filename,
            &comment.scene_filename,
            &comment.note_id,
            &comment.body,
            &comment.quote,
            &comment.prefix,
            &comment.suffix,
            comment.text_offset,
            now,
        ),
    )
    .map_err(|e| e.to_string())?;

    Ok(comment)
}

/// Update a comment's body, linked note or resolved state. Fields left
/// None keep their current value; note_id is cleared by passing
/// clear_note = true, since None there means "unchanged".
#[tauri::command]
pub fn update_scene_comment(
    project_path: String,
    id: String,
    body: Option<String>,
    note_id: Option<String>,
    clear_note: Option<bool>,
    resolved: Option<bool>,
) -> Result<SceneComment, String> {
    let conn = ensure_db(&project_path)?;
    let existing = conn
        .query_row(
            &format!("SELECT {COMMENT_COLUMNS} FROM scene_comments WHERE id = ?1"),
            [&id],
            comment_from_row,
        )
        .map_err(|e| e.to_string())?;

    let new_body = body.unwrap_or(existing.body);
    let new_note_id = if clear_note.unwrap_or(false) {
        None
    } else {
        note_id.or(existing.note_id)
    };
    let new_resolved = resolved.unwrap_or(existing.resolved);
    let now = now_timestamp();

    conn.execute(
        "UPDATE scene_comments SET body = ?1, note_id = ?2, resolved = ?3, updated_at = ?4 \
         WHERE id = ?5",
        (&new_body, &new_note_id, i64::from(new_resolved), now, &id),
    )
    .map_err(|e| e.to_string())?;

    Ok(SceneComment {
        body: new_body,
        note_id: new_note_id,
        resolved: new_resolved,
        updated_at: now,
        ..existing
    })
}

/// Persist re-anchored positions after edits moved the highlighted ranges.
/// Written in one transaction so a save never leaves anchors half-updated.
#[tauri::command]
pub fn update_comment_anchors(
    project_path: String,
    anchors: Vec<AnchorUpdate>,
) -> Result<(), String> {
    if anchors.is_empty() {
        return Ok(());
    }

    let mut conn = ensure_db(&project_path)?;
    let tx = conn
        .transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)
        .map_err(|e| e.to_string())?;
    for anchor in &anchors {
        tx.execute(
            "UPDATE scene_comments SET quote = ?1, prefix = ?2, suffix = ?3, text_offset = ?4 \
             WHERE id = ?5",
            (
                &anchor.quote,
                &anchor.prefix,
                &anchor.suffix,
                anchor.text_offset,
                &anchor.id,
            ),
        )
        .map_err(|e| e.to_string())?;
    }
    tx.commit().map_err(|e| e.to_string())
}

/// Delete a comment
#[tauri::command]
pub fn delete_scene_comment(project_path: String, id: String) -> Result<(), String> {
    let conn = ensure_db(&project_path)?;
    conn.execute("DELETE FROM scene_comments WHERE id = ?1", [&id])
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn setup() -> (tempfile::TempDir, String) {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().to_string_lossy().to_string();
        // Opening creates the schema
        ensure_db(&path).unwrap();
        (dir, path)
    }

    fn input(chapter: &str, scene: Option<&str>, quote: &str) -> CreateCommentInput {
        CreateCommentInput {
            chapter_filename: chapter.to_string(),
            scene_filename: scene.map(str::to_string),
            note_id: None,
            body: Some("why is he here?".to_string()),
            quote: quote.to_string(),
            prefix: Some("Alice met ".to_string()),
            suffix: Some(" at dawn.".to_string()),
            text_offset: 10,
        }
    }

    #[test]
    fn creates_and_lists_comments_for_a_scene() {
        let (_dir, path) = setup();
        create_scene_comment(
            path.clone(),
            input("001-one", Some("001-opening.md"), "the tall man"),
        )
        .unwrap();

        let listed = list_scene_comments(
            path.clone(),
            "001-one".to_string(),
            Some("001-opening.md".to_string()),
        )
        .unwrap();
        assert_eq!(listed.len(), 1);
        assert_eq!(listed[0].quote, "the tall man");
        assert_eq!(listed[0].text_offset, 10);
        assert!(!listed[0].resolved);
    }

    #[test]
    fn flat_chapter_comments_are_kept_apart_from_scene_comments() {
        let (_dir, path) = setup();
        create_scene_comment(path.clone(), input("001-one.md", None, "flat")).unwrap();
        create_scene_comment(path.clone(), input("001-one.md", Some("001-a.md"), "scene")).unwrap();

        let flat = list_scene_comments(path.clone(), "001-one.md".to_string(), None).unwrap();
        assert_eq!(flat.len(), 1);
        assert_eq!(flat[0].quote, "flat");

        let scened = list_scene_comments(
            path.clone(),
            "001-one.md".to_string(),
            Some("001-a.md".to_string()),
        )
        .unwrap();
        assert_eq!(scened.len(), 1);
        assert_eq!(scened[0].quote, "scene");
    }

    #[test]
    fn rejects_a_comment_with_no_quote() {
        let (_dir, path) = setup();
        let err = create_scene_comment(path, input("001-one.md", None, "   ")).unwrap_err();
        assert!(err.contains("selected text"));
    }

    #[test]
    fn updates_body_and_resolved_state_independently() {
        let (_dir, path) = setup();
        let created =
            create_scene_comment(path.clone(), input("001-one.md", None, "quote")).unwrap();

        let updated = update_scene_comment(
            path.clone(),
            created.id.clone(),
            Some("rewritten".to_string()),
            None,
            None,
            None,
        )
        .unwrap();
        assert_eq!(updated.body, "rewritten");
        assert!(!updated.resolved);

        let resolved = update_scene_comment(
            path.clone(),
            created.id.clone(),
            None,
            None,
            None,
            Some(true),
        )
        .unwrap();
        assert_eq!(resolved.body, "rewritten");
        assert!(resolved.resolved);
    }

    #[test]
    fn clears_a_linked_note_only_when_asked() {
        let (_dir, path) = setup();
        let conn = ensure_db(&path).unwrap();
        conn.execute(
            "INSERT INTO notes (id, title, content, category, created_at, updated_at) \
             VALUES ('n1', 'Grey Man', '', 'General', 1, 1)",
            [],
        )
        .unwrap();
        let created =
            create_scene_comment(path.clone(), input("001-one.md", None, "quote")).unwrap();

        let linked = update_scene_comment(
            path.clone(),
            created.id.clone(),
            None,
            Some("n1".to_string()),
            None,
            None,
        )
        .unwrap();
        assert_eq!(linked.note_id.as_deref(), Some("n1"));

        // A plain body edit must not drop the link
        let edited = update_scene_comment(
            path.clone(),
            created.id.clone(),
            Some("edited".to_string()),
            None,
            None,
            None,
        )
        .unwrap();
        assert_eq!(edited.note_id.as_deref(), Some("n1"));

        let cleared = update_scene_comment(
            path.clone(),
            created.id.clone(),
            None,
            None,
            Some(true),
            None,
        )
        .unwrap();
        assert_eq!(cleared.note_id, None);
    }

    #[test]
    fn deleting_a_linked_note_keeps_the_comment() {
        let (_dir, path) = setup();
        let conn = ensure_db(&path).unwrap();
        conn.execute(
            "INSERT INTO notes (id, title, content, category, created_at, updated_at) \
             VALUES ('n1', 'Grey Man', '', 'General', 1, 1)",
            [],
        )
        .unwrap();
        let created =
            create_scene_comment(path.clone(), input("001-one.md", None, "quote")).unwrap();
        update_scene_comment(
            path.clone(),
            created.id.clone(),
            None,
            Some("n1".to_string()),
            None,
            None,
        )
        .unwrap();

        conn.execute("DELETE FROM notes WHERE id = 'n1'", [])
            .unwrap();

        let listed = list_scene_comments(path, "001-one.md".to_string(), None).unwrap();
        assert_eq!(listed.len(), 1);
        assert_eq!(listed[0].note_id, None);
    }

    #[test]
    fn writes_back_re_anchored_positions() {
        let (_dir, path) = setup();
        let created =
            create_scene_comment(path.clone(), input("001-one.md", None, "quote")).unwrap();

        update_comment_anchors(
            path.clone(),
            vec![AnchorUpdate {
                id: created.id.clone(),
                quote: "quote".to_string(),
                prefix: "moved ".to_string(),
                suffix: " along".to_string(),
                text_offset: 512,
            }],
        )
        .unwrap();

        let listed = list_scene_comments(path, "001-one.md".to_string(), None).unwrap();
        assert_eq!(listed[0].text_offset, 512);
        assert_eq!(listed[0].prefix, "moved ");
    }

    #[test]
    fn counts_only_open_comments() {
        let (_dir, path) = setup();
        let a = create_scene_comment(path.clone(), input("001-one.md", None, "a")).unwrap();
        create_scene_comment(path.clone(), input("001-one.md", None, "b")).unwrap();
        create_scene_comment(path.clone(), input("002-two", Some("001-x.md"), "c")).unwrap();
        update_scene_comment(path.clone(), a.id, None, None, None, Some(true)).unwrap();

        let counts = count_open_scene_comments(path).unwrap();
        assert!(counts.contains(&("001-one.md".to_string(), None, 1)));
        assert!(counts.contains(&("002-two".to_string(), Some("001-x.md".to_string()), 1)));
    }

    #[test]
    fn deletes_a_comment() {
        let (_dir, path) = setup();
        let created =
            create_scene_comment(path.clone(), input("001-one.md", None, "quote")).unwrap();
        delete_scene_comment(path.clone(), created.id).unwrap();
        assert!(list_scene_comments(path, "001-one.md".to_string(), None)
            .unwrap()
            .is_empty());
    }
}
