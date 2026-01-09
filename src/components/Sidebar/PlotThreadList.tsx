import { useEffect } from "react";
import { usePlotThreadStore } from "../../stores/plotThreadStore";
import { useProjectStore } from "../../stores/projectStore";
import { useViewStore } from "../../stores/viewStore";

export function PlotThreadList() {
  const { project } = useProjectStore();
  const { plotThreads, loadPlotThreads, deletePlotThread } =
    usePlotThreadStore();
  const {
    currentView,
    selectedItemId,
    showPlotThread,
    showNewPlotThread,
    showPlotGrid,
    showEditor,
  } = useViewStore();

  useEffect(() => {
    if (project) {
      void loadPlotThreads(project.path);
    }
  }, [project]);

  const handleSelect = (id: string) => {
    if (currentView === "plot-thread" && selectedItemId === id) {
      showEditor();
    } else {
      showPlotThread(id);
    }
  };

  const handleDelete = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (!project) return;
    if (confirm("Delete this plot thread?")) {
      await deletePlotThread(project.path, id);
      if (selectedItemId === id) {
        showEditor();
      }
    }
  };

  if (plotThreads.length === 0) {
    return (
      <div className="py-1">
        {/* Plot Grid link */}
        <button
          onClick={showPlotGrid}
          className={`w-full text-left flex items-center gap-2 px-3 py-1.5 text-sm transition-colors ${
            currentView === "plot-grid"
              ? "bg-blue-600 text-white"
              : "text-neutral-300 hover:bg-neutral-700/50"
          }`}
        >
          <svg
            className="w-4 h-4"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M9 17V7m0 10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2h2a2 2 0 012 2m0 10a2 2 0 002 2h2a2 2 0 002-2M9 7a2 2 0 012-2h2a2 2 0 012 2m0 10V7m0 10a2 2 0 002 2h2a2 2 0 002-2V7a2 2 0 00-2-2h-2a2 2 0 00-2 2"
            />
          </svg>
          Plot Grid
        </button>

        <div className="mx-3 my-1 border-t border-neutral-700" />

        <button
          onClick={showNewPlotThread}
          className="w-full text-left px-3 py-1.5 text-sm text-neutral-500 hover:text-neutral-300 transition-colors"
        >
          + Add plot thread
        </button>
      </div>
    );
  }

  return (
    <div className="py-1">
      {/* Plot Grid link */}
      <button
        onClick={showPlotGrid}
        className={`w-full text-left flex items-center gap-2 px-3 py-1.5 text-sm transition-colors ${
          currentView === "plot-grid"
            ? "bg-blue-600 text-white"
            : "text-neutral-300 hover:bg-neutral-700/50"
        }`}
      >
        <svg
          className="w-4 h-4"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M9 17V7m0 10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2h2a2 2 0 012 2m0 10a2 2 0 002 2h2a2 2 0 002-2M9 7a2 2 0 012-2h2a2 2 0 012 2m0 10V7m0 10a2 2 0 002 2h2a2 2 0 002-2V7a2 2 0 00-2-2h-2a2 2 0 00-2 2"
          />
        </svg>
        Plot Grid
      </button>

      {/* Divider */}
      <div className="mx-3 my-1 border-t border-neutral-700" />

      {plotThreads.map((thread) => (
        <div
          key={thread.id}
          className={`group flex items-center gap-2 px-3 py-1.5 text-sm transition-colors cursor-pointer ${
            currentView === "plot-thread" && selectedItemId === thread.id
              ? "bg-blue-600 text-white"
              : "text-neutral-300 hover:bg-neutral-700/50"
          }`}
          onClick={() => {
            handleSelect(thread.id);
          }}
        >
          <span
            className="w-2 h-2 rounded-full flex-shrink-0"
            style={{ backgroundColor: thread.color }}
          />
          <span className="truncate flex-1">{thread.name}</span>
          <button
            onClick={(e) => {
              void handleDelete(e, thread.id);
            }}
            className={`p-1 transition-all ${
              currentView === "plot-thread" && selectedItemId === thread.id
                ? "opacity-70 hover:opacity-100"
                : "opacity-0 group-hover:opacity-100 text-neutral-500 hover:text-red-400"
            }`}
            title="Delete"
          >
            <svg
              className="w-3 h-3"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>
      ))}

      <button
        onClick={showNewPlotThread}
        className={`w-full text-left px-3 py-1.5 text-sm transition-colors ${
          currentView === "new-plot-thread"
            ? "bg-blue-600 text-white"
            : "text-neutral-500 hover:text-neutral-300"
        }`}
      >
        + Add plot thread
      </button>
    </div>
  );
}
