use rusqlite::Connection;
use serde::{Deserialize, Serialize};

use crate::database::{generate_id, now_timestamp};

#[derive(Debug, Serialize, Deserialize)]
pub struct Character {
    pub id: String,
    pub name: String,
    pub description: String,
    pub color: String,
    pub group_id: Option<String>,
    /// Main character this one is nested under, if any (a "sub-character").
    pub parent_id: Option<String>,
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

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CharacterProfileUpdate {
    pub external_goal: Option<String>,
    pub internal_need: Option<String>,
    pub fear: Option<String>,
    pub limiting_belief: Option<String>,
    pub challenge_response: Option<String>,
    pub under_pressure: Option<String>,
}

fn ensure_db(project_path: &str) -> Result<Connection, String> {
    crate::database::open_project_db(project_path)
}

// ============ Character CRUD ============

#[tauri::command]
pub fn create_character(
    project_path: String,
    input: CreateCharacterInput,
) -> Result<Character, String> {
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
        // New characters start at top level; nest them via move_character.
        parent_id: None,
        created_at,
    })
}

#[tauri::command]
pub fn list_characters(project_path: String) -> Result<Vec<Character>, String> {
    let conn = ensure_db(&project_path)?;

    let mut stmt = conn
        .prepare("SELECT id, name, description, color, group_id, parent_id, created_at FROM characters ORDER BY name")
        .map_err(|e| e.to_string())?;

    let characters = stmt
        .query_map([], |row| {
            Ok(Character {
                id: row.get(0)?,
                name: row.get(1)?,
                description: row.get(2)?,
                color: row.get(3)?,
                group_id: row.get(4)?,
                parent_id: row.get(5)?,
                created_at: row.get(6)?,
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

/// Nest a character under another as a sub-character, or detach it back to the
/// top level (`parent_id = None`). The hierarchy is intentionally a single
/// level deep: a sub-character cannot itself have sub-characters. This
/// enforces that rule (and rejects self-parenting), which also makes cycles
/// impossible.
#[tauri::command]
pub fn move_character(
    project_path: String,
    id: String,
    parent_id: Option<String>,
) -> Result<(), String> {
    let conn = ensure_db(&project_path)?;

    if let Some(ref parent) = parent_id {
        if parent == &id {
            return Err("A character cannot be its own parent".to_string());
        }

        // The target parent must exist and must itself be top level, so we
        // never build a chain deeper than one level.
        let parent_of_parent: Option<String> = conn
            .query_row(
                "SELECT parent_id FROM characters WHERE id = ?1",
                [parent],
                |row| row.get(0),
            )
            .map_err(|e| match e {
                rusqlite::Error::QueryReturnedNoRows => {
                    "Target character no longer exists".to_string()
                }
                other => other.to_string(),
            })?;
        if parent_of_parent.is_some() {
            return Err(
                "Can't nest under a sub-character (only one level of nesting is allowed)"
                    .to_string(),
            );
        }

        // The character being moved must not already have sub-characters, or
        // nesting it would create a two-level chain.
        let child_count: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM characters WHERE parent_id = ?1",
                [&id],
                |row| row.get(0),
            )
            .map_err(|e| e.to_string())?;
        if child_count > 0 {
            return Err(
                "This character has sub-characters; detach them before nesting it".to_string(),
            );
        }
    }

    let affected = conn
        .execute(
            "UPDATE characters SET parent_id = ?1 WHERE id = ?2",
            (&parent_id, &id),
        )
        .map_err(|e| e.to_string())?;
    if affected == 0 {
        return Err("Character not found".to_string());
    }

    Ok(())
}

// ============ Character Groups ============

#[tauri::command]
pub fn create_character_group(
    project_path: String,
    name: String,
) -> Result<CharacterGroup, String> {
    let conn = ensure_db(&project_path)?;
    let id = generate_id();
    let created_at = now_timestamp();

    conn.execute(
        "INSERT INTO character_groups (id, name, created_at) VALUES (?1, ?2, ?3)",
        (&id, &name, created_at),
    )
    .map_err(|e| e.to_string())?;

    Ok(CharacterGroup {
        id,
        name,
        created_at,
    })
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
pub fn get_chapter_characters(
    project_path: String,
    chapter_filename: String,
) -> Result<Vec<String>, String> {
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
pub fn get_character_chapters(
    project_path: String,
    character_id: String,
) -> Result<Vec<String>, String> {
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

// ============ Character Profile (Psychology) ============

#[derive(Debug, Serialize, Deserialize)]
pub struct CharacterProfile {
    pub character_id: String,
    pub external_goal: String,
    pub internal_need: String,
    pub fear: String,
    pub limiting_belief: String,
    pub challenge_response: String,
    pub under_pressure: String,
    pub updated_at: i64,
}

#[tauri::command]
pub fn get_character_profile(
    project_path: String,
    character_id: String,
) -> Result<CharacterProfile, String> {
    let conn = ensure_db(&project_path)?;

    let result = conn.query_row(
        "SELECT character_id, external_goal, internal_need, fear, limiting_belief, challenge_response, under_pressure, updated_at
         FROM character_profiles WHERE character_id = ?1",
        [&character_id],
        |row| {
            Ok(CharacterProfile {
                character_id: row.get(0)?,
                external_goal: row.get(1)?,
                internal_need: row.get(2)?,
                fear: row.get(3)?,
                limiting_belief: row.get(4)?,
                challenge_response: row.get(5)?,
                under_pressure: row.get(6)?,
                updated_at: row.get(7)?,
            })
        },
    );

    match result {
        Ok(profile) => Ok(profile),
        Err(rusqlite::Error::QueryReturnedNoRows) => {
            // Return empty profile if none exists
            Ok(CharacterProfile {
                character_id,
                external_goal: String::new(),
                internal_need: String::new(),
                fear: String::new(),
                limiting_belief: String::new(),
                challenge_response: String::new(),
                under_pressure: String::new(),
                updated_at: now_timestamp(),
            })
        }
        Err(e) => Err(e.to_string()),
    }
}

#[tauri::command]
pub fn update_character_profile(
    project_path: String,
    character_id: String,
    profile: CharacterProfileUpdate,
) -> Result<(), String> {
    let conn = ensure_db(&project_path)?;
    let updated_at = now_timestamp();

    // Upsert the profile
    conn.execute(
        "INSERT INTO character_profiles (character_id, external_goal, internal_need, fear, limiting_belief, challenge_response, under_pressure, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
         ON CONFLICT(character_id) DO UPDATE SET
            external_goal = COALESCE(?2, external_goal),
            internal_need = COALESCE(?3, internal_need),
            fear = COALESCE(?4, fear),
            limiting_belief = COALESCE(?5, limiting_belief),
            challenge_response = COALESCE(?6, challenge_response),
            under_pressure = COALESCE(?7, under_pressure),
            updated_at = ?8",
        (
            &character_id,
            &profile.external_goal.unwrap_or_default(),
            &profile.internal_need.unwrap_or_default(),
            &profile.fear.unwrap_or_default(),
            &profile.limiting_belief.unwrap_or_default(),
            &profile.challenge_response.unwrap_or_default(),
            &profile.under_pressure.unwrap_or_default(),
            updated_at,
        ),
    )
    .map_err(|e| e.to_string())?;

    Ok(())
}

// ============ Character Voice Samples ============

#[derive(Debug, Serialize, Deserialize)]
pub struct CharacterVoiceSample {
    pub id: String,
    pub character_id: String,
    pub emotion: String,
    pub sample_text: String,
    pub created_at: i64,
    pub updated_at: i64,
}

#[tauri::command]
pub fn list_voice_samples(
    project_path: String,
    character_id: String,
) -> Result<Vec<CharacterVoiceSample>, String> {
    let conn = ensure_db(&project_path)?;

    let mut stmt = conn
        .prepare("SELECT id, character_id, emotion, sample_text, created_at, updated_at FROM character_voice_samples WHERE character_id = ?1 ORDER BY emotion")
        .map_err(|e| e.to_string())?;

    let samples = stmt
        .query_map([&character_id], |row| {
            Ok(CharacterVoiceSample {
                id: row.get(0)?,
                character_id: row.get(1)?,
                emotion: row.get(2)?,
                sample_text: row.get(3)?,
                created_at: row.get(4)?,
                updated_at: row.get(5)?,
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();

    Ok(samples)
}

#[tauri::command]
pub fn update_voice_sample(
    project_path: String,
    character_id: String,
    emotion: String,
    sample_text: String,
) -> Result<CharacterVoiceSample, String> {
    let conn = ensure_db(&project_path)?;
    let now = now_timestamp();

    // Check if sample exists for this emotion
    let existing_id: Option<String> = conn
        .query_row(
            "SELECT id FROM character_voice_samples WHERE character_id = ?1 AND emotion = ?2",
            (&character_id, &emotion),
            |row| row.get(0),
        )
        .ok();

    let id = if let Some(existing) = existing_id {
        // Update existing
        conn.execute(
            "UPDATE character_voice_samples SET sample_text = ?1, updated_at = ?2 WHERE id = ?3",
            (&sample_text, now, &existing),
        )
        .map_err(|e| e.to_string())?;
        existing
    } else {
        // Insert new
        let new_id = generate_id();
        conn.execute(
            "INSERT INTO character_voice_samples (id, character_id, emotion, sample_text, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            (&new_id, &character_id, &emotion, &sample_text, now, now),
        )
        .map_err(|e| e.to_string())?;
        new_id
    };

    Ok(CharacterVoiceSample {
        id,
        character_id,
        emotion,
        sample_text,
        created_at: now,
        updated_at: now,
    })
}

// ============ Character Verbal Patterns ============

#[derive(Debug, Serialize, Deserialize)]
pub struct CharacterVerbalPattern {
    pub id: String,
    pub character_id: String,
    pub pattern: String,
    pub created_at: i64,
}

#[tauri::command]
pub fn list_verbal_patterns(
    project_path: String,
    character_id: String,
) -> Result<Vec<CharacterVerbalPattern>, String> {
    let conn = ensure_db(&project_path)?;

    let mut stmt = conn
        .prepare("SELECT id, character_id, pattern, created_at FROM character_verbal_patterns WHERE character_id = ?1 ORDER BY created_at")
        .map_err(|e| e.to_string())?;

    let patterns = stmt
        .query_map([&character_id], |row| {
            Ok(CharacterVerbalPattern {
                id: row.get(0)?,
                character_id: row.get(1)?,
                pattern: row.get(2)?,
                created_at: row.get(3)?,
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();

    Ok(patterns)
}

#[tauri::command]
pub fn create_verbal_pattern(
    project_path: String,
    character_id: String,
    pattern: String,
) -> Result<CharacterVerbalPattern, String> {
    let conn = ensure_db(&project_path)?;
    let id = generate_id();
    let created_at = now_timestamp();

    conn.execute(
        "INSERT INTO character_verbal_patterns (id, character_id, pattern, created_at) VALUES (?1, ?2, ?3, ?4)",
        (&id, &character_id, &pattern, created_at),
    )
    .map_err(|e| e.to_string())?;

    Ok(CharacterVerbalPattern {
        id,
        character_id,
        pattern,
        created_at,
    })
}

#[tauri::command]
pub fn delete_verbal_pattern(project_path: String, id: String) -> Result<(), String> {
    let conn = ensure_db(&project_path)?;
    conn.execute("DELETE FROM character_verbal_patterns WHERE id = ?1", [&id])
        .map_err(|e| e.to_string())?;
    Ok(())
}

// ============ Character Scenarios ============

#[derive(Debug, Serialize, Deserialize)]
pub struct CharacterScenario {
    pub id: String,
    pub character_id: String,
    pub scenario_type: String,
    pub scenario_key: Option<String>,
    pub scenario_title: String,
    pub response: String,
    pub created_at: i64,
    pub updated_at: i64,
}

// Default scenarios with their keys, titles, and descriptions
const DEFAULT_SCENARIOS: &[(&str, &str, &str)] = &[
    (
        "criticism",
        "Public Criticism",
        "Someone criticizes their work in front of others",
    ),
    (
        "betrayal",
        "Betrayal",
        "They discover someone they trusted has lied to them",
    ),
    (
        "success",
        "Unexpected Success",
        "They achieve something they didn't expect",
    ),
    (
        "dilemma",
        "Moral Dilemma",
        "They must choose between two values they hold dear",
    ),
    (
        "vulnerability",
        "Vulnerability",
        "Someone sees them at their weakest moment",
    ),
    (
        "power_shift",
        "Power Shift",
        "They suddenly gain or lose significant power/status",
    ),
];

#[tauri::command]
pub fn seed_default_scenarios(project_path: String, character_id: String) -> Result<(), String> {
    let mut conn = ensure_db(&project_path)?;
    let now = now_timestamp();

    // All-or-nothing: a partial seed would leave a character with a
    // confusing subset of default scenarios
    let tx = conn
        .transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)
        .map_err(|e| e.to_string())?;
    for (key, title, _description) in DEFAULT_SCENARIOS {
        let id = generate_id();
        tx.execute(
            "INSERT OR IGNORE INTO character_scenarios (id, character_id, scenario_type, scenario_key, scenario_title, response, created_at, updated_at)
             VALUES (?1, ?2, 'default', ?3, ?4, '', ?5, ?6)",
            (&id, &character_id, key, title, now, now),
        )
        .map_err(|e| e.to_string())?;
    }
    tx.commit().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn list_scenarios(
    project_path: String,
    character_id: String,
) -> Result<Vec<CharacterScenario>, String> {
    let conn = ensure_db(&project_path)?;

    let mut stmt = conn
        .prepare("SELECT id, character_id, scenario_type, scenario_key, scenario_title, response, created_at, updated_at
                  FROM character_scenarios WHERE character_id = ?1 ORDER BY scenario_type DESC, created_at")
        .map_err(|e| e.to_string())?;

    let scenarios = stmt
        .query_map([&character_id], |row| {
            Ok(CharacterScenario {
                id: row.get(0)?,
                character_id: row.get(1)?,
                scenario_type: row.get(2)?,
                scenario_key: row.get(3)?,
                scenario_title: row.get(4)?,
                response: row.get(5)?,
                created_at: row.get(6)?,
                updated_at: row.get(7)?,
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();

    Ok(scenarios)
}

#[tauri::command]
pub fn update_scenario(project_path: String, id: String, response: String) -> Result<(), String> {
    let conn = ensure_db(&project_path)?;
    let updated_at = now_timestamp();

    conn.execute(
        "UPDATE character_scenarios SET response = ?1, updated_at = ?2 WHERE id = ?3",
        (&response, updated_at, &id),
    )
    .map_err(|e| e.to_string())?;

    Ok(())
}

#[tauri::command]
pub fn create_custom_scenario(
    project_path: String,
    character_id: String,
    scenario_title: String,
) -> Result<CharacterScenario, String> {
    let conn = ensure_db(&project_path)?;
    let id = generate_id();
    let now = now_timestamp();

    conn.execute(
        "INSERT INTO character_scenarios (id, character_id, scenario_type, scenario_key, scenario_title, response, created_at, updated_at)
         VALUES (?1, ?2, 'custom', NULL, ?3, '', ?4, ?5)",
        (&id, &character_id, &scenario_title, now, now),
    )
    .map_err(|e| e.to_string())?;

    Ok(CharacterScenario {
        id,
        character_id,
        scenario_type: "custom".to_string(),
        scenario_key: None,
        scenario_title,
        response: String::new(),
        created_at: now,
        updated_at: now,
    })
}

#[tauri::command]
pub fn delete_scenario(project_path: String, id: String) -> Result<(), String> {
    let conn = ensure_db(&project_path)?;
    // Only allow deleting custom scenarios
    conn.execute(
        "DELETE FROM character_scenarios WHERE id = ?1 AND scenario_type = 'custom'",
        [&id],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

/// Get scenario descriptions for UI display
#[tauri::command]
pub fn get_default_scenario_descriptions() -> Result<Vec<(String, String, String)>, String> {
    Ok(DEFAULT_SCENARIOS
        .iter()
        .map(|(key, title, desc)| (key.to_string(), title.to_string(), desc.to_string()))
        .collect())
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

    // ============ Character CRUD Tests ============

    #[test]
    fn test_create_character() {
        let (_temp, path) = setup_test_project();

        let input = CreateCharacterInput {
            name: "Elizabeth Bennet".to_string(),
            description: Some("Protagonist of Pride and Prejudice".to_string()),
            color: Some("#ff5500".to_string()),
            group_id: None,
        };

        let character = create_character(path, input).unwrap();

        assert_eq!(character.name, "Elizabeth Bennet");
        assert_eq!(character.description, "Protagonist of Pride and Prejudice");
        assert_eq!(character.color, "#ff5500");
        assert!(!character.id.is_empty());
    }

    #[test]
    fn test_create_character_with_defaults() {
        let (_temp, path) = setup_test_project();

        let input = CreateCharacterInput {
            name: "Jane".to_string(),
            description: None,
            color: None,
            group_id: None,
        };

        let character = create_character(path, input).unwrap();

        assert_eq!(character.name, "Jane");
        assert_eq!(character.description, "");
        assert_eq!(character.color, "#6366f1"); // default color
    }

    #[test]
    fn test_list_characters() {
        let (_temp, path) = setup_test_project();

        // Create multiple characters
        for name in ["Alice", "Bob", "Charlie"] {
            create_character(
                path.clone(),
                CreateCharacterInput {
                    name: name.to_string(),
                    description: None,
                    color: None,
                    group_id: None,
                },
            )
            .unwrap();
        }

        let characters = list_characters(path).unwrap();
        assert_eq!(characters.len(), 3);

        // Should be sorted by name
        assert_eq!(characters[0].name, "Alice");
        assert_eq!(characters[1].name, "Bob");
        assert_eq!(characters[2].name, "Charlie");
    }

    #[test]
    fn test_update_character() {
        let (_temp, path) = setup_test_project();

        let character = create_character(
            path.clone(),
            CreateCharacterInput {
                name: "Original".to_string(),
                description: Some("Old description".to_string()),
                color: None,
                group_id: None,
            },
        )
        .unwrap();

        update_character(
            path.clone(),
            character.id.clone(),
            Some("Updated Name".to_string()),
            Some("New description".to_string()),
            Some("#00ff00".to_string()),
            None,
        )
        .unwrap();

        let characters = list_characters(path).unwrap();
        let updated = characters.iter().find(|c| c.id == character.id).unwrap();

        assert_eq!(updated.name, "Updated Name");
        assert_eq!(updated.description, "New description");
        assert_eq!(updated.color, "#00ff00");
    }

    #[test]
    fn test_delete_character() {
        let (_temp, path) = setup_test_project();

        let character = create_character(
            path.clone(),
            CreateCharacterInput {
                name: "To Delete".to_string(),
                description: None,
                color: None,
                group_id: None,
            },
        )
        .unwrap();

        assert_eq!(list_characters(path.clone()).unwrap().len(), 1);

        delete_character(path.clone(), character.id).unwrap();

        assert_eq!(list_characters(path).unwrap().len(), 0);
    }

    // ============ Sub-character (parent_id) Tests ============

    fn new_char(path: &str, name: &str) -> Character {
        create_character(
            path.to_string(),
            CreateCharacterInput {
                name: name.to_string(),
                description: None,
                color: None,
                group_id: None,
            },
        )
        .unwrap()
    }

    #[test]
    fn test_new_character_has_no_parent() {
        let (_temp, path) = setup_test_project();
        let character = new_char(&path, "Elizabeth");
        assert_eq!(character.parent_id, None);
    }

    #[test]
    fn test_move_character_nests_and_detaches() {
        let (_temp, path) = setup_test_project();
        let main = new_char(&path, "Elizabeth");
        let sub = new_char(&path, "Charlotte");

        move_character(path.clone(), sub.id.clone(), Some(main.id.clone())).unwrap();
        let nested = list_characters(path.clone())
            .unwrap()
            .into_iter()
            .find(|c| c.id == sub.id)
            .unwrap();
        assert_eq!(nested.parent_id, Some(main.id.clone()));

        // Passing None detaches back to the top level
        move_character(path.clone(), sub.id.clone(), None).unwrap();
        let detached = list_characters(path)
            .unwrap()
            .into_iter()
            .find(|c| c.id == sub.id)
            .unwrap();
        assert_eq!(detached.parent_id, None);
    }

    #[test]
    fn test_move_character_rejects_self_parenting() {
        let (_temp, path) = setup_test_project();
        let character = new_char(&path, "Elizabeth");
        let err = move_character(path, character.id.clone(), Some(character.id)).unwrap_err();
        assert!(err.contains("own parent"));
    }

    #[test]
    fn test_move_character_enforces_single_level() {
        let (_temp, path) = setup_test_project();
        let main = new_char(&path, "Elizabeth");
        let sub = new_char(&path, "Charlotte");
        let grandchild = new_char(&path, "Maria");

        move_character(path.clone(), sub.id.clone(), Some(main.id.clone())).unwrap();

        // Nesting under an already-nested character is rejected
        let err = move_character(path.clone(), grandchild.id, Some(sub.id)).unwrap_err();
        assert!(err.contains("only one level"));

        // A character that already has children can't itself be nested under
        // another top-level character
        let other = new_char(&path, "Darcy");
        let err = move_character(path, main.id, Some(other.id)).unwrap_err();
        assert!(err.contains("sub-characters"));
    }

    #[test]
    fn test_move_character_rejects_missing_target() {
        let (_temp, path) = setup_test_project();
        let character = new_char(&path, "Elizabeth");
        let err =
            move_character(path, character.id, Some("does-not-exist".to_string())).unwrap_err();
        assert!(err.contains("no longer exists"));
    }

    // ============ Character Group Tests ============

    #[test]
    fn test_create_and_list_character_groups() {
        let (_temp, path) = setup_test_project();

        let group1 = create_character_group(path.clone(), "Protagonists".to_string()).unwrap();
        let group2 = create_character_group(path.clone(), "Antagonists".to_string()).unwrap();

        let groups = list_character_groups(path).unwrap();

        assert_eq!(groups.len(), 2);
        // Sorted by name
        assert_eq!(groups[0].name, "Antagonists");
        assert_eq!(groups[1].name, "Protagonists");
        assert!(!group1.id.is_empty());
        assert!(!group2.id.is_empty());
    }

    #[test]
    fn test_delete_character_group() {
        let (_temp, path) = setup_test_project();

        let group = create_character_group(path.clone(), "Test Group".to_string()).unwrap();
        assert_eq!(list_character_groups(path.clone()).unwrap().len(), 1);

        delete_character_group(path.clone(), group.id).unwrap();
        assert_eq!(list_character_groups(path).unwrap().len(), 0);
    }

    #[test]
    fn test_character_with_group() {
        let (_temp, path) = setup_test_project();

        let group = create_character_group(path.clone(), "Heroes".to_string()).unwrap();

        let character = create_character(
            path.clone(),
            CreateCharacterInput {
                name: "Hero".to_string(),
                description: None,
                color: None,
                group_id: Some(group.id.clone()),
            },
        )
        .unwrap();

        assert_eq!(character.group_id, Some(group.id));
    }

    // ============ Chapter-Character Association Tests ============

    #[test]
    fn test_add_and_get_chapter_characters() {
        let (_temp, path) = setup_test_project();

        let char1 = create_character(
            path.clone(),
            CreateCharacterInput {
                name: "Char1".to_string(),
                description: None,
                color: None,
                group_id: None,
            },
        )
        .unwrap();

        let char2 = create_character(
            path.clone(),
            CreateCharacterInput {
                name: "Char2".to_string(),
                description: None,
                color: None,
                group_id: None,
            },
        )
        .unwrap();

        add_character_to_chapter(path.clone(), "001-chapter.md".to_string(), char1.id.clone())
            .unwrap();
        add_character_to_chapter(path.clone(), "001-chapter.md".to_string(), char2.id.clone())
            .unwrap();

        let chapter_chars = get_chapter_characters(path, "001-chapter.md".to_string()).unwrap();

        assert_eq!(chapter_chars.len(), 2);
        assert!(chapter_chars.contains(&char1.id));
        assert!(chapter_chars.contains(&char2.id));
    }

    #[test]
    fn test_remove_character_from_chapter() {
        let (_temp, path) = setup_test_project();

        let character = create_character(
            path.clone(),
            CreateCharacterInput {
                name: "Test".to_string(),
                description: None,
                color: None,
                group_id: None,
            },
        )
        .unwrap();

        add_character_to_chapter(
            path.clone(),
            "001-chapter.md".to_string(),
            character.id.clone(),
        )
        .unwrap();
        assert_eq!(
            get_chapter_characters(path.clone(), "001-chapter.md".to_string())
                .unwrap()
                .len(),
            1
        );

        remove_character_from_chapter(path.clone(), "001-chapter.md".to_string(), character.id)
            .unwrap();
        assert_eq!(
            get_chapter_characters(path, "001-chapter.md".to_string())
                .unwrap()
                .len(),
            0
        );
    }

    #[test]
    fn test_get_character_chapters() {
        let (_temp, path) = setup_test_project();

        let character = create_character(
            path.clone(),
            CreateCharacterInput {
                name: "Multi-chapter".to_string(),
                description: None,
                color: None,
                group_id: None,
            },
        )
        .unwrap();

        add_character_to_chapter(
            path.clone(),
            "001-chapter.md".to_string(),
            character.id.clone(),
        )
        .unwrap();
        add_character_to_chapter(
            path.clone(),
            "002-chapter.md".to_string(),
            character.id.clone(),
        )
        .unwrap();

        let chapters = get_character_chapters(path, character.id).unwrap();

        assert_eq!(chapters.len(), 2);
        assert!(chapters.contains(&"001-chapter.md".to_string()));
        assert!(chapters.contains(&"002-chapter.md".to_string()));
    }

    // ============ Character Profile Tests ============

    #[test]
    fn test_get_empty_character_profile() {
        let (_temp, path) = setup_test_project();

        let character = create_character(
            path.clone(),
            CreateCharacterInput {
                name: "Test".to_string(),
                description: None,
                color: None,
                group_id: None,
            },
        )
        .unwrap();

        let profile = get_character_profile(path, character.id.clone()).unwrap();

        assert_eq!(profile.character_id, character.id);
        assert_eq!(profile.external_goal, "");
        assert_eq!(profile.internal_need, "");
        assert_eq!(profile.fear, "");
    }

    #[test]
    fn test_update_character_profile() {
        let (_temp, path) = setup_test_project();

        let character = create_character(
            path.clone(),
            CreateCharacterInput {
                name: "Test".to_string(),
                description: None,
                color: None,
                group_id: None,
            },
        )
        .unwrap();

        let profile_update = CharacterProfileUpdate {
            external_goal: Some("Find the treasure".to_string()),
            internal_need: Some("Acceptance".to_string()),
            fear: Some("Being alone".to_string()),
            limiting_belief: Some("I'm not worthy".to_string()),
            challenge_response: None,
            under_pressure: None,
        };

        update_character_profile(path.clone(), character.id.clone(), profile_update).unwrap();

        let profile = get_character_profile(path, character.id).unwrap();

        assert_eq!(profile.external_goal, "Find the treasure");
        assert_eq!(profile.internal_need, "Acceptance");
        assert_eq!(profile.fear, "Being alone");
        assert_eq!(profile.limiting_belief, "I'm not worthy");
    }

    // ============ Voice Sample Tests ============

    #[test]
    fn test_update_and_list_voice_samples() {
        let (_temp, path) = setup_test_project();

        let character = create_character(
            path.clone(),
            CreateCharacterInput {
                name: "Test".to_string(),
                description: None,
                color: None,
                group_id: None,
            },
        )
        .unwrap();

        // Create voice samples
        update_voice_sample(
            path.clone(),
            character.id.clone(),
            "happy".to_string(),
            "Oh, what a wonderful day!".to_string(),
        )
        .unwrap();

        update_voice_sample(
            path.clone(),
            character.id.clone(),
            "angry".to_string(),
            "This is unacceptable!".to_string(),
        )
        .unwrap();

        let samples = list_voice_samples(path, character.id).unwrap();

        assert_eq!(samples.len(), 2);
    }

    // ============ Verbal Pattern Tests ============

    #[test]
    fn test_create_and_delete_verbal_patterns() {
        let (_temp, path) = setup_test_project();

        let character = create_character(
            path.clone(),
            CreateCharacterInput {
                name: "Test".to_string(),
                description: None,
                color: None,
                group_id: None,
            },
        )
        .unwrap();

        let pattern = create_verbal_pattern(
            path.clone(),
            character.id.clone(),
            "Says 'indeed' frequently".to_string(),
        )
        .unwrap();

        let patterns = list_verbal_patterns(path.clone(), character.id.clone()).unwrap();
        assert_eq!(patterns.len(), 1);
        assert_eq!(patterns[0].pattern, "Says 'indeed' frequently");

        delete_verbal_pattern(path.clone(), pattern.id).unwrap();

        let patterns = list_verbal_patterns(path, character.id).unwrap();
        assert_eq!(patterns.len(), 0);
    }

    // ============ Scenario Tests ============

    #[test]
    fn test_seed_default_scenarios() {
        let (_temp, path) = setup_test_project();

        let character = create_character(
            path.clone(),
            CreateCharacterInput {
                name: "Test".to_string(),
                description: None,
                color: None,
                group_id: None,
            },
        )
        .unwrap();

        seed_default_scenarios(path.clone(), character.id.clone()).unwrap();

        let scenarios = list_scenarios(path, character.id).unwrap();

        // Should have 6 default scenarios
        assert_eq!(scenarios.len(), 6);
        assert!(scenarios.iter().all(|s| s.scenario_type == "default"));
    }

    #[test]
    fn test_create_custom_scenario() {
        let (_temp, path) = setup_test_project();

        let character = create_character(
            path.clone(),
            CreateCharacterInput {
                name: "Test".to_string(),
                description: None,
                color: None,
                group_id: None,
            },
        )
        .unwrap();

        let scenario = create_custom_scenario(
            path.clone(),
            character.id.clone(),
            "First day at new job".to_string(),
        )
        .unwrap();

        assert_eq!(scenario.scenario_type, "custom");
        assert_eq!(scenario.scenario_title, "First day at new job");

        let scenarios = list_scenarios(path, character.id).unwrap();
        assert_eq!(scenarios.len(), 1);
    }

    #[test]
    fn test_update_and_delete_scenario() {
        let (_temp, path) = setup_test_project();

        let character = create_character(
            path.clone(),
            CreateCharacterInput {
                name: "Test".to_string(),
                description: None,
                color: None,
                group_id: None,
            },
        )
        .unwrap();

        let scenario = create_custom_scenario(
            path.clone(),
            character.id.clone(),
            "Test Scenario".to_string(),
        )
        .unwrap();

        // Update response
        update_scenario(
            path.clone(),
            scenario.id.clone(),
            "They would react calmly.".to_string(),
        )
        .unwrap();

        let scenarios = list_scenarios(path.clone(), character.id.clone()).unwrap();
        assert_eq!(scenarios[0].response, "They would react calmly.");

        // Delete custom scenario
        delete_scenario(path.clone(), scenario.id).unwrap();

        let scenarios = list_scenarios(path, character.id).unwrap();
        assert_eq!(scenarios.len(), 0);
    }

    #[test]
    fn test_get_default_scenario_descriptions() {
        let descriptions = get_default_scenario_descriptions().unwrap();

        assert_eq!(descriptions.len(), 6);
        assert!(descriptions.iter().any(|(key, _, _)| key == "criticism"));
        assert!(descriptions.iter().any(|(key, _, _)| key == "betrayal"));
    }
}
