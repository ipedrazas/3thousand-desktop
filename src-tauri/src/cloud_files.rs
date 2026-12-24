//! Cloud-evicted ("dataless") file handling.
//!
//! When a project lives in a folder managed by a sync service (iCloud Drive
//! with "Optimise Mac Storage", which covers ~/Documents when Desktop &
//! Documents sync is on, or any other File Provider), macOS may evict file
//! contents and keep only a placeholder. Reading a placeholder downloads it
//! on demand; with no connection the read fails with EDEADLK ("Resource
//! deadlock avoided"), which is how an offline machine ends up unable to
//! open a project that is nominally on its own disk.
//!
//! The app cannot stop the OS from evicting, so on project open it pulls
//! every placeholder back down while a connection exists, and otherwise
//! reports exactly what is missing instead of failing on a raw errno.

use serde::Serialize;
use std::fs;
use std::io::Read;
use std::path::Path;

/// What was found (and fixed) while making a project's files local
#[derive(Debug, Default, Serialize, PartialEq)]
pub struct LocalAvailability {
    /// Files and folders that were placeholders when the check started
    pub evicted: u32,
    /// Placeholders that were downloaded successfully
    pub downloaded: u32,
    /// Project-relative paths that could not be downloaded
    pub unavailable: Vec<String>,
    /// True when something the project cannot open without is unavailable
    /// (anything other than version-history snapshots)
    pub blocking: bool,
}

#[cfg(target_os = "macos")]
fn is_dataless(meta: &fs::Metadata) -> bool {
    use std::os::macos::fs::MetadataExt;
    // SF_DATALESS from <sys/stat.h>; reading st_flags never triggers a download
    const SF_DATALESS: u32 = 0x4000_0000;
    meta.st_flags() & SF_DATALESS != 0
}

#[cfg(not(target_os = "macos"))]
fn is_dataless(_meta: &fs::Metadata) -> bool {
    false
}

/// Reading any byte of a placeholder makes the OS fetch the whole file
fn download_file(path: &Path) -> std::io::Result<()> {
    let mut byte = [0u8; 1];
    fs::File::open(path)?.read(&mut byte).map(|_| ())
}

/// Version snapshots are history, not something opening the project needs
fn is_version_history(relative: &Path) -> bool {
    relative.components().any(|c| c.as_os_str() == ".versions")
}

/// Walk a project folder, downloading every evicted file and recording the
/// ones that cannot be fetched. `evicted` and `download` are injected so the
/// walk can be tested without real cloud placeholders.
fn make_local_with(
    root: &Path,
    evicted: &dyn Fn(&fs::Metadata) -> bool,
    download: &dyn Fn(&Path) -> std::io::Result<()>,
) -> LocalAvailability {
    let mut report = LocalAvailability::default();
    let mut pending = vec![root.to_path_buf()];

    while let Some(dir) = pending.pop() {
        let relative_dir = dir.strip_prefix(root).unwrap_or(&dir).to_path_buf();
        let dir_was_evicted = fs::symlink_metadata(&dir).is_ok_and(|m| evicted(&m));
        if dir_was_evicted {
            report.evicted += 1;
        }

        // Listing an evicted folder is what downloads its contents list
        let entries = match fs::read_dir(&dir) {
            Ok(entries) => entries,
            Err(_) => {
                report.blocking |= !is_version_history(&relative_dir);
                report
                    .unavailable
                    .push(relative_dir.to_string_lossy().into_owned());
                continue;
            }
        };
        if dir_was_evicted {
            report.downloaded += 1;
        }

        for entry in entries.flatten() {
            let path = entry.path();
            // lstat: never follow symlinks out of the project
            let Ok(meta) = fs::symlink_metadata(&path) else {
                continue;
            };
            if meta.is_dir() {
                pending.push(path);
            } else if meta.is_file() && evicted(&meta) {
                report.evicted += 1;
                if download(&path).is_ok() {
                    report.downloaded += 1;
                } else {
                    let relative = path.strip_prefix(root).unwrap_or(&path);
                    report.blocking |= !is_version_history(relative);
                    report
                        .unavailable
                        .push(relative.to_string_lossy().into_owned());
                }
            }
        }
    }

    report.unavailable.sort();
    report
}

