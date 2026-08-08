import { useEffect, useState, useRef } from "react";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useProjectStore } from "../../stores/projectStore";
import { useEditorStore } from "../../stores/editorStore";
import { useViewStore } from "../../stores/viewStore";
import { useSyncStore } from "../../stores/syncStore";
import { useSceneNotesStore, locationKey } from "../../stores/sceneNotesStore";
import { CLOUD_SYNC_ENABLED } from "../../lib/featureFlags";
import { SyncStatusBadge } from "../SyncStatusBadge";
import { NoteCountBadge } from "./NoteCountBadge";
import type { Chapter, Scene } from "../../types";

// Drag handle icon component
function DragHandle({ className }: { className?: string }) {
  return (
    <svg className={className} fill="currentColor" viewBox="0 0 20 20">
      <path d="M7 2a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM7 8a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM7 14a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM13 2a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM13 8a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM13 14a2 2 0 1 0 0 4 2 2 0 0 0 0-4z" />
    </svg>
  );
}

// Sortable Scene Item
interface SortableSceneProps {
  scene: Scene;
  chapter: Chapter;
  isSelected: boolean;
  isEditing: boolean;
  editValue: string;
  openNoteCount: number;
  inputRef: React.RefObject<HTMLInputElement | null>;
  onSelect: () => void;
  onDoubleClick: () => void;
  onDelete: () => void;
  onEditChange: (value: string) => void;
  onEditSave: () => void;
  onEditKeyDown: (e: React.KeyboardEvent) => void;
}

function SortableScene({
  scene,
  chapter,
  isSelected,
  isEditing,
  editValue,
  openNoteCount,
  inputRef,
  onSelect,
  onDoubleClick,
  onDelete,
  onEditChange,
  onEditSave,
  onEditKeyDown,
}: SortableSceneProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    // Scene filenames are only unique within a chapter, so namespace the
    // sortable id by chapter to keep it unique across the whole tree.
    id: `${chapter.filename}//${scene.filename}`,
    data: {
      type: "scene",
      chapterFilename: chapter.filename,
      sceneFilename: scene.filename,
    },
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      onClick={onSelect}
      onDoubleClick={onDoubleClick}
      className={`group/scene w-full text-left px-3 py-1 text-sm transition-colors flex items-center gap-2 cursor-pointer ${
        isSelected
          ? "bg-blue-600 text-white"
          : "text-neutral-400 hover:bg-neutral-700 hover:text-neutral-300"
      }`}
    >
      {/* Drag handle */}
      <button
        {...attributes}
        {...listeners}
        className="p-0.5 opacity-0 group-hover/scene:opacity-100 hover:bg-neutral-600 rounded cursor-grab active:cursor-grabbing"
        onClick={(e) => {
          e.stopPropagation();
        }}
      >
        <DragHandle className="w-3 h-3" />
      </button>

      <svg
        className="w-3 h-3 flex-shrink-0 opacity-50"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.5}
          d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
        />
      </svg>

      {isEditing ? (
        <input
          ref={inputRef}
          type="text"
          value={editValue}
          onChange={(e) => {
            onEditChange(e.target.value);
          }}
          onBlur={onEditSave}
          onKeyDown={onEditKeyDown}
          onClick={(e) => {
            e.stopPropagation();
          }}
          className="flex-1 bg-neutral-900 border border-neutral-600 rounded px-1 py-0.5 text-sm text-neutral-100 focus:outline-none focus:border-blue-500"
        />
      ) : (
        <span className="truncate flex-1">{scene.title}</span>
      )}

      <NoteCountBadge count={openNoteCount} />

      <span className="text-xs opacity-50">{scene.word_count}</span>

      <button
        onClick={(e) => {
          e.stopPropagation();
          onDelete();
        }}
        className="p-0.5 opacity-0 group-hover/scene:opacity-100 hover:bg-red-600/50 rounded transition-opacity"
        title="Delete scene"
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
            d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
          />
        </svg>
      </button>
    </div>
  );
}

// Sortable Chapter Item
interface SortableChapterProps {
  chapter: Chapter;
  isSelected: boolean;
  isExpanded: boolean;
  isEditing: boolean;
  editValue: string;
  /** Own count for a flat chapter, or its scenes' total for a folder one */
  openNoteCount: number;
  isNoteCountAggregate: boolean;
  inputRef: React.RefObject<HTMLInputElement | null>;
  onSelect: () => void;
  onDoubleClick: () => void;
  onToggleExpand: () => void;
  onAddScene: () => void;
  onDelete: () => void;
  onEditChange: (value: string) => void;
  onEditSave: () => void;
  onEditKeyDown: (e: React.KeyboardEvent) => void;
  children?: React.ReactNode;
  // Cloud sync props
  syncStatus?: "new" | "synced" | "modified" | "conflict";
  isPublishing?: boolean;
  onPublish?: () => void;
}

