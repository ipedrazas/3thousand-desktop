import { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useProjectStore } from "../stores/projectStore";
import { useSettingsStore } from "../stores/settingsStore";
import { toastError } from "../stores/toastStore";
import { errorMessage } from "../lib/errors";
import type { RecentProject } from "../types";

interface HomeScreenProps {
  onOpenSettings: () => void;
}

export function HomeScreen({ onOpenSettings }: HomeScreenProps) {
  const {
    createProject,
    openProject,
    recentProjects,
    loadRecentProjects,
    isLoading,
    error,
  } = useProjectStore();
  const { defaultAuthor } = useSettingsStore();
  const [showNewProject, setShowNewProject] = useState(false);
  const [projectName, setProjectName] = useState("");
  const [authorName, setAuthorName] = useState(defaultAuthor);
  const [localError, setLocalError] = useState<string | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<RecentProject | null>(
    null,
  );

  // Load recent projects on mount
  useEffect(() => {
    const loadRecent = async () => {
      const { appDataDir } = await import("@tauri-apps/api/path");
      const appData = await appDataDir();
      await loadRecentProjects(appData);
    };
    void loadRecent();
  }, [loadRecentProjects]);

  // Pre-fill author name when showing new project form
  useEffect(() => {
    if (showNewProject) {
      setAuthorName(defaultAuthor);
    }
  }, [showNewProject, defaultAuthor]);

  const handleCreateProject = async () => {
    if (!projectName.trim()) return;
    setLocalError(null);

    try {
      // For now, create in Documents/3thousand-projects
      const { documentDir, join } = await import("@tauri-apps/api/path");
      const docsDir = await documentDir();
      const projectPath = await join(
        docsDir,
        "3thousand-projects",
        projectName.toLowerCase().replace(/\s+/g, "-"),
      );

      console.log("Creating project at:", projectPath);
      await createProject(projectPath, projectName, authorName);
      setShowNewProject(false);
      setProjectName("");
      setAuthorName("");
    } catch (err) {
      console.error("Failed to create project:", err);
      setLocalError(String(err));
      toastError(`Failed to create project: ${errorMessage(err)}`);
    }
  };

  const handleOpenProject = async () => {
    try {
      // Use Tauri's dialog to select a folder
      const { open: openDialog } = await import("@tauri-apps/plugin-dialog");
      const selected = await openDialog({
        directory: true,
        title: "Open Project",
      });

      if (selected && typeof selected === "string") {
        await openProject(selected);
      }
    } catch (err) {
      console.error("Failed to open project:", err);
      toastError(`Failed to open project: ${errorMessage(err)}`);
    }
  };

  const handleRemoveFromRecent = async (project: RecentProject) => {
    try {
      const { appDataDir } = await import("@tauri-apps/api/path");
      const appData = await appDataDir();
      await invoke("remove_from_recent_projects", {
        path: project.path,
        appDataDir: appData,
      });
      await loadRecentProjects(appData);
      setDeleteConfirm(null);
    } catch (err) {
      console.error("Failed to remove from recent:", err);
      toastError(
        `Failed to remove project from recent list: ${errorMessage(err)}`,
      );
    }
  };

  const handleDeleteProject = async (project: RecentProject) => {
    try {
      const { appDataDir } = await import("@tauri-apps/api/path");
      const appData = await appDataDir();
      await invoke("delete_project", {
        path: project.path,
        appDataDir: appData,
      });
      await loadRecentProjects(appData);
      setDeleteConfirm(null);
    } catch (err) {
      console.error("Failed to delete project:", err);
      setLocalError(String(err));
      toastError(`Failed to delete project: ${errorMessage(err)}`);
    }
  };

  return (
    <div className="flex-1 flex items-center justify-center bg-neutral-900 relative">
      {/* Settings button */}
      <button
        onClick={onOpenSettings}
        className="absolute top-4 right-4 p-2 text-neutral-400 hover:text-neutral-200 transition-colors"
        title="Settings"
      >
        <svg
          className="w-5 h-5"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
          />
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
          />
        </svg>
      </button>

      <div className="max-w-2xl w-full px-8">
        {/* Logo/Title */}
        <div className="text-center mb-12">
          <h1 className="text-4xl font-light text-neutral-100 mb-2">
            3thousand
          </h1>
          <p className="text-neutral-500">Write your story</p>
        </div>

        {/* Error display */}
        {(error ?? localError) && (
          <div className="mb-6 p-3 bg-red-900/50 border border-red-700 rounded-lg text-red-200 text-sm">
            {error ?? localError}
          </div>
        )}

        {showNewProject ? (
          /* New project form */
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void handleCreateProject();
            }}
          >
            <div>
              <label className="block text-sm text-neutral-400 mb-1">
                Project Name
              </label>
              <input
                type="text"
                value={projectName}
                onChange={(e) => {
                  setProjectName(e.target.value);
                }}
                placeholder="My Novel"
                className="w-full px-4 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-blue-500"
                autoFocus
              />
            </div>
            <div>
              <label className="block text-sm text-neutral-400 mb-1">
                Author
              </label>
              <input
                type="text"
                value={authorName}
                onChange={(e) => {
                  setAuthorName(e.target.value);
                }}
                placeholder="Your name"
                className="w-full px-4 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-blue-500"
              />
            </div>
            <div className="flex gap-3 pt-4">
              <button
                type="button"
                onClick={() => {
                  setShowNewProject(false);
                }}
                className="flex-1 px-4 py-2 text-neutral-400 hover:text-neutral-200 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!projectName.trim() || isLoading}
                className="flex-1 px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:bg-neutral-700 disabled:text-neutral-500 rounded-lg transition-colors"
              >
                {isLoading ? "Creating..." : "Create"}
              </button>
            </div>
          </form>
        ) : (
          /* Main buttons */
          <div className="space-y-4">
            <button
              onClick={() => {
                setShowNewProject(true);
              }}
              className="w-full px-6 py-4 bg-blue-600 hover:bg-blue-500 rounded-lg text-lg transition-colors flex items-center justify-center gap-3"
            >
              <svg
                className="w-5 h-5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M12 4v16m8-8H4"
                />
              </svg>
              New Project
            </button>

            <button
              onClick={() => {
                void handleOpenProject();
              }}
              className="w-full px-6 py-4 bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 rounded-lg text-lg transition-colors flex items-center justify-center gap-3"
            >
              <svg
                className="w-5 h-5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M5 19a2 2 0 01-2-2V7a2 2 0 012-2h4l2 2h4a2 2 0 012 2v1M5 19h14a2 2 0 002-2v-5a2 2 0 00-2-2H9a2 2 0 00-2 2v5a2 2 0 01-2 2z"
                />
              </svg>
              Open Project
            </button>

            {/* Recent projects */}
            {recentProjects.length > 0 && (
              <div className="pt-8">
                <h3 className="text-sm text-neutral-500 mb-3">
                  Recent Projects
                </h3>
                <div className="space-y-2">
                  {recentProjects.map((project) => (
                    <div
                      key={project.path}
                      className="group relative flex items-center bg-neutral-800 hover:bg-neutral-700 rounded-lg transition-colors"
                    >
                      <button
                        onClick={() => {
                          void openProject(project.path);
                        }}
                        className="flex-1 text-left px-4 py-3"
                      >
                        <div className="text-neutral-200">{project.name}</div>
                        <div className="text-xs text-neutral-500 truncate">
                          {project.path}
                        </div>
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteConfirm(project);
                        }}
                        className="p-2 mr-2 opacity-0 group-hover:opacity-100 hover:bg-red-600/50 rounded transition-all"
                        title="Remove project"
                      >
                        <svg
                          className="w-4 h-4 text-neutral-400"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                          />
                        </svg>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Delete confirmation modal */}
        {deleteConfirm && (
          <div
            className="fixed inset-0 bg-black/50 flex items-center justify-center z-50"
            onClick={() => {
              setDeleteConfirm(null);
            }}
          >
            <div
              className="bg-neutral-800 rounded-lg shadow-xl border border-neutral-700 w-96 p-4"
              onClick={(e) => {
                e.stopPropagation();
              }}
            >
              <h3 className="text-lg font-medium text-neutral-200 mb-2">
                Remove Project?
              </h3>
              <p className="text-sm text-neutral-400 mb-4">
                What would you like to do with "{deleteConfirm.name}"?
              </p>
              <div className="space-y-2">
                <button
                  onClick={() => {
                    void handleRemoveFromRecent(deleteConfirm);
                  }}
                  className="w-full px-4 py-2 text-left bg-neutral-700 hover:bg-neutral-600 rounded-lg transition-colors"
                >
                  <div className="text-neutral-200">Remove from list</div>
                  <div className="text-xs text-neutral-500">
                    Keep the files, just remove from recent projects
                  </div>
                </button>
                <button
                  onClick={() => {
                    void handleDeleteProject(deleteConfirm);
                  }}
                  className="w-full px-4 py-2 text-left bg-red-900/50 hover:bg-red-800/50 border border-red-700/50 rounded-lg transition-colors"
                >
                  <div className="text-red-200">Delete project</div>
                  <div className="text-xs text-red-400">
                    Move all project files to the Trash
                  </div>
                </button>
              </div>
              <button
                onClick={() => {
                  setDeleteConfirm(null);
                }}
                className="w-full mt-3 px-4 py-2 text-neutral-400 hover:text-neutral-200 transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
