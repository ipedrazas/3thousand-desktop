import { create } from "zustand";
import { invoke } from "@tauri-apps/api/core";
import { toastError } from "./toastStore";
import { errorMessage } from "../lib/errors";

// ============ Types ============

export interface PlotGridColumn {
  id: string;
  name: string;
  column_type: string;
  color: string;
  sort_order: number;
  created_at: number;
}

export interface PlotGridRow {
  id: string;
  row_type: "chapter" | "scene" | "manual";
  chapter_filename: string | null;
  scene_filename: string | null;
  label: string | null;
  sort_order: number;
  created_at: number;
}

export interface PlotGridCell {
  id: string;
  row_id: string;
  column_id: string;
  content: string;
  created_at: number;
  updated_at: number;
}

interface CreateColumnInput {
  name: string;
  column_type?: string;
  color?: string;
}

interface PlotGridData {
  columns: PlotGridColumn[];
  rows: PlotGridRow[];
  cells: PlotGridCell[];
}

interface PlotGridState {
  // Data
  columns: PlotGridColumn[];
  rows: PlotGridRow[];
  cells: PlotGridCell[];
  isLoading: boolean;

  // UI state
  expandedCellKey: string | null;
  editingCellKey: string | null;

  // Actions - Loading
  loadPlotGrid: (projectPath: string) => Promise<void>;

  // Actions - Columns
  createColumn: (
    projectPath: string,
    input: CreateColumnInput,
  ) => Promise<PlotGridColumn>;
  updateColumn: (
    projectPath: string,
    id: string,
    updates: Partial<CreateColumnInput>,
  ) => Promise<void>;
  deleteColumn: (projectPath: string, id: string) => Promise<void>;
  reorderColumns: (projectPath: string, columnIds: string[]) => Promise<void>;

  // Actions - Rows
  createManualRow: (projectPath: string, label: string) => Promise<PlotGridRow>;
  createChapterRow: (
    projectPath: string,
    chapterFilename: string,
  ) => Promise<PlotGridRow>;
  createSceneRow: (
    projectPath: string,
    chapterFilename: string,
    sceneFilename: string,
  ) => Promise<PlotGridRow>;
  updateRow: (projectPath: string, id: string, label: string) => Promise<void>;
  deleteRow: (projectPath: string, id: string) => Promise<void>;
  reorderRows: (projectPath: string, rowIds: string[]) => Promise<void>;

  // Actions - Cells
  updateCell: (
    projectPath: string,
    rowId: string,
    columnId: string,
    content: string,
  ) => Promise<void>;
  getCellContent: (rowId: string, columnId: string) => string;

  // UI Actions
  setExpandedCell: (cellKey: string | null) => void;
  setEditingCell: (cellKey: string | null) => void;
}

