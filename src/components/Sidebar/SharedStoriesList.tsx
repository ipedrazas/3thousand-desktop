import { useEffect } from "react";
import { useSharedStoriesStore } from "../../stores/sharedStoriesStore";
import { useViewStore } from "../../stores/viewStore";

export function SharedStoriesList() {
  const { stories, isLoading, error, loadSharedStories } =
    useSharedStoriesStore();
  const { showSharedStory, currentView, selectedItemId } = useViewStore();

  useEffect(() => {
    void loadSharedStories();
  }, [loadSharedStories]);

  const handleSelectStory = (storyId: string) => {
    showSharedStory(storyId);
  };

  if (isLoading && stories.length === 0) {
    return <div className="px-3 py-2 text-sm text-neutral-500">Loading...</div>;
  }

  if (error) {
    return (
      <div className="px-3 py-2">
        <div className="text-sm text-red-400 mb-2">Load failed</div>
        <button
          onClick={() => {
            void loadSharedStories();
          }}
          className="text-xs text-blue-400 hover:text-blue-300"
        >
          Try again
        </button>
      </div>
    );
  }

  if (stories.length === 0) {
    return (
      <div className="px-3 py-2 text-sm text-neutral-500">
        No shared stories
      </div>
    );
  }

  return (
    <div className="py-1">
      {stories.map((story) => {
        const isSelected =
          currentView === "shared-story" && selectedItemId === story.id;

        return (
          <button
            key={story.id}
            onClick={() => {
              handleSelectStory(story.id);
            }}
            className={`group w-full text-left px-3 py-1.5 text-sm transition-colors flex items-center gap-2 ${
              isSelected
                ? "bg-blue-600 text-white"
                : "text-neutral-300 hover:bg-neutral-700"
            }`}
          >
            {/* Share icon */}
            <svg
              className="w-4 h-4 flex-shrink-0 opacity-50"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.5}
                d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z"
              />
            </svg>

            <div className="flex-1 min-w-0">
              <div className="truncate">{story.title}</div>
              {story.author_name && (
                <div
                  className={`text-xs truncate ${isSelected ? "text-blue-200" : "text-neutral-500"}`}
                >
                  by {story.author_name}
                </div>
              )}
            </div>

            {/* Word count */}
            <span className="text-xs opacity-50">{story.word_count}</span>
          </button>
        );
      })}
    </div>
  );
}