function SortableChapter({
  chapter,
  isSelected,
  isExpanded,
  isEditing,
  editValue,
  openNoteCount,
  isNoteCountAggregate,
  inputRef,
  onSelect,
  onDoubleClick,
  onToggleExpand,
  onAddScene,
  onDelete,
  onEditChange,
  onEditSave,
  onEditKeyDown,
  children,
  syncStatus,
  isPublishing,
  onPublish,
}: SortableChapterProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: chapter.filename, data: { type: "chapter" } });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div ref={setNodeRef} style={style}>
      <div
        className={`group w-full text-left px-3 py-1.5 text-sm transition-colors flex items-center gap-1 cursor-pointer ${
          isSelected
            ? "bg-blue-600 text-white"
            : "text-neutral-300 hover:bg-neutral-700"
        }`}
      >
        {/* Drag handle */}
        <button
          {...attributes}
          {...listeners}
          className="p-0.5 opacity-0 group-hover:opacity-100 hover:bg-neutral-600 rounded cursor-grab active:cursor-grabbing"
          onClick={(e) => {
            e.stopPropagation();
          }}
        >
          <DragHandle className="w-3 h-3" />
        </button>

        {/* Expand/collapse chevron for chapters with scenes */}
        {chapter.has_scenes ? (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onToggleExpand();
            }}
            className="p-0.5 hover:bg-neutral-600 rounded"
          >
            <svg
              className={`w-3 h-3 transition-transform ${isExpanded ? "rotate-90" : ""}`}
              fill="currentColor"
              viewBox="0 0 20 20"
            >
              <path
                fillRule="evenodd"
                d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z"
                clipRule="evenodd"
              />
            </svg>
          </button>
        ) : (
          <div className="w-4" />
        )}

        {/* Chapter icon */}
        <svg
          className="w-4 h-4 flex-shrink-0 opacity-50"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          {chapter.has_scenes ? (
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={1.5}
              d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z"
            />
          ) : (
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={1.5}
              d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
            />
          )}
        </svg>

        {/* Chapter title or edit input */}
        {isEditing ? (
          <input
            ref={inputRef}
            type="text"
            value={editValue}
            onChange={(e) => {
              onEditChange(e.target.value);
            }}
            onBlur={onEditSave}
            onKeyDown={onEditKeyDown}
            onClick={(e) => {
              e.stopPropagation();
            }}
            className="flex-1 bg-neutral-900 border border-neutral-600 rounded px-1 py-0.5 text-sm text-neutral-100 focus:outline-none focus:border-blue-500"
          />
        ) : (
          <span
            className="truncate flex-1"
            onClick={onSelect}
            onDoubleClick={onDoubleClick}
          >
            {chapter.title}
          </span>
        )}

        {/* Open margin notes. A collapsed folder chapter shows its
            scenes' total, so notes can't hide inside it. */}
        <NoteCountBadge
          count={openNoteCount}
          isAggregate={isNoteCountAggregate}
        />

        {/* Word count */}
        <span className="text-xs opacity-50">{chapter.word_count}</span>

        {/* Sync status badge */}
        {syncStatus && <SyncStatusBadge status={syncStatus} />}

        {/* Publish button for new/modified chapters */}
        {onPublish && (syncStatus === "new" || syncStatus === "modified") && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onPublish();
            }}
            disabled={isPublishing}
            className={`p-0.5 rounded transition-opacity ${
              isPublishing
                ? "opacity-50 cursor-not-allowed"
                : "opacity-0 group-hover:opacity-100 hover:bg-blue-600/50"
            }`}
            title={
              syncStatus === "new" ? "Publish to 3thousand.org" : "Sync changes"
            }
          >
            {isPublishing ? (
              <svg
                className="w-3 h-3 animate-spin"
                fill="none"
                viewBox="0 0 24 24"
              >
                <circle
                  className="opacity-25"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  strokeWidth="4"
                />
                <path
                  className="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                />
              </svg>
            ) : (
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
                  d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
                />
              </svg>
            )}
          </button>
        )}

        {/* Add scene button */}
        <button
          onClick={(e) => {
            e.stopPropagation();
            onAddScene();
          }}
          className="p-0.5 opacity-0 group-hover:opacity-100 hover:bg-neutral-600 rounded transition-opacity"
          title="Add scene"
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
              d="M12 4v16m8-8H4"
            />
          </svg>
        </button>

        {/* Delete chapter button */}
        <button
          onClick={(e) => {
            e.stopPropagation();
            onDelete();
          }}
          className="p-0.5 opacity-0 group-hover:opacity-100 hover:bg-red-600/50 rounded transition-opacity"
          title="Delete chapter"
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
              d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
            />
          </svg>
        </button>
      </div>
      {children}
    </div>
  );
}

