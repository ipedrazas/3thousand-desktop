import { useEffect } from "react";
import { useSharedStoriesStore } from "../stores/sharedStoriesStore";
import { useViewStore } from "../stores/viewStore";

export function SharedStoryViewer() {
  const { selectedStoryId, selectedStory, selectStory, isLoading } =
    useSharedStoriesStore();
  const { selectedItemId, showEditor } = useViewStore();

  // Load story when view changes
  useEffect(() => {
    if (selectedItemId && selectedItemId !== selectedStoryId) {
      selectStory(selectedItemId);
    }
  }, [selectedItemId, selectedStoryId, selectStory]);

  if (isLoading || !selectedStory) {
    return (
      <div className="flex-1 flex items-center justify-center bg-neutral-900">
        <div className="text-neutral-500">
          {isLoading ? "Loading..." : "Select a shared story to view"}
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 bg-neutral-900 overflow-y-auto">
      {/* Header */}
      <div className="sticky top-0 bg-neutral-900/95 backdrop-blur-sm border-b border-neutral-800 px-8 py-4">
        <div className="flex items-center gap-4">
          <button
            onClick={showEditor}
            className="p-2 text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800 rounded-lg transition-colors"
            title="Back to editor"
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
                d="M15 19l-7-7 7-7"
              />
            </svg>
          </button>
          <div>
            <h1 className="text-xl font-semibold text-neutral-100">
              {selectedStory.title}
            </h1>
            {selectedStory.author_name && (
              <p className="text-sm text-neutral-400">
                by {selectedStory.author_name}
              </p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-4 mt-2 text-xs text-neutral-500">
          <span>{selectedStory.word_count.toLocaleString()} words</span>
          <span>
            Last updated:{" "}
            {new Date(selectedStory.updated_at).toLocaleDateString()}
          </span>
        </div>
      </div>

      {/* Content */}
      <div className="px-8 py-6 max-w-3xl mx-auto">
        <article className="prose prose-invert prose-neutral max-w-none">
          {selectedStory.content.split("\n\n").map((paragraph, idx) => (
            <p key={idx} className="text-neutral-200 leading-relaxed mb-4">
              {paragraph}
            </p>
          ))}
        </article>
      </div>
    </div>
  );
}