/// Download any cloud-evicted files in a project so it can be used offline.
/// Runs off the main thread: a download can take as long as the network does.
#[tauri::command(async)]
pub fn ensure_project_local(path: String) -> LocalAvailability {
    make_local_with(Path::new(&path), &is_dataless, &download_file)
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;

    fn project_fixture() -> TempDir {
        let dir = TempDir::new().unwrap();
        let root = dir.path();
        fs::create_dir_all(root.join("chapters/001-one/.versions/001-scene")).unwrap();
        fs::write(root.join("project.json"), "{}").unwrap();
        fs::write(root.join("chapters/001-one/001-scene.md"), "scene").unwrap();
        fs::write(
            root.join("chapters/001-one/.versions/001-scene/v1_1.md"),
            "old",
        )
        .unwrap();
        dir
    }

    fn evicted_md(meta: &fs::Metadata) -> bool {
        // Stand-in for the dataless flag: treat the 5-byte scene file and
        // the 3-byte snapshot as evicted, project.json (2 bytes) as local
        meta.is_file() && meta.len() > 2
    }

    #[test]
    fn test_local_project_reports_nothing() {
        let dir = project_fixture();
        let report = make_local_with(dir.path(), &is_dataless, &download_file);
        assert_eq!(report, LocalAvailability::default());
    }

    #[test]
    fn test_evicted_files_are_downloaded() {
        let dir = project_fixture();
        let report = make_local_with(dir.path(), &evicted_md, &download_file);
        assert_eq!(report.evicted, 2);
        assert_eq!(report.downloaded, 2);
        assert!(report.unavailable.is_empty());
        assert!(!report.blocking);
    }

    #[test]
    fn test_unavailable_manuscript_file_blocks_opening() {
        let dir = project_fixture();
        let offline = |_: &Path| Err(std::io::Error::from_raw_os_error(11));
        let report = make_local_with(dir.path(), &evicted_md, &offline);
        assert_eq!(report.evicted, 2);
        assert_eq!(report.downloaded, 0);
        assert_eq!(
            report.unavailable,
            vec![
                "chapters/001-one/.versions/001-scene/v1_1.md".to_string(),
                "chapters/001-one/001-scene.md".to_string(),
            ]
        );
        assert!(report.blocking);
    }

    #[test]
    fn test_unavailable_version_history_does_not_block() {
        let dir = project_fixture();
        let only_snapshots = |path: &Path| {
            if path.to_string_lossy().contains(".versions") {
                Err(std::io::Error::from_raw_os_error(11))
            } else {
                Ok(())
            }
        };
        let report = make_local_with(dir.path(), &evicted_md, &only_snapshots);
        assert_eq!(report.downloaded, 1);
        assert_eq!(report.unavailable.len(), 1);
        assert!(!report.blocking);
    }

    #[test]
    fn test_missing_project_folder_blocks() {
        let dir = TempDir::new().unwrap();
        let report = make_local_with(&dir.path().join("gone"), &is_dataless, &download_file);
        assert!(report.blocking);
        assert_eq!(report.unavailable.len(), 1);
    }

    /// Read-only check against a real folder: counts placeholders without
    /// downloading them. Run with
    /// `DATALESS_CHECK_DIR=/path cargo test dataless_count -- --ignored --nocapture`
    #[test]
    #[ignore]
    fn dataless_count_in_real_folder() {
        let dir = std::env::var("DATALESS_CHECK_DIR").expect("set DATALESS_CHECK_DIR");
        let report = make_local_with(Path::new(&dir), &is_dataless, &|_| {
            Err(std::io::Error::from_raw_os_error(11))
        });
        println!("evicted={} blocking={}", report.evicted, report.blocking);
    }
}