export const usePlotGridStore = create<PlotGridState>((set, get) => ({
  columns: [],
  rows: [],
  cells: [],
  isLoading: false,
  expandedCellKey: null,
  editingCellKey: null,

  loadPlotGrid: async (projectPath) => {
    set({ isLoading: true });
    try {
      const data = await invoke<PlotGridData>("load_plot_grid", {
        projectPath,
      });
      set({
        columns: data.columns,
        rows: data.rows,
        cells: data.cells,
        isLoading: false,
      });
    } catch (err) {
      console.error("Failed to load plot grid:", err);
      toastError(`Failed to load plot grid: ${errorMessage(err)}`);
      set({ isLoading: false });
    }
  },

  createColumn: async (projectPath, input) => {
    const column = await invoke<PlotGridColumn>("create_plot_grid_column", {
      projectPath,
      input,
    });
    set((state) => ({ columns: [...state.columns, column] }));
    return column;
  },

  updateColumn: async (projectPath, id, updates) => {
    await invoke("update_plot_grid_column", {
      projectPath,
      id,
      name: updates.name,
      columnType: updates.column_type,
      color: updates.color,
    });
    await get().loadPlotGrid(projectPath);
  },

  deleteColumn: async (projectPath, id) => {
    await invoke("delete_plot_grid_column", { projectPath, id });
    set((state) => ({
      columns: state.columns.filter((c) => c.id !== id),
      cells: state.cells.filter((c) => c.column_id !== id),
    }));
  },

  reorderColumns: async (projectPath, columnIds) => {
    await invoke("reorder_plot_grid_columns", { projectPath, columnIds });
    set((state) => ({
      columns: columnIds
        .map((id, index) => {
          const col = state.columns.find((c) => c.id === id);
          return col ? { ...col, sort_order: index } : null;
        })
        .filter((c): c is PlotGridColumn => c !== null),
    }));
  },

  createManualRow: async (projectPath, label) => {
    const row = await invoke<PlotGridRow>("create_manual_row", {
      projectPath,
      input: { label },
    });
    set((state) => ({ rows: [...state.rows, row] }));
    return row;
  },

  createChapterRow: async (projectPath, chapterFilename) => {
    const row = await invoke<PlotGridRow>("create_chapter_row", {
      projectPath,
      input: { chapter_filename: chapterFilename },
    });
    set((state) => ({ rows: [...state.rows, row] }));
    return row;
  },

  createSceneRow: async (projectPath, chapterFilename, sceneFilename) => {
    const row = await invoke<PlotGridRow>("create_scene_row", {
      projectPath,
      input: {
        chapter_filename: chapterFilename,
        scene_filename: sceneFilename,
      },
    });
    set((state) => ({ rows: [...state.rows, row] }));
    return row;
  },

  updateRow: async (projectPath, id, label) => {
    await invoke("update_plot_grid_row", { projectPath, id, label });
    set((state) => ({
      rows: state.rows.map((r) => (r.id === id ? { ...r, label } : r)),
    }));
  },

  deleteRow: async (projectPath, id) => {
    await invoke("delete_plot_grid_row", { projectPath, id });
    set((state) => ({
      rows: state.rows.filter((r) => r.id !== id),
      cells: state.cells.filter((c) => c.row_id !== id),
    }));
  },

  reorderRows: async (projectPath, rowIds) => {
    // Optimistic update - immediately update UI
    set((state) => {
      const newRows = rowIds
        .map((id, index) => {
          const row = state.rows.find((r) => r.id === id);
          return row ? { ...row, sort_order: index } : null;
        })
        .filter((r): r is PlotGridRow => r !== null);
      return { rows: newRows };
    });

    try {
      await invoke("reorder_plot_grid_rows", { projectPath, rowIds });
    } catch (err) {
      console.error("Reorder failed:", err);
      toastError(`Failed to reorder rows: ${errorMessage(err)}`);
      // Reload original data on failure
      const data = await invoke<PlotGridData>("load_plot_grid", {
        projectPath,
      });
      set({ columns: data.columns, rows: data.rows, cells: data.cells });
      throw err;
    }
  },

  updateCell: async (projectPath, rowId, columnId, content) => {
    const cell = await invoke<PlotGridCell>("update_plot_grid_cell", {
      projectPath,
      rowId,
      columnId,
      content,
    });
    set((state) => {
      const existingIndex = state.cells.findIndex(
        (c) => c.row_id === rowId && c.column_id === columnId,
      );
      if (existingIndex >= 0) {
        const newCells = [...state.cells];
        newCells[existingIndex] = cell;
        return { cells: newCells };
      }
      return { cells: [...state.cells, cell] };
    });
  },

  getCellContent: (rowId, columnId) => {
    const cell = get().cells.find(
      (c) => c.row_id === rowId && c.column_id === columnId,
    );
    return cell?.content ?? "";
  },

  setExpandedCell: (cellKey) => {
    set({ expandedCellKey: cellKey });
  },
  setEditingCell: (cellKey) => {
    set({ editingCellKey: cellKey });
  },
}));
