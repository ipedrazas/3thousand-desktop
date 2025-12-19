import { useState } from 'react';
import { useProjectStore } from '../stores/projectStore';

export function HomeScreen() {
  const { createProject, openProject, recentProjects, isLoading, error } = useProjectStore();
  const [showNewProject, setShowNewProject] = useState(false);
  const [projectName, setProjectName] = useState('');
  const [authorName, setAuthorName] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const handleCreateProject = async () => {
    if (!projectName.trim()) return;
    setLocalError(null);

    try {
      // For now, create in Documents/3thousand-projects
      const { documentDir, join } = await import('@tauri-apps/api/path');
      const docsDir = await documentDir();
      const projectPath = await join(docsDir, '3thousand-projects', projectName.toLowerCase().replace(/\s+/g, '-'));

      console.log('Creating project at:', projectPath);
      await createProject(projectPath, projectName, authorName);
      setShowNewProject(false);
      setProjectName('');
      setAuthorName('');
    } catch (err) {
      console.error('Failed to create project:', err);
      setLocalError(String(err));
    }
  };

  const handleOpenProject = async () => {
    try {
      // Use Tauri's dialog to select a folder
      const { open: openDialog } = await import('@tauri-apps/plugin-dialog');
      const selected = await openDialog({
        directory: true,
        title: 'Open Project',
      });

      if (selected && typeof selected === 'string') {
        await openProject(selected);
      }
    } catch (err) {
      console.error('Failed to open project:', err);
    }
  };

  return (
    <div className="flex-1 flex items-center justify-center bg-neutral-900">
      <div className="max-w-md w-full px-8">
        {/* Logo/Title */}
        <div className="text-center mb-12">
          <h1 className="text-4xl font-light text-neutral-100 mb-2">3thousand</h1>
          <p className="text-neutral-500">Write your story</p>
        </div>

        {/* Error display */}
        {(error || localError) && (
          <div className="mb-6 p-3 bg-red-900/50 border border-red-700 rounded-lg text-red-200 text-sm">
            {error || localError}
          </div>
        )}

        {showNewProject ? (
          /* New project form */
          <div className="space-y-4">
            <div>
              <label className="block text-sm text-neutral-400 mb-1">Project Name</label>
              <input
                type="text"
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                placeholder="My Novel"
                className="w-full px-4 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-blue-500"
                autoFocus
              />
            </div>
            <div>
              <label className="block text-sm text-neutral-400 mb-1">Author</label>
              <input
                type="text"
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                placeholder="Your name"
                className="w-full px-4 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-blue-500"
              />
            </div>
            <div className="flex gap-3 pt-4">
              <button
                onClick={() => setShowNewProject(false)}
                className="flex-1 px-4 py-2 text-neutral-400 hover:text-neutral-200 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleCreateProject}
                disabled={!projectName.trim() || isLoading}
                className="flex-1 px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:bg-neutral-700 disabled:text-neutral-500 rounded-lg transition-colors"
              >
                {isLoading ? 'Creating...' : 'Create'}
              </button>
            </div>
          </div>
        ) : (
          /* Main buttons */
          <div className="space-y-4">
            <button
              onClick={() => setShowNewProject(true)}
              className="w-full px-6 py-4 bg-blue-600 hover:bg-blue-500 rounded-lg text-lg transition-colors flex items-center justify-center gap-3"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
              New Project
            </button>

            <button
              onClick={handleOpenProject}
              className="w-full px-6 py-4 bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 rounded-lg text-lg transition-colors flex items-center justify-center gap-3"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 19a2 2 0 01-2-2V7a2 2 0 012-2h4l2 2h4a2 2 0 012 2v1M5 19h14a2 2 0 002-2v-5a2 2 0 00-2-2H9a2 2 0 00-2 2v5a2 2 0 01-2 2z" />
              </svg>
              Open Project
            </button>

            {/* Recent projects */}
            {recentProjects.length > 0 && (
              <div className="pt-8">
                <h3 className="text-sm text-neutral-500 mb-3">Recent Projects</h3>
                <div className="space-y-2">
                  {recentProjects.map((project) => (
                    <button
                      key={project.path}
                      onClick={() => openProject(project.path)}
                      className="w-full text-left px-4 py-3 bg-neutral-800 hover:bg-neutral-700 rounded-lg transition-colors"
                    >
                      <div className="text-neutral-200">{project.name}</div>
                      <div className="text-xs text-neutral-500 truncate">{project.path}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