export function ChapterList() {
  const {
    project,
    chapters,
    selectedChapterId,
    selectedSceneId,
    selectChapter,
    selectScene,
    renameChapter,
    renameScene,
    createScene,
    deleteChapter,
    deleteScene,
    reorderChapters,
    reorderScenes,
    moveScene,
  } = useProjectStore();
  const { loadChapter, isDirty, saveChapter } = useEditorStore();
  const { showEditor, currentView } = useViewStore();
  const { loadSyncStatus, getSyncStatus, pushChapter, isSyncing } =
    useSyncStore();
  const openCounts = useSceneNotesStore((state) => state.openCounts);
  const loadOpenCounts = useSceneNotesStore((state) => state.loadOpenCounts);

  const [expandedChapters, setExpandedChapters] = useState<Set<string>>(
    new Set(),
  );
  const [publishingChapter, setPublishingChapter] = useState<string | null>(
    null,
  );
  const [editingItem, setEditingItem] = useState<{
    type: "chapter" | "scene";
    chapterFilename: string;
    sceneFilename?: string;
  } | null>(null);
  const [editValue, setEditValue] = useState("");
  const [addingSceneToChapter, setAddingSceneToChapter] = useState<
    string | null
  >(null);
  const [newSceneTitle, setNewSceneTitle] = useState("");
  const [deleteConfirm, setDeleteConfirm] = useState<{
    type: "chapter" | "scene";
    chapterFilename: string;
    sceneFilename?: string;
    title: string;
  } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8, // 8px movement required before drag starts
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  // Focus input when editing starts
  useEffect(() => {
    if ((editingItem || addingSceneToChapter) && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editingItem, addingSceneToChapter]);

  // Load sync status for cloud projects
  useEffect(() => {
    if (
      CLOUD_SYNC_ENABLED &&
      project?.config.is_cloud_project &&
      project.path
    ) {
      void loadSyncStatus(project.path);
    }
  }, [project?.path, project?.config.is_cloud_project, loadSyncStatus]);

  // Margin-note badges. Loaded once per project; individual edits update
  // the affected count in the store without another read.
  useEffect(() => {
    if (project?.path) {
      void loadOpenCounts(project.path);
    }
  }, [project?.path, loadOpenCounts]);

  /** Open notes on a chapter row: its own for a flat chapter, its scenes' total for a folder */
  const chapterNoteCount = (chapter: Chapter) => {
    if (!chapter.has_scenes) {
      return openCounts[locationKey(chapter.filename, null)] ?? 0;
    }
    return chapter.scenes.reduce(
      (total, scene) =>
        total +
        (openCounts[locationKey(chapter.filename, scene.filename)] ?? 0),
      // A chapter converted from a flat file can still hold notes of its own
      openCounts[locationKey(chapter.filename, null)] ?? 0,
    );
  };

  // Check if this is a cloud project
  const isCloudProject =
    CLOUD_SYNC_ENABLED && (project?.config.is_cloud_project ?? false);

  // Handle publishing a chapter
  const handlePublishChapter = async (chapterFilename: string) => {
    if (!project || isSyncing || publishingChapter) return;

    setPublishingChapter(chapterFilename);
    try {
      await pushChapter(project.path, chapterFilename);
    } catch (error) {
      console.error("Failed to publish chapter:", error);
    } finally {
      setPublishingChapter(null);
    }
  };

  const toggleChapterExpand = (filename: string) => {
    setExpandedChapters((prev) => {
      const next = new Set(prev);
      if (next.has(filename)) {
        next.delete(filename);
      } else {
        next.add(filename);
      }
      return next;
    });
  };

  const handleSelectChapter = async (chapter: Chapter) => {
    if (isDirty) {
      await saveChapter();
    }

    if (chapter.has_scenes && chapter.scenes.length > 0) {
      const firstScene = chapter.scenes[0];
      selectScene(chapter.filename, firstScene.filename);
      if (project) {
        await loadChapter(project.path, chapter.filename, firstScene.filename);
      }
      setExpandedChapters((prev) => new Set(prev).add(chapter.filename));
    } else {
      selectChapter(chapter.filename);
      if (project) {
        await loadChapter(project.path, chapter.filename);
      }
    }
    showEditor();
  };

  const handleSelectScene = async (chapter: Chapter, scene: Scene) => {
    if (isDirty) {
      await saveChapter();
    }

    selectScene(chapter.filename, scene.filename);
    if (project) {
      await loadChapter(project.path, chapter.filename, scene.filename);
    }
    showEditor();
  };

  const handleDoubleClickChapter = (chapter: Chapter) => {
    setEditingItem({ type: "chapter", chapterFilename: chapter.filename });
    setEditValue(chapter.title);
  };

  const handleDoubleClickScene = (chapter: Chapter, scene: Scene) => {
    setEditingItem({
      type: "scene",
      chapterFilename: chapter.filename,
      sceneFilename: scene.filename,
    });
    setEditValue(scene.title);
  };

  const handleSaveRename = async () => {
    if (!editingItem || !editValue.trim()) {
      setEditingItem(null);
      setEditValue("");
      return;
    }

    if (editingItem.type === "chapter") {
      await renameChapter(editingItem.chapterFilename, editValue.trim());
      // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
    } else if (editingItem.type === "scene" && editingItem.sceneFilename) {
      await renameScene(
        editingItem.chapterFilename,
        editingItem.sceneFilename,
        editValue.trim(),
      );
    }

    setEditingItem(null);
    setEditValue("");
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      void handleSaveRename();
    } else if (e.key === "Escape") {
      setEditingItem(null);
      setEditValue("");
    }
  };

  const handleAddScene = (chapterFilename: string) => {
    setAddingSceneToChapter(chapterFilename);
    setNewSceneTitle("");
  };

  const handleSaveNewScene = async () => {
    if (!addingSceneToChapter || !newSceneTitle.trim()) {
      setAddingSceneToChapter(null);
      setNewSceneTitle("");
      return;
    }

    await createScene(addingSceneToChapter, newSceneTitle.trim());

    // After createScene, the store has updated selectedChapterId and selectedSceneId
    // Get the current state to load the newly created scene
    const { selectedChapterId, selectedSceneId } = useProjectStore.getState();

    if (project && selectedChapterId && selectedSceneId) {
      await loadChapter(project.path, selectedChapterId, selectedSceneId);
      showEditor();
    }

    setAddingSceneToChapter(null);
    setNewSceneTitle("");
  };

  const handleNewSceneKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      void handleSaveNewScene();
    } else if (e.key === "Escape") {
      setAddingSceneToChapter(null);
      setNewSceneTitle("");
    }
  };

  const handleDeleteChapter = (chapter: Chapter) => {
    setDeleteConfirm({
      type: "chapter",
      chapterFilename: chapter.filename,
      title: chapter.title,
    });
  };

  const handleDeleteScene = (chapter: Chapter, scene: Scene) => {
    setDeleteConfirm({
      type: "scene",
      chapterFilename: chapter.filename,
      sceneFilename: scene.filename,
      title: scene.title,
    });
  };

  const confirmDelete = async () => {
    if (!deleteConfirm) return;

    if (deleteConfirm.type === "chapter") {
      await deleteChapter(deleteConfirm.chapterFilename);
    } else if (deleteConfirm.sceneFilename) {
      await deleteScene(
        deleteConfirm.chapterFilename,
        deleteConfirm.sceneFilename,
      );
    }
    setDeleteConfirm(null);
  };

  // A single DndContext handles both chapters and scenes so that scenes can be
  // dragged across chapters. The active/over item's `data` tells us which kind
  // of drag it is and, for scenes, which chapter it belongs to.
  type DragData =
    | { type: "chapter" }
    | { type: "scene"; chapterFilename: string; sceneFilename: string };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over) return;

    const activeData = active.data.current as DragData | undefined;
    const overData = over.data.current as DragData | undefined;

    // --- Chapter reordering ---
    if (activeData?.type === "chapter") {
      // Over may be a scene inside a chapter; resolve it to that chapter.
      const overChapterId =
        overData?.type === "scene" ? overData.chapterFilename : String(over.id);
      if (overChapterId === active.id) return;

      const oldIndex = chapters.findIndex((c) => c.filename === active.id);
      const newIndex = chapters.findIndex((c) => c.filename === overChapterId);
      if (oldIndex !== -1 && newIndex !== -1) {
        const newOrder = arrayMove(chapters, oldIndex, newIndex);
        await reorderChapters(newOrder.map((c) => c.filename));
      }
      return;
    }

    // --- Scene reordering / cross-chapter move ---
    if (activeData?.type === "scene") {
      const fromChapter = activeData.chapterFilename;
      const sceneFilename = activeData.sceneFilename;

      // Resolve the destination chapter and target index.
      let toChapter: string;
      let newIndex: number;
      if (overData?.type === "scene") {
        toChapter = overData.chapterFilename;
        const destChapter = chapters.find((c) => c.filename === toChapter);
        if (!destChapter) return;
        newIndex = destChapter.scenes.findIndex(
          (s) => s.filename === overData.sceneFilename,
        );
      } else {
        // Dropped on a chapter row -> append to the end of that chapter.
        toChapter = String(over.id);
        const destChapter = chapters.find((c) => c.filename === toChapter);
        if (!destChapter) return;
        newIndex = destChapter.scenes.length;
      }

      const destChapter = chapters.find((c) => c.filename === toChapter);
      // Only folder chapters can hold scenes.
      if (!destChapter?.has_scenes || newIndex < 0) return;

      if (toChapter === fromChapter) {
        // Reorder within the same chapter.
        const oldIndex = destChapter.scenes.findIndex(
          (s) => s.filename === sceneFilename,
        );
        if (oldIndex === -1 || oldIndex === newIndex) return;
        const newOrder = arrayMove(destChapter.scenes, oldIndex, newIndex);
        await reorderScenes(
          toChapter,
          newOrder.map((s) => s.filename),
        );
      } else {
        // Move across chapters.
        await moveScene(fromChapter, sceneFilename, toChapter, newIndex);
      }
    }
  };

  if (chapters.length === 0) {
    return (
      <div className="px-3 py-2 text-sm text-neutral-500">No chapters yet</div>
    );
  }

  const isChapterSelected = (chapter: Chapter) => {
    if (chapter.has_scenes) {
      return false;
    }
    return (
      selectedChapterId === chapter.filename &&
      !selectedSceneId &&
      currentView === "editor"
    );
  };

  const isSceneSelected = (chapter: Chapter, scene: Scene) => {
    return (
      selectedChapterId === chapter.filename &&
      selectedSceneId === scene.filename &&
      currentView === "editor"
    );
  };

  return (
    <div className="py-1">
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={(e) => {
          void handleDragEnd(e);
        }}
      >
        <SortableContext
          items={chapters.map((c) => c.filename)}
          strategy={verticalListSortingStrategy}
        >
          {chapters.map((chapter) => {
            const chapterSyncStatus = isCloudProject
              ? getSyncStatus(chapter.filename)?.sync_status
              : undefined;
            return (
              <SortableChapter
                key={chapter.filename}
                chapter={chapter}
                isSelected={isChapterSelected(chapter)}
                isExpanded={expandedChapters.has(chapter.filename)}
                isEditing={
                  editingItem?.type === "chapter" &&
                  editingItem.chapterFilename === chapter.filename
                }
                editValue={editValue}
                openNoteCount={chapterNoteCount(chapter)}
                isNoteCountAggregate={chapter.has_scenes}
                inputRef={inputRef}
                onSelect={() => {
                  void handleSelectChapter(chapter);
                }}
                onDoubleClick={() => {
                  handleDoubleClickChapter(chapter);
                }}
                onToggleExpand={() => {
                  toggleChapterExpand(chapter.filename);
                }}
                onAddScene={() => {
                  handleAddScene(chapter.filename);
                }}
                onDelete={() => {
                  handleDeleteChapter(chapter);
                }}
                onEditChange={setEditValue}
                onEditSave={() => {
                  void handleSaveRename();
                }}
                onEditKeyDown={handleKeyDown}
                syncStatus={
                  chapterSyncStatus as
                    | "new"
                    | "synced"
                    | "modified"
                    | "conflict"
                    | undefined
                }
                isPublishing={publishingChapter === chapter.filename}
                onPublish={
                  isCloudProject
                    ? () => {
                        void handlePublishChapter(chapter.filename);
                      }
                    : undefined
                }
              >
                {/* Scenes list (if expanded) */}
                {chapter.has_scenes &&
                  expandedChapters.has(chapter.filename) && (
                    <div className="ml-4">
                      <SortableContext
                        items={chapter.scenes.map(
                          (s) => `${chapter.filename}//${s.filename}`,
                        )}
                        strategy={verticalListSortingStrategy}
                      >
                        {chapter.scenes.map((scene) => (
                          <SortableScene
                            key={scene.filename}
                            scene={scene}
                            chapter={chapter}
                            isSelected={isSceneSelected(chapter, scene)}
                            isEditing={
                              editingItem?.type === "scene" &&
                              editingItem.chapterFilename ===
                                chapter.filename &&
                              editingItem.sceneFilename === scene.filename
                            }
                            editValue={editValue}
                            openNoteCount={
                              openCounts[
                                locationKey(chapter.filename, scene.filename)
                              ] ?? 0
                            }
                            inputRef={inputRef}
                            onSelect={() => {
                              void handleSelectScene(chapter, scene);
                            }}
                            onDoubleClick={() => {
                              handleDoubleClickScene(chapter, scene);
                            }}
                            onDelete={() => {
                              handleDeleteScene(chapter, scene);
                            }}
                            onEditChange={setEditValue}
                            onEditSave={() => {
                              void handleSaveRename();
                            }}
                            onEditKeyDown={handleKeyDown}
                          />
                        ))}
                      </SortableContext>

                      {/* Add new scene input (inline) */}
                      {addingSceneToChapter === chapter.filename && (
                        <div className="px-3 py-1 flex items-center gap-2">
                          <div className="w-4" />
                          <svg
                            className="w-3 h-3 flex-shrink-0 opacity-50 text-neutral-400"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={1.5}
                              d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                            />
                          </svg>
                          <input
                            ref={inputRef}
                            type="text"
                            value={newSceneTitle}
                            onChange={(e) => {
                              setNewSceneTitle(e.target.value);
                            }}
                            onBlur={() => {
                              void handleSaveNewScene();
                            }}
                            onKeyDown={handleNewSceneKeyDown}
                            placeholder="Scene title..."
                            className="flex-1 bg-neutral-900 border border-neutral-600 rounded px-1 py-0.5 text-sm text-neutral-100 focus:outline-none focus:border-blue-500"
                          />
                        </div>
                      )}
                    </div>
                  )}

                {/* Add scene input for flat chapters (shows inline after chapter) */}
                {!chapter.has_scenes &&
                  addingSceneToChapter === chapter.filename && (
                    <div className="ml-8 px-3 py-1 flex items-center gap-2">
                      <svg
                        className="w-3 h-3 flex-shrink-0 opacity-50 text-neutral-400"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={1.5}
                          d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                        />
                      </svg>
                      <input
                        ref={inputRef}
                        type="text"
                        value={newSceneTitle}
                        onChange={(e) => {
                          setNewSceneTitle(e.target.value);
                        }}
                        onBlur={() => {
                          void handleSaveNewScene();
                        }}
                        onKeyDown={handleNewSceneKeyDown}
                        placeholder="New scene title..."
                        className="flex-1 bg-neutral-900 border border-neutral-600 rounded px-1 py-0.5 text-sm text-neutral-100 focus:outline-none focus:border-blue-500"
                      />
                    </div>
                  )}
              </SortableChapter>
            );
          })}
        </SortableContext>
      </DndContext>

      {/* Delete confirmation modal */}
      {deleteConfirm && (
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50"
          onClick={() => {
            setDeleteConfirm(null);
          }}
        >
          <div
            className="bg-neutral-800 rounded-lg shadow-xl border border-neutral-700 w-80 p-4"
            onClick={(e) => {
              e.stopPropagation();
            }}
          >
            <h3 className="text-sm font-medium text-neutral-200 mb-2">
              Delete {deleteConfirm.type === "chapter" ? "Chapter" : "Scene"}?
            </h3>
            <p className="text-sm text-neutral-400 mb-4">
              Are you sure you want to delete "{deleteConfirm.title}"? This
              cannot be undone.
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => {
                  setDeleteConfirm(null);
                }}
                className="px-3 py-1.5 text-sm text-neutral-400 hover:text-neutral-200 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  void confirmDelete();
                }}
                className="px-3 py-1.5 text-sm bg-red-600 text-white rounded hover:bg-red-500 transition-colors"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
