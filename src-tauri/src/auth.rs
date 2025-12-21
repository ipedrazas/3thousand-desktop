use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;

const API_BASE_URL: &str = "https://3thousand.org";

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct User {
    pub id: String,
    pub username: String,
    pub email: String,
    pub display_name: Option<String>,
    pub bio: Option<String>,
    pub profile_image_url: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct AuthResponse {
    pub access_token: String,
    pub refresh_token: String,
    pub expires_in: i64,
    pub user: User,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct StoredAuth {
    pub access_token: String,
    pub refresh_token: String,
    pub expires_at: i64,
    pub user: User,
}

#[derive(Debug, Serialize, Deserialize)]
struct SignInRequest {
    email: String,
    password: String,
}

#[derive(Debug, Serialize, Deserialize)]
struct RefreshRequest {
    refresh_token: String,
}

fn get_auth_file_path() -> Result<PathBuf, String> {
    let data_dir = dirs::data_dir()
        .ok_or_else(|| "Could not find app data directory".to_string())?;

    let app_dir = data_dir.join("uk.alacasa.gitea.3thousand-desktop");

    // Create directory if it doesn't exist
    if !app_dir.exists() {
        fs::create_dir_all(&app_dir)
            .map_err(|e| format!("Failed to create app data directory: {}", e))?;
    }

    Ok(app_dir.join("auth.json"))
}

fn save_auth(auth: &StoredAuth) -> Result<(), String> {
    let path = get_auth_file_path()?;
    let json = serde_json::to_string_pretty(auth)
        .map_err(|e| format!("Failed to serialize auth: {}", e))?;
    fs::write(&path, json)
        .map_err(|e| format!("Failed to write auth file: {}", e))?;
    Ok(())
}

fn load_auth() -> Result<Option<StoredAuth>, String> {
    let path = get_auth_file_path()?;
    if !path.exists() {
        return Ok(None);
    }

    let json = fs::read_to_string(&path)
        .map_err(|e| format!("Failed to read auth file: {}", e))?;
    let auth: StoredAuth = serde_json::from_str(&json)
        .map_err(|e| format!("Failed to parse auth file: {}", e))?;
    Ok(Some(auth))
}

fn clear_auth() -> Result<(), String> {
    let path = get_auth_file_path()?;
    if path.exists() {
        fs::remove_file(&path)
            .map_err(|e| format!("Failed to remove auth file: {}", e))?;
    }
    Ok(())
}

#[tauri::command]
pub async fn login(email: String, password: String) -> Result<StoredAuth, String> {
    let client = reqwest::Client::new();

    let response = client
        .post(format!("{}/api/auth/signin", API_BASE_URL))
        .json(&SignInRequest { email, password })
        .send()
        .await
        .map_err(|e| format!("Network error: {}", e))?;

    if !response.status().is_success() {
        let status = response.status();
        let error_text = response.text().await.unwrap_or_default();
        return Err(format!("Login failed ({}): {}", status, error_text));
    }

    let auth_response: AuthResponse = response
        .json()
        .await
        .map_err(|e| format!("Failed to parse response: {}", e))?;

    // Calculate expiration time
    let expires_at = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap()
        .as_secs() as i64
        + auth_response.expires_in;

    let stored_auth = StoredAuth {
        access_token: auth_response.access_token,
        refresh_token: auth_response.refresh_token,
        expires_at,
        user: auth_response.user,
    };

    save_auth(&stored_auth)?;

    Ok(stored_auth)
}

#[tauri::command]
pub async fn refresh_token() -> Result<StoredAuth, String> {
    let current_auth = load_auth()?
        .ok_or_else(|| "No stored authentication found".to_string())?;

    let client = reqwest::Client::new();

    let response = client
        .post(format!("{}/api/auth/refresh", API_BASE_URL))
        .json(&RefreshRequest {
            refresh_token: current_auth.refresh_token.clone(),
        })
        .send()
        .await
        .map_err(|e| format!("Network error: {}", e))?;

    if !response.status().is_success() {
        // If refresh fails, clear auth and require re-login
        clear_auth()?;
        return Err("Session expired. Please log in again.".to_string());
    }

    let auth_response: AuthResponse = response
        .json()
        .await
        .map_err(|e| format!("Failed to parse response: {}", e))?;

    let expires_at = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap()
        .as_secs() as i64
        + auth_response.expires_in;

    let stored_auth = StoredAuth {
        access_token: auth_response.access_token,
        refresh_token: auth_response.refresh_token,
        expires_at,
        user: auth_response.user,
    };

    save_auth(&stored_auth)?;

    Ok(stored_auth)
}

#[tauri::command]
pub fn logout() -> Result<(), String> {
    clear_auth()
}

#[tauri::command]
pub fn get_stored_auth() -> Result<Option<StoredAuth>, String> {
    let auth = load_auth()?;

    if let Some(ref stored) = auth {
        // Check if token is expired
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_secs() as i64;

        if now >= stored.expires_at {
            // Token expired, return None to trigger refresh
            return Ok(None);
        }
    }

    Ok(auth)
}

#[tauri::command]
pub fn get_access_token() -> Result<Option<String>, String> {
    let auth = load_auth()?;
    Ok(auth.map(|a| a.access_token))
}
