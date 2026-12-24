mod auth;
mod character;
mod cloud_files;
mod comments;
mod database;
mod images;
mod notes;
mod plot_grid;
mod plot_thread;
mod project;
mod search;
mod stats;
mod sync;
mod wikilinks;

use serde::Serialize;

#[derive(Serialize)]
struct AppInfo {
    version: String,
    build_date: String,
    git_sha: String,
}

#[tauri::command]
fn get_app_info() -> AppInfo {
    AppInfo {
        version: env!("CARGO_PKG_VERSION").to_string(),
        build_date: env!("BUILD_DATE").to_string(),
        git_sha: env!("GIT_SHA").to_string(),
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            // App info
            get_app_info,
            // Project commands
            project::create_project,
            project::create_cloud_project,
            project::cloud_project_exists,
            project::open_project,
            cloud_files::ensure_project_local,
            project::update_project_config,
            project::delete_project,
            project::remove_from_recent_projects,
            project::get_recent_projects,
            project::add_recent_project,
            project::save_chapter,
            project::read_chapter,
            project::delete_chapter,
            project::rename_chapter,
            project::list_chapters,
            project::compile_manuscript,
            project::auto_snapshot,
            project::backup_project,
            search::search_project,
            // Scene commands
            project::create_scene,
            project::load_scene,
            project::save_scene,
            project::rename_scene,
            project::delete_scene,
            project::reorder_chapters,
            project::reorder_scenes,
            project::move_scene,
            // Version commands
            project::create_version,
            project::list_versions,
            project::get_version_content,
            project::restore_version,
            project::delete_version,
            project::update_version_label,
            // Character commands
            character::create_character,
            character::list_characters,
            character::update_character,
            character::delete_character,
            character::move_character,
            character::create_character_group,
            character::list_character_groups,
            character::delete_character_group,
            character::add_character_to_chapter,
            character::remove_character_from_chapter,
            character::get_chapter_characters,
            character::get_character_chapters,
            // Character profile commands
            character::get_character_profile,
            character::update_character_profile,
            // Character voice sample commands
            character::list_voice_samples,
            character::update_voice_sample,
            // Character verbal pattern commands
            character::list_verbal_patterns,
            character::create_verbal_pattern,
            character::delete_verbal_pattern,
            // Character scenario commands
            character::seed_default_scenarios,
            character::list_scenarios,
            character::update_scenario,
            character::create_custom_scenario,
            character::delete_scenario,
            character::get_default_scenario_descriptions,
            // Plot thread commands
            plot_thread::create_plot_thread,
            plot_thread::list_plot_threads,
            plot_thread::update_plot_thread,
            plot_thread::delete_plot_thread,
            plot_thread::add_plot_thread_to_chapter,
            plot_thread::remove_plot_thread_from_chapter,
            plot_thread::get_chapter_plot_threads,
            plot_thread::get_plot_thread_chapters,
            // Plot grid commands
            plot_grid::create_plot_grid_column,
            plot_grid::list_plot_grid_columns,
            plot_grid::update_plot_grid_column,
            plot_grid::delete_plot_grid_column,
            plot_grid::reorder_plot_grid_columns,
            plot_grid::create_manual_row,
            plot_grid::create_chapter_row,
            plot_grid::create_scene_row,
            plot_grid::list_plot_grid_rows,
            plot_grid::update_plot_grid_row,
            plot_grid::delete_plot_grid_row,
            plot_grid::reorder_plot_grid_rows,
            plot_grid::update_plot_grid_cell,
            plot_grid::get_plot_grid_cell,
            plot_grid::load_plot_grid,
            // Stats commands
            stats::get_today_stats,
            stats::add_words_today,
            stats::set_words_today,
            stats::set_daily_goal,
            stats::get_stats_range,
            stats::get_global_stats_range,
            // Notes commands
            notes::create_note,
            notes::list_notes,
            notes::get_note,
            notes::update_note,
            notes::delete_note,
            notes::list_notes_by_category,
            notes::list_note_categories,
            // Note folder commands
            notes::create_note_folder,
            notes::list_note_folders,
            notes::rename_note_folder,
            notes::delete_note_folder,
            notes::move_note_to_folder,
            // Scene comment commands
            comments::list_scene_comments,
            comments::count_open_scene_comments,
            comments::create_scene_comment,
            comments::update_scene_comment,
            comments::update_comment_anchors,
            comments::delete_scene_comment,
            // Image commands
            images::save_image,
            images::delete_image,
            images::list_images,
            // Auth commands
            auth::login,
            auth::logout,
            auth::refresh_token,
            auth::get_stored_auth,
            auth::get_access_token,
            // Sync commands
            sync::pull_stories,
            sync::push_chapter,
            sync::get_sync_status,
            sync::mark_chapter_modified,
            // Notes sync commands
            sync::pull_notes,
            sync::push_note,
            sync::get_notes_sync_status,
            // Shared stories commands
            sync::get_shared_stories,
            sync::get_story,
            // Wikilinks commands
            wikilinks::get_link_targets,
            wikilinks::resolve_wikilink,
            wikilinks::sync_note_links,
            wikilinks::get_character_backlinks,
            wikilinks::get_chapter_backlinks,
            wikilinks::get_scene_backlinks,
            wikilinks::get_note_backlinks,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
