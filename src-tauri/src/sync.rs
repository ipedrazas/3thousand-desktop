use crate::database::{init_database, now_timestamp};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;

const API_BASE_URL: &str = "https://3thousand.org";

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct RemoteStory {
    pub id: String,
    pub title: String,
    pub content: String,
    pub author_id: String,
    pub privacy_level: Option<String>,
    pub word_count: i32,
    pub version_number: i32,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct SyncMetadata {
    pub chapter_filename: String,
    pub remote_id: Option<String>,
    pub remote_version: i32,
    pub last_synced_at: Option<i64>,
    pub sync_status: String,
    pub content_hash: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct SyncResult {
    pub chapter_filename: String,
    pub action: String, // "created", "updated", "conflict", "unchanged"
    pub remote_id: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct CreateStoryRequest {
    pub title: String,
    pub content: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub privacy_level: Option<String>,
}

fn calculate_content_hash(content: &str) -> String {
    use std::collections::hash_map::DefaultHasher;
    use std::hash::{Hash, Hasher};
    let mut hasher = DefaultHasher::new();
    content.hash(&mut hasher);
    format!("{:x}", hasher.finish())
}

fn slugify(title: &str) -> String {
    title
        .to_lowercase()
        .chars()
        .map(|c| if c.is_alphanumeric() { c } else { '-' })
        .collect::<String>()
        .split('-')
        .filter(|s| !s.is_empty())
        .collect::<Vec<_>>()
        .join("-")
}

fn get_next_chapter_number(chapters_dir: &PathBuf) -> u32 {
    let mut max_num = 0u32;
    if let Ok(entries) = fs::read_dir(chapters_dir) {
        for entry in entries.flatten() {
            let name = entry.file_name().to_string_lossy().to_string();
            if let Some(num_str) = name.split('-').next() {
                if let Ok(num) = num_str.parse::<u32>() {
                    max_num = max_num.max(num);
                }
            }
        }
    }
    max_num + 1
}

/// Pull stories from 3thousand.org and save them as chapters
#[tauri::command]
pub async fn pull_stories(
    project_path: String,
    access_token: String,
) -> Result<Vec<SyncResult>, String> {
    let project_path = PathBuf::from(&project_path);
    let chapters_dir = project_path.join("chapters");
    let db_path = project_path.join("database.sqlite");

    // Initialize database if needed
    init_database(&db_path)?;

    // Fetch stories from API
    let client = reqwest::Client::new();
    let response = client
        .get(format!("{}/api/stories/my?limit=100", API_BASE_URL))
        .header("Authorization", format!("Bearer {}", access_token))
        .send()
        .await
        .map_err(|e| format!("Network error: {}", e))?;

    if !response.status().is_success() {
        return Err(format!("Failed to fetch stories: {}", response.status()));
    }

    let stories: Vec<RemoteStory> = response
        .json()
        .await
        .map_err(|e| format!("Failed to parse stories: {}", e))?;

    // Open database connection
    let conn = rusqlite::Connection::open(&db_path).map_err(|e| e.to_string())?;

    // Get existing sync metadata
    let mut existing_metadata: HashMap<String, SyncMetadata> = HashMap::new();
    {
        let mut stmt = conn
            .prepare("SELECT chapter_filename, remote_id, remote_version, last_synced_at, sync_status, content_hash FROM sync_metadata")
            .map_err(|e| e.to_string())?;

        let rows = stmt
            .query_map([], |row| {
                Ok(SyncMetadata {
                    chapter_filename: row.get(0)?,
                    remote_id: row.get(1)?,
                    remote_version: row.get(2)?,
                    last_synced_at: row.get(3)?,
                    sync_status: row.get(4)?,
                    content_hash: row.get(5)?,
                })
            })
            .map_err(|e| e.to_string())?;

        for meta in rows.flatten() {
            if let Some(ref remote_id) = meta.remote_id {
                existing_metadata.insert(remote_id.clone(), meta);
            }
        }
    }

    let mut results: Vec<SyncResult> = Vec::new();

    for story in stories {
        // Check if we already have this story synced
        if let Some(meta) = existing_metadata.get(&story.id) {
            // Check if remote version is newer
            if story.version_number > meta.remote_version {
                // Read current local content to check if modified
                let chapter_path = chapters_dir.join(&meta.chapter_filename);
                let local_content = fs::read_to_string(&chapter_path).unwrap_or_default();
                let local_hash = calculate_content_hash(&local_content);

                if meta.content_hash.as_ref() == Some(&local_hash) {
                    // Local unchanged, safe to update
                    let content = format!("# {}\n\n{}", story.title, story.content);
                    fs::write(&chapter_path, &content).map_err(|e| e.to_string())?;

                    let new_hash = calculate_content_hash(&content);
                    conn.execute(
                        "UPDATE sync_metadata SET remote_version = ?1, last_synced_at = ?2, sync_status = 'synced', content_hash = ?3 WHERE chapter_filename = ?4",
                        rusqlite::params![story.version_number, now_timestamp(), new_hash, meta.chapter_filename],
                    ).map_err(|e| e.to_string())?;

                    results.push(SyncResult {
                        chapter_filename: meta.chapter_filename.clone(),
                        action: "updated".to_string(),
                        remote_id: Some(story.id.clone()),
                    });
                } else {
                    // Local modified, mark as conflict
                    conn.execute(
                        "UPDATE sync_metadata SET sync_status = 'conflict' WHERE chapter_filename = ?1",
                        rusqlite::params![meta.chapter_filename],
                    ).map_err(|e| e.to_string())?;

                    results.push(SyncResult {
                        chapter_filename: meta.chapter_filename.clone(),
                        action: "conflict".to_string(),
                        remote_id: Some(story.id.clone()),
                    });
                }
            } else {
                results.push(SyncResult {
                    chapter_filename: meta.chapter_filename.clone(),
                    action: "unchanged".to_string(),
                    remote_id: Some(story.id.clone()),
                });
            }
        } else {
            // New story, create chapter
            let next_num = get_next_chapter_number(&chapters_dir);
            let slug = slugify(&story.title);
            let filename = format!("{:03}-{}.md", next_num, slug);
            let chapter_path = chapters_dir.join(&filename);

            let content = format!("# {}\n\n{}", story.title, story.content);
            fs::write(&chapter_path, &content).map_err(|e| e.to_string())?;

            let content_hash = calculate_content_hash(&content);
            conn.execute(
                "INSERT INTO sync_metadata (chapter_filename, remote_id, remote_version, last_synced_at, sync_status, content_hash) VALUES (?1, ?2, ?3, ?4, 'synced', ?5)",
                rusqlite::params![filename, story.id, story.version_number, now_timestamp(), content_hash],
            ).map_err(|e| e.to_string())?;

            results.push(SyncResult {
                chapter_filename: filename,
                action: "created".to_string(),
                remote_id: Some(story.id),
            });
        }
    }

    Ok(results)
}

/// Push a chapter to 3thousand.org as a new story
#[tauri::command]
pub async fn push_chapter(
    project_path: String,
    chapter_filename: String,
    access_token: String,
) -> Result<SyncResult, String> {
    let project_path = PathBuf::from(&project_path);
    let chapters_dir = project_path.join("chapters");
    let db_path = project_path.join("database.sqlite");
    let chapter_path = chapters_dir.join(&chapter_filename);

    // Read chapter content
    let content =
        fs::read_to_string(&chapter_path).map_err(|e| format!("Failed to read chapter: {}", e))?;

    // Extract title from first h1
    let title = content
        .lines()
        .find(|line| line.starts_with("# "))
        .map(|line| line.trim_start_matches("# ").to_string())
        .unwrap_or_else(|| chapter_filename.replace(".md", "").replace("-", " "));

    // Get content without the title line
    let body = content
        .lines()
        .skip_while(|line| line.starts_with("# ") || line.trim().is_empty())
        .collect::<Vec<_>>()
        .join("\n")
        .trim()
        .to_string();

    // Check if already synced
    let conn = rusqlite::Connection::open(&db_path).map_err(|e| e.to_string())?;
    let existing: Option<(String, String)> = conn
        .query_row(
            "SELECT remote_id, sync_status FROM sync_metadata WHERE chapter_filename = ?1",
            rusqlite::params![chapter_filename],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )
        .ok();

    let client = reqwest::Client::new();

    if let Some((remote_id, _)) = existing {
        // Update existing story
        let response = client
            .put(format!("{}/api/stories/{}", API_BASE_URL, remote_id))
            .header("Authorization", format!("Bearer {}", access_token))
            .json(&CreateStoryRequest {
                title: title.clone(),
                content: body,
                privacy_level: Some("private".to_string()),
            })
            .send()
            .await
            .map_err(|e| format!("Network error: {}", e))?;

        if !response.status().is_success() {
            let error_text = response.text().await.unwrap_or_default();
            return Err(format!("Failed to update story: {}", error_text));
        }

        let updated_story: RemoteStory = response
            .json()
            .await
            .map_err(|e| format!("Failed to parse response: {}", e))?;

        let content_hash = calculate_content_hash(&content);
        conn.execute(
            "UPDATE sync_metadata SET remote_version = ?1, last_synced_at = ?2, sync_status = 'synced', content_hash = ?3 WHERE chapter_filename = ?4",
            rusqlite::params![updated_story.version_number, now_timestamp(), content_hash, chapter_filename],
        ).map_err(|e| e.to_string())?;

        Ok(SyncResult {
            chapter_filename,
            action: "updated".to_string(),
            remote_id: Some(remote_id),
        })
    } else {
        // Create new story
        let response = client
            .post(format!("{}/api/stories", API_BASE_URL))
            .header("Authorization", format!("Bearer {}", access_token))
            .json(&CreateStoryRequest {
                title: title.clone(),
                content: body,
                privacy_level: Some("private".to_string()),
            })
            .send()
            .await
            .map_err(|e| format!("Network error: {}", e))?;

        if !response.status().is_success() {
            let error_text = response.text().await.unwrap_or_default();
            return Err(format!("Failed to create story: {}", error_text));
        }

        let new_story: RemoteStory = response
            .json()
            .await
            .map_err(|e| format!("Failed to parse response: {}", e))?;

        let content_hash = calculate_content_hash(&content);
        conn.execute(
            "INSERT INTO sync_metadata (chapter_filename, remote_id, remote_version, last_synced_at, sync_status, content_hash) VALUES (?1, ?2, ?3, ?4, 'synced', ?5)",
            rusqlite::params![chapter_filename, new_story.id, new_story.version_number, now_timestamp(), content_hash],
        ).map_err(|e| e.to_string())?;

        Ok(SyncResult {
            chapter_filename,
            action: "created".to_string(),
            remote_id: Some(new_story.id),
        })
    }
}

/// Get sync status for all chapters in a cloud project
#[tauri::command]
pub fn get_sync_status(project_path: String) -> Result<Vec<SyncMetadata>, String> {
    let project_path = PathBuf::from(&project_path);
    let db_path = project_path.join("database.sqlite");
    let chapters_dir = project_path.join("chapters");

    // Initialize database if needed
    init_database(&db_path)?;

    let conn = rusqlite::Connection::open(&db_path).map_err(|e| e.to_string())?;

    // Get all sync metadata
    let mut metadata: HashMap<String, SyncMetadata> = HashMap::new();
    {
        let mut stmt = conn
            .prepare("SELECT chapter_filename, remote_id, remote_version, last_synced_at, sync_status, content_hash FROM sync_metadata")
            .map_err(|e| e.to_string())?;

        let rows = stmt
            .query_map([], |row| {
                Ok(SyncMetadata {
                    chapter_filename: row.get(0)?,
                    remote_id: row.get(1)?,
                    remote_version: row.get(2)?,
                    last_synced_at: row.get(3)?,
                    sync_status: row.get(4)?,
                    content_hash: row.get(5)?,
                })
            })
            .map_err(|e| e.to_string())?;

        for meta in rows.flatten() {
            metadata.insert(meta.chapter_filename.clone(), meta);
        }
    }

    // Get all chapter files
    let mut results: Vec<SyncMetadata> = Vec::new();

    if let Ok(entries) = fs::read_dir(&chapters_dir) {
        for entry in entries.flatten() {
            let name = entry.file_name().to_string_lossy().to_string();
            if name.ends_with(".md") && !name.starts_with(".") {
                if let Some(meta) = metadata.get(&name) {
                    // Check if local content has changed
                    let chapter_path = chapters_dir.join(&name);
                    let local_content = fs::read_to_string(&chapter_path).unwrap_or_default();
                    let local_hash = calculate_content_hash(&local_content);

                    let mut meta_clone = meta.clone();
                    if meta.sync_status == "synced"
                        && meta.content_hash.as_ref() != Some(&local_hash)
                    {
                        meta_clone.sync_status = "modified".to_string();
                    }
                    results.push(meta_clone);
                } else {
                    // New local chapter, not yet synced
                    results.push(SyncMetadata {
                        chapter_filename: name,
                        remote_id: None,
                        remote_version: 0,
                        last_synced_at: None,
                        sync_status: "new".to_string(),
                        content_hash: None,
                    });
                }
            }
        }
    }

    Ok(results)
}

/// Mark a chapter's sync status as modified (called when content changes)
#[tauri::command]
pub fn mark_chapter_modified(project_path: String, chapter_filename: String) -> Result<(), String> {
    let project_path = PathBuf::from(&project_path);
    let db_path = project_path.join("database.sqlite");

    let conn = rusqlite::Connection::open(&db_path).map_err(|e| e.to_string())?;

    // Only mark as modified if it was previously synced
    conn.execute(
        "UPDATE sync_metadata SET sync_status = 'modified' WHERE chapter_filename = ?1 AND sync_status = 'synced'",
        rusqlite::params![chapter_filename],
    ).map_err(|e| e.to_string())?;

    Ok(())
}

// ============ Notes Sync ============

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct RemoteNote {
    pub id: String,
    pub title: String,
    pub content: String,
    #[serde(default)]
    pub category: Option<String>,
    pub author_id: String,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct NoteSyncMetadata {
    pub note_id: String,
    pub remote_id: Option<String>,
    pub last_synced_at: Option<i64>,
    pub sync_status: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct NoteSyncResult {
    pub note_id: String,
    pub action: String, // "created", "updated", "conflict", "unchanged"
    pub remote_id: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct CreateNoteRequest {
    pub title: String,
    pub content: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub category: Option<String>,
}

/// Pull notes from 3thousand.org
#[tauri::command]
pub async fn pull_notes(
    project_path: String,
    access_token: String,
) -> Result<Vec<NoteSyncResult>, String> {
    let project_path = PathBuf::from(&project_path);
    let db_path = project_path.join("database.sqlite");

    // Initialize database if needed
    init_database(&db_path)?;

    // Fetch notes from API
    let client = reqwest::Client::new();
    let response = client
        .get(format!("{}/api/notes?limit=100", API_BASE_URL))
        .header("Authorization", format!("Bearer {}", access_token))
        .send()
        .await
        .map_err(|e| format!("Network error: {}", e))?;

    if !response.status().is_success() {
        return Err(format!("Failed to fetch notes: {}", response.status()));
    }

    let remote_notes: Vec<RemoteNote> = response
        .json()
        .await
        .map_err(|e| format!("Failed to parse notes: {}", e))?;

    let conn = rusqlite::Connection::open(&db_path).map_err(|e| e.to_string())?;

    // Get existing notes sync metadata by remote_id
    let mut existing_by_remote: HashMap<String, NoteSyncMetadata> = HashMap::new();
    {
        let mut stmt = conn
            .prepare("SELECT note_id, remote_id, last_synced_at, sync_status FROM notes_sync_metadata WHERE remote_id IS NOT NULL")
            .map_err(|e| e.to_string())?;

        let rows = stmt
            .query_map([], |row| {
                Ok(NoteSyncMetadata {
                    note_id: row.get(0)?,
                    remote_id: row.get(1)?,
                    last_synced_at: row.get(2)?,
                    sync_status: row.get(3)?,
                })
            })
            .map_err(|e| e.to_string())?;

        for meta in rows.flatten() {
            if let Some(ref remote_id) = meta.remote_id {
                existing_by_remote.insert(remote_id.clone(), meta);
            }
        }
    }

    let mut results: Vec<NoteSyncResult> = Vec::new();

    for remote_note in remote_notes {
        if let Some(meta) = existing_by_remote.get(&remote_note.id) {
            // Already synced - check if we need to update
            // For now, just mark as unchanged (could add version checking later)
            results.push(NoteSyncResult {
                note_id: meta.note_id.clone(),
                action: "unchanged".to_string(),
                remote_id: Some(remote_note.id),
            });
        } else {
            // New remote note - create locally
            let note_id = crate::database::generate_id();
            let now = now_timestamp();
            let category = remote_note
                .category
                .unwrap_or_else(|| "General".to_string());

            conn.execute(
                "INSERT INTO notes (id, title, content, category, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                rusqlite::params![note_id, remote_note.title, remote_note.content, category, now, now],
            ).map_err(|e| e.to_string())?;

            conn.execute(
                "INSERT INTO notes_sync_metadata (note_id, remote_id, last_synced_at, sync_status) VALUES (?1, ?2, ?3, 'synced')",
                rusqlite::params![note_id, remote_note.id, now],
            ).map_err(|e| e.to_string())?;

            results.push(NoteSyncResult {
                note_id,
                action: "created".to_string(),
                remote_id: Some(remote_note.id),
            });
        }
    }

    Ok(results)
}

/// Push a note to 3thousand.org
#[tauri::command]
pub async fn push_note(
    project_path: String,
    note_id: String,
    access_token: String,
) -> Result<NoteSyncResult, String> {
    let project_path = PathBuf::from(&project_path);
    let db_path = project_path.join("database.sqlite");

    let conn = rusqlite::Connection::open(&db_path).map_err(|e| e.to_string())?;

    // Get the note
    let note: (String, String, String) = conn
        .query_row(
            "SELECT title, content, category FROM notes WHERE id = ?1",
            rusqlite::params![note_id],
            |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
        )
        .map_err(|e| format!("Note not found: {}", e))?;

    // Check if already synced
    let existing: Option<String> = conn
        .query_row(
            "SELECT remote_id FROM notes_sync_metadata WHERE note_id = ?1",
            rusqlite::params![note_id],
            |row| row.get(0),
        )
        .ok();

    let client = reqwest::Client::new();

    if let Some(remote_id) = existing {
        // Update existing remote note
        let response = client
            .put(format!("{}/api/notes/{}", API_BASE_URL, remote_id))
            .header("Authorization", format!("Bearer {}", access_token))
            .json(&CreateNoteRequest {
                title: note.0,
                content: note.1,
                category: Some(note.2),
            })
            .send()
            .await
            .map_err(|e| format!("Network error: {}", e))?;

        if !response.status().is_success() {
            let error_text = response.text().await.unwrap_or_default();
            return Err(format!("Failed to update note: {}", error_text));
        }

        let now = now_timestamp();
        conn.execute(
            "UPDATE notes_sync_metadata SET last_synced_at = ?1, sync_status = 'synced' WHERE note_id = ?2",
            rusqlite::params![now, note_id],
        ).map_err(|e| e.to_string())?;

        Ok(NoteSyncResult {
            note_id,
            action: "updated".to_string(),
            remote_id: Some(remote_id),
        })
    } else {
        // Create new remote note
        let response = client
            .post(format!("{}/api/notes", API_BASE_URL))
            .header("Authorization", format!("Bearer {}", access_token))
            .json(&CreateNoteRequest {
                title: note.0,
                content: note.1,
                category: Some(note.2),
            })
            .send()
            .await
            .map_err(|e| format!("Network error: {}", e))?;

        if !response.status().is_success() {
            let error_text = response.text().await.unwrap_or_default();
            return Err(format!("Failed to create note: {}", error_text));
        }

        let new_note: RemoteNote = response
            .json()
            .await
            .map_err(|e| format!("Failed to parse response: {}", e))?;

        let now = now_timestamp();
        conn.execute(
            "INSERT INTO notes_sync_metadata (note_id, remote_id, last_synced_at, sync_status) VALUES (?1, ?2, ?3, 'synced')",
            rusqlite::params![note_id, new_note.id, now],
        ).map_err(|e| e.to_string())?;

        Ok(NoteSyncResult {
            note_id,
            action: "created".to_string(),
            remote_id: Some(new_note.id),
        })
    }
}

// ============ Shared Stories ============

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct SharedStory {
    pub id: String,
    pub title: String,
    pub content: String,
    pub author_id: String,
    #[serde(default)]
    pub author_name: Option<String>,
    #[serde(default)]
    pub privacy_level: Option<String>,
    #[serde(default)]
    pub word_count: i32,
    pub created_at: String,
    pub updated_at: String,
}

/// Fetch stories shared with the current user
#[tauri::command]
pub async fn get_shared_stories(access_token: String) -> Result<Vec<SharedStory>, String> {
    let client = reqwest::Client::new();
    let response = client
        .get(format!("{}/api/stories/shared?limit=100", API_BASE_URL))
        .header("Authorization", format!("Bearer {}", access_token))
        .send()
        .await
        .map_err(|e| format!("Network error: {}", e))?;

    if !response.status().is_success() {
        return Err(format!(
            "Failed to fetch shared stories: {}",
            response.status()
        ));
    }

    let stories: Vec<SharedStory> = response
        .json()
        .await
        .map_err(|e| format!("Failed to parse shared stories: {}", e))?;

    Ok(stories)
}

/// Fetch a single story by ID
#[tauri::command]
pub async fn get_story(story_id: String, access_token: String) -> Result<SharedStory, String> {
    let client = reqwest::Client::new();
    let response = client
        .get(format!("{}/api/stories/{}", API_BASE_URL, story_id))
        .header("Authorization", format!("Bearer {}", access_token))
        .send()
        .await
        .map_err(|e| format!("Network error: {}", e))?;

    if !response.status().is_success() {
        return Err(format!("Failed to fetch story: {}", response.status()));
    }

    let story: SharedStory = response
        .json()
        .await
        .map_err(|e| format!("Failed to parse story: {}", e))?;

    Ok(story)
}

/// Get sync status for all notes
#[tauri::command]
pub fn get_notes_sync_status(project_path: String) -> Result<Vec<NoteSyncMetadata>, String> {
    let project_path = PathBuf::from(&project_path);
    let db_path = project_path.join("database.sqlite");

    init_database(&db_path)?;

    let conn = rusqlite::Connection::open(&db_path).map_err(|e| e.to_string())?;

    // Get all notes with their sync status
    let mut stmt = conn
        .prepare(
            "SELECT n.id, nsm.remote_id, nsm.last_synced_at, COALESCE(nsm.sync_status, 'local') as sync_status
             FROM notes n
             LEFT JOIN notes_sync_metadata nsm ON n.id = nsm.note_id"
        )
        .map_err(|e| e.to_string())?;

    let results = stmt
        .query_map([], |row| {
            Ok(NoteSyncMetadata {
                note_id: row.get(0)?,
                remote_id: row.get(1)?,
                last_synced_at: row.get(2)?,
                sync_status: row.get(3)?,
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();

    Ok(results)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_calculate_content_hash_consistency() {
        let hash1 = calculate_content_hash("test content");
        let hash2 = calculate_content_hash("test content");
        assert_eq!(hash1, hash2, "Same content should produce same hash");
    }

    #[test]
    fn test_calculate_content_hash_different_content() {
        let hash1 = calculate_content_hash("content a");
        let hash2 = calculate_content_hash("content b");
        assert_ne!(
            hash1, hash2,
            "Different content should produce different hash"
        );
    }

    #[test]
    fn test_calculate_content_hash_empty_string() {
        let hash = calculate_content_hash("");
        assert!(
            !hash.is_empty(),
            "Empty content should still produce a hash"
        );
    }

    #[test]
    fn test_calculate_content_hash_whitespace_matters() {
        let hash1 = calculate_content_hash("hello world");
        let hash2 = calculate_content_hash("hello  world");
        assert_ne!(hash1, hash2, "Whitespace differences should affect hash");
    }

    #[test]
    fn test_slugify_basic() {
        assert_eq!(slugify("My Great Chapter"), "my-great-chapter");
        assert_eq!(slugify("Hello World"), "hello-world");
    }

    #[test]
    fn test_slugify_special_characters() {
        assert_eq!(slugify("Chapter #1!"), "chapter-1");
        assert_eq!(slugify("What's Next?"), "what-s-next");
        assert_eq!(slugify("Hello, World!"), "hello-world");
    }

    #[test]
    fn test_slugify_extra_spaces() {
        assert_eq!(slugify("  spaces  everywhere  "), "spaces-everywhere");
        assert_eq!(slugify("multiple   spaces"), "multiple-spaces");
    }

    #[test]
    fn test_slugify_numbers() {
        assert_eq!(slugify("Chapter 1"), "chapter-1");
        assert_eq!(slugify("2024 Year Review"), "2024-year-review");
    }

    #[test]
    fn test_slugify_already_lowercase() {
        assert_eq!(slugify("already lowercase"), "already-lowercase");
    }

    #[test]
    fn test_slugify_single_word() {
        assert_eq!(slugify("Prologue"), "prologue");
        assert_eq!(slugify("EPILOGUE"), "epilogue");
    }

    #[test]
    fn test_get_next_chapter_number_empty_dir() {
        let temp_dir = tempfile::tempdir().unwrap();
        let chapters_dir = temp_dir.path().to_path_buf();

        // Empty directory should return 1
        assert_eq!(get_next_chapter_number(&chapters_dir), 1);
    }

    #[test]
    fn test_get_next_chapter_number_with_chapters() {
        let temp_dir = tempfile::tempdir().unwrap();
        let chapters_dir = temp_dir.path().to_path_buf();

        // Create some chapter files
        fs::write(chapters_dir.join("001-first.md"), "content").unwrap();
        fs::write(chapters_dir.join("002-second.md"), "content").unwrap();
        fs::write(chapters_dir.join("005-fifth.md"), "content").unwrap();

        // Should return max + 1 = 6
        assert_eq!(get_next_chapter_number(&chapters_dir), 6);
    }

    #[test]
    fn test_get_next_chapter_number_ignores_non_numeric() {
        let temp_dir = tempfile::tempdir().unwrap();
        let chapters_dir = temp_dir.path().to_path_buf();

        // Create files with and without numeric prefixes
        fs::write(chapters_dir.join("003-chapter.md"), "content").unwrap();
        fs::write(chapters_dir.join("readme.txt"), "content").unwrap();
        fs::write(chapters_dir.join("notes"), "content").unwrap();

        // Should only consider numeric prefixes
        assert_eq!(get_next_chapter_number(&chapters_dir), 4);
    }

    #[test]
    fn test_get_next_chapter_number_nonexistent_dir() {
        let nonexistent = PathBuf::from("/nonexistent/path/that/does/not/exist");

        // Non-existent directory should return 1 (graceful handling)
        assert_eq!(get_next_chapter_number(&nonexistent), 1);
    }
}
