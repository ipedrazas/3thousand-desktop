import { useEffect, useState, useCallback } from 'react';
import { useProjectStore } from '../../stores/projectStore';
import { usePlotGridStore } from '../../stores/plotGridStore';
import { useViewStore } from '../../stores/viewStore';
import { GridCell } from './GridCell';
import { AddColumnModal } from './AddColumnModal';
import { AddRowModal } from './AddRowModal';
import { CellExpandModal } from './CellExpandModal';

export function PlotGrid() {
  const { project, chapters } = useProjectStore();
  const {
    columns,
    rows,
    isLoading,
    loadPlotGrid,
    syncChapterRows,
    deleteColumn,
    deleteRow,
    expandedCellKey,
    setExpandedCell,
  } = usePlotGridStore();
  const { showEditor } = useViewStore();

  const [showAddColumn, setShowAddColumn] = useState(false);
  const [showAddRow, setShowAddRow] = useState(false);
  const [editingColumnId, setEditingColumnId] = useState<string | null>(null);

  // Load grid data on mount
  useEffect(() => {
    if (project) {
      loadPlotGrid(project.path);
    }
  }, [project, loadPlotGrid]);

  // Sync chapter rows when chapters change
  useEffect(() => {
    if (project && chapters.length > 0) {
      const filenames = chapters.map((c) => c.filename);
      syncChapterRows(project.path, filenames);
    }
  }, [project, chapters, syncChapterRows]);

  // Sort by sort_order
  const sortedRows = [...rows].sort((a, b) => a.sort_order - b.sort_order);
  const sortedColumns = [...columns].sort((a, b) => a.sort_order - b.sort_order);

  // Get chapter title for a row
  const getRowLabel = useCallback(
    (row: (typeof rows)[0]) => {
      if (row.row_type === 'manual') {
        return row.label || 'Untitled';
      }
      // Find chapter by filename
      const chapter = chapters.find((c) => c.filename === row.chapter_filename);
      return chapter?.title || row.chapter_filename || 'Unknown Chapter';
    },
    [chapters]
  );

  const handleDeleteColumn = async (id: string) => {
    if (!project) return;
    if (!confirm('Delete this column? All cell content in this column will be lost.')) return;
    await deleteColumn(project.path, id);
  };

  const handleDeleteRow = async (id: string) => {
    if (!project) return;
    if (!confirm('Delete this row? All cell content in this row will be lost.')) return;
    await deleteRow(project.path, id);
  };

  if (isLoading) {
    return (
      <div className="flex-1 flex items-center justify-center bg-neutral-900">
        <span className="text-neutral-500">Loading plot grid...</span>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-neutral-900">
      {/* Header */}
      <div className="flex-shrink-0 flex items-center justify-between p-4 border-b border-neutral-800">
        <div className="flex items-center gap-3">
          <button
            onClick={showEditor}
            className="text-neutral-400 hover:text-neutral-200 transition-colors"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M15 19l-7-7 7-7"
              />
            </svg>
          </button>
          <h1 className="text-lg font-medium text-neutral-100">Plot Grid</h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowAddRow(true)}
            className="px-3 py-1.5 text-sm bg-neutral-800 hover:bg-neutral-700 text-neutral-300 rounded transition-colors"
          >
            + Row
          </button>
          <button
            onClick={() => setShowAddColumn(true)}
            className="px-3 py-1.5 text-sm bg-blue-600 hover:bg-blue-500 text-white rounded transition-colors"
          >
            + Column
          </button>
        </div>
      </div>

      {/* Grid container */}
      <div className="flex-1 overflow-auto p-4">
        {sortedColumns.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center">
            <div className="text-neutral-500 mb-4">
              <svg
                className="w-16 h-16 mx-auto mb-4 opacity-50"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.5}
                  d="M9 17V7m0 10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2h2a2 2 0 012 2m0 10a2 2 0 002 2h2a2 2 0 002-2M9 7a2 2 0 012-2h2a2 2 0 012 2m0 10V7m0 10a2 2 0 002 2h2a2 2 0 002-2V7a2 2 0 00-2-2h-2a2 2 0 00-2 2"
                />
              </svg>
              <p className="text-lg mb-2">No columns yet</p>
              <p className="text-sm text-neutral-600">
                Add columns to track plot lines, themes, character arcs, and more.
              </p>
            </div>
            <button
              onClick={() => setShowAddColumn(true)}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded transition-colors"
            >
              Add your first column
            </button>
          </div>
        ) : (
          <div className="min-w-max">
            <table className="w-full border-collapse">
              {/* Header row */}
              <thead>
                <tr>
                  {/* Row label column header */}
                  <th className="sticky left-0 z-10 bg-neutral-900 border border-neutral-700 p-2 text-left text-xs font-medium text-neutral-400 uppercase tracking-wide min-w-[150px]">
                    Scene / Chapter
                  </th>
                  {/* Data column headers */}
                  {sortedColumns.map((column) => (
                    <th
                      key={column.id}
                      className="border border-neutral-700 p-2 text-left min-w-[180px] max-w-[250px] group"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <div
                            className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                            style={{ backgroundColor: column.color }}
                          />
                          {editingColumnId === column.id ? (
                            <ColumnNameEditor
                              column={column}
                              onClose={() => setEditingColumnId(null)}
                            />
                          ) : (
                            <span
                              className="text-sm font-medium text-neutral-200 truncate cursor-pointer hover:text-white"
                              onDoubleClick={() => setEditingColumnId(column.id)}
                              title={column.name}
                            >
                              {column.name}
                            </span>
                          )}
                        </div>
                        <button
                          onClick={() => handleDeleteColumn(column.id)}
                          className="p-1 opacity-0 group-hover:opacity-100 text-neutral-500 hover:text-red-400 transition-all"
                          title="Delete column"
                        >
                          <svg
                            className="w-3.5 h-3.5"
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
                      <div className="text-[10px] text-neutral-500 mt-0.5">{column.column_type}</div>
                    </th>
                  ))}
                </tr>
              </thead>

              {/* Data rows */}
              <tbody>
                {sortedRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={sortedColumns.length + 1}
                      className="border border-neutral-700 p-8 text-center text-neutral-500"
                    >
                      No rows yet. Add chapters to your manuscript or create manual rows.
                    </td>
                  </tr>
                ) : (
                  sortedRows.map((row) => (
                    <tr key={row.id} className="group/row">
                      {/* Row label cell */}
                      <td className="sticky left-0 z-10 bg-neutral-900 border border-neutral-700 p-2 min-w-[150px]">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`text-xs px-1.5 py-0.5 rounded ${
                                row.row_type === 'chapter'
                                  ? 'bg-blue-900/50 text-blue-300'
                                  : 'bg-purple-900/50 text-purple-300'
                              }`}
                            >
                              {row.row_type === 'chapter' ? 'Ch' : 'M'}
                            </span>
                            <span className="text-sm text-neutral-200 truncate" title={getRowLabel(row)}>
                              {getRowLabel(row)}
                            </span>
                          </div>
                          {row.row_type === 'manual' && (
                            <button
                              onClick={() => handleDeleteRow(row.id)}
                              className="p-1 opacity-0 group-hover/row:opacity-100 text-neutral-500 hover:text-red-400 transition-all"
                              title="Delete row"
                            >
                              <svg
                                className="w-3.5 h-3.5"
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
                          )}
                        </div>
                      </td>
                      {/* Data cells */}
                      {sortedColumns.map((column) => (
                        <GridCell key={`${row.id}-${column.id}`} rowId={row.id} columnId={column.id} />
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modals */}
      {showAddColumn && <AddColumnModal onClose={() => setShowAddColumn(false)} />}
      {showAddRow && <AddRowModal onClose={() => setShowAddRow(false)} />}
      {expandedCellKey && (
        <CellExpandModal cellKey={expandedCellKey} onClose={() => setExpandedCell(null)} />
      )}
    </div>
  );
}

// Inline column name editor
function ColumnNameEditor({
  column,
  onClose,
}: {
  column: { id: string; name: string };
  onClose: () => void;
}) {
  const { project } = useProjectStore();
  const { updateColumn } = usePlotGridStore();
  const [name, setName] = useState(column.name);

  const handleSave = async () => {
    if (!project || !name.trim()) {
      onClose();
      return;
    }
    await updateColumn(project.path, column.id, { name: name.trim() });
    onClose();
  };

  return (
    <input
      type="text"
      value={name}
      onChange={(e) => setName(e.target.value)}
      onBlur={handleSave}
      onKeyDown={(e) => {
        if (e.key === 'Enter') handleSave();
        if (e.key === 'Escape') onClose();
      }}
      className="bg-neutral-800 border border-neutral-600 rounded px-1 py-0.5 text-sm text-neutral-200 w-full focus:outline-none focus:border-blue-500"
      autoFocus
    />
  );
}
