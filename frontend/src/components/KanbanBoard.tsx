import React, { useState, useEffect, useRef } from 'react';
import {
  DndContext,
  DragOverlay,
  closestCorners,
  closestCenter,
  pointerWithin,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragStartEvent,
  DragEndEvent,
  DragOverEvent,
  CollisionDetection,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  arrayMove,
  horizontalListSortingStrategy,
} from '@dnd-kit/sortable';
import { Board, Column, Task } from '../types/index.js';
import { KanbanColumn } from './KanbanColumn.js';
import { KanbanCard } from './KanbanCard.js';
import { ColumnFormModal } from './ColumnFormModal.js';
import { DeleteColumnModal } from './DeleteColumnModal.js';
import { api } from '../api/client.js';
import { useQueryClient } from '@tanstack/react-query';
import { useBoardStore } from '../stores/boardStore.js';
import { Plus } from 'lucide-react';
import toast from 'react-hot-toast';

interface KanbanBoardProps {
  board: Board;
}

export const KanbanBoard: React.FC<KanbanBoardProps> = ({ board }) => {
  const queryClient = useQueryClient();
  const { searchQuery, priorityFilter } = useBoardStore();
  const canManageColumns = Boolean(board.permissions?.canManageColumns);

  const [columns, setColumns] = useState<Column[]>(board.columns || []);
  const [activeTask, setActiveTask] = useState<Task | null>(null);
  const [activeColumn, setActiveColumn] = useState<Column | null>(null);
  const [creatingColumn, setCreatingColumn] = useState(false);
  const [editingColumn, setEditingColumn] = useState<Column | null>(null);
  const [deletingColumn, setDeletingColumn] = useState<Column | null>(null);

  const originalColumnsRef = useRef<Column[]>(board.columns || []);
  const isDraggingRef = useRef(false);

  useEffect(() => {
    if (!isDraggingRef.current && board.columns) {
      setColumns(board.columns);
      originalColumnsRef.current = board.columns;
    }
  }, [board.columns]);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 4,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const collisionDetectionStrategy: CollisionDetection = (args) => {
    if (args.active.data.current?.type === 'Column') {
      const columnContainers = args.droppableContainers.filter(
        (container) => container.data.current?.type === 'Column'
      );
      return closestCenter({
        ...args,
        droppableContainers: columnContainers,
      });
    }

    const pointerCollisions = pointerWithin(args);
    if (pointerCollisions.length > 0) {
      return pointerCollisions;
    }
    return closestCorners(args);
  };

  const persistColumnOrder = (nextColumns: Column[], rollbackColumns: Column[]) => {
    queryClient.setQueryData(['board', board.id], (old: Board | undefined) => {
      if (!old) return old;
      return { ...old, columns: nextColumns };
    });

    api
      .put(`/boards/${board.id}/columns/reorder`, {
        columnIds: nextColumns.map((c) => c.id),
      })
      .then(() => {
        queryClient.invalidateQueries({ queryKey: ['board', board.id] });
      })
      .catch((error) => {
        console.error('Error al reordenar columnas:', error);
        toast.error(error.response?.data?.message || 'No se pudo guardar el orden de columnas');
        setColumns(rollbackColumns);
        queryClient.invalidateQueries({ queryKey: ['board', board.id] });
      });
  };

  const handleMoveColumnByStep = (columnId: string, direction: -1 | 1) => {
    const index = columns.findIndex((c) => c.id === columnId);
    const targetIndex = index + direction;
    if (index === -1 || targetIndex < 0 || targetIndex >= columns.length) return;

    const previous = columns;
    const reordered = arrayMove(columns, index, targetIndex);
    setColumns(reordered);
    persistColumnOrder(reordered, previous);
  };

  const handleDragStart = (event: DragStartEvent) => {
    isDraggingRef.current = true;
    originalColumnsRef.current = columns;

    if (event.active.data.current?.type === 'Column') {
      setActiveColumn(event.active.data.current.column);
      setActiveTask(null);
      return;
    }

    if (event.active.data.current?.type === 'Task') {
      setActiveTask(event.active.data.current.task);
      setActiveColumn(null);
    }
  };

  const handleDragOver = (event: DragOverEvent) => {
    if (event.active.data.current?.type === 'Column') return;

    const { active, over } = event;
    if (!over) return;

    const activeId = active.id as string;
    const overId = over.id as string;

    if (activeId === overId) return;

    const activeCol = columns.find((col) => col.tasks.some((t) => t.id === activeId));
    const overCol =
      columns.find((col) => col.id === overId) ||
      columns.find((col) => col.tasks.some((t) => t.id === overId));

    if (!activeCol || !overCol) return;

    if (activeCol.id !== overCol.id) {
      setColumns((prevCols) => {
        const sourceCol = prevCols.find((c) => c.id === activeCol.id);
        const destCol = prevCols.find((c) => c.id === overCol.id);
        if (!sourceCol || !destCol) return prevCols;

        const activeTaskIndex = sourceCol.tasks.findIndex((t) => t.id === activeId);
        if (activeTaskIndex === -1) return prevCols;

        const taskToMove = sourceCol.tasks[activeTaskIndex];

        const overTaskIndex = destCol.tasks.findIndex((t) => t.id === overId);
        let newIndex: number;

        if (overTaskIndex >= 0) {
          const isBelowOverItem =
            event.active.rect.current.translated &&
            event.active.rect.current.translated.top >
              over.rect.top + over.rect.height / 2;
          const modifier = isBelowOverItem ? 1 : 0;
          newIndex = overTaskIndex + modifier;
        } else {
          newIndex = destCol.tasks.length;
        }

        const newSourceTasks = sourceCol.tasks.filter((t) => t.id !== activeId);
        const newDestTasks = [...destCol.tasks];
        newDestTasks.splice(newIndex, 0, {
          ...taskToMove,
          columnId: destCol.id,
        });

        return prevCols.map((c) => {
          if (c.id === sourceCol.id) return { ...c, tasks: newSourceTasks };
          if (c.id === destCol.id) return { ...c, tasks: newDestTasks };
          return c;
        });
      });
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    isDraggingRef.current = false;

    const draggedColumn = activeColumn;
    const draggedTask = activeTask;
    setActiveColumn(null);
    setActiveTask(null);

    const { over } = event;
    if (!over) {
      setColumns(originalColumnsRef.current);
      return;
    }

    const overId = over.id as string;

    // Reordenamiento de columnas
    if (event.active.data.current?.type === 'Column' || draggedColumn) {
      const activeColId = draggedColumn?.id || (event.active.id as string);
      const targetCol =
        columns.find((c) => c.id === overId) ||
        columns.find((c) => c.tasks.some((t) => t.id === overId));

      if (!targetCol || targetCol.id === activeColId) {
        return;
      }

      const oldIndex = columns.findIndex((c) => c.id === activeColId);
      const newIndex = columns.findIndex((c) => c.id === targetCol.id);
      if (oldIndex === -1 || newIndex === -1 || oldIndex === newIndex) return;

      const reordered = arrayMove(columns, oldIndex, newIndex);
      setColumns(reordered);
      persistColumnOrder(reordered, originalColumnsRef.current);
      return;
    }

    // Movimiento de tareas
    const activeId = draggedTask?.id || (event.active.id as string);

    let currentColumn = columns.find((col) => col.tasks.some((t) => t.id === activeId));
    if (!currentColumn) {
      currentColumn = columns.find((col) => col.id === overId);
    }

    if (!currentColumn) {
      setColumns(originalColumnsRef.current);
      return;
    }

    const activeTaskIndex = currentColumn.tasks.findIndex((t) => t.id === activeId);
    const overTaskIndex = currentColumn.tasks.findIndex((t) => t.id === overId);

    let finalTasks = currentColumn.tasks;
    if (activeTaskIndex !== -1 && overTaskIndex !== -1 && activeTaskIndex !== overTaskIndex) {
      finalTasks = arrayMove(currentColumn.tasks, activeTaskIndex, overTaskIndex);
      setColumns((prev) =>
        prev.map((col) => (col.id === currentColumn?.id ? { ...col, tasks: finalTasks } : col))
      );
    }

    const finalIndex = finalTasks.findIndex((t) => t.id === activeId);
    const prevTask = finalIndex > 0 ? finalTasks[finalIndex - 1] : null;
    const nextTask = finalIndex < finalTasks.length - 1 ? finalTasks[finalIndex + 1] : null;

    const prevPos = prevTask ? prevTask.position : null;
    const nextPos = nextTask ? nextTask.position : null;
    const targetColumnId = currentColumn.id;

    queryClient.setQueryData(['board', board.id], (old: Board | undefined) => {
      if (!old) return old;
      return {
        ...old,
        columns,
      };
    });

    api
      .post(`/tasks/${activeId}/move`, {
        targetColumnId,
        prevPos,
        nextPos,
      })
      .then((res) => {
        const updatedTask = res.data.data;
        if (updatedTask) {
          setColumns((prevCols) =>
            prevCols.map((c) => {
              if (c.id === targetColumnId) {
                return {
                  ...c,
                  tasks: c.tasks.map((t) =>
                    t.id === activeId ? { ...t, position: updatedTask.position } : t
                  ),
                };
              }
              return c;
            })
          );
        }
      })
      .catch((error) => {
        console.error('Error al persistir movimiento:', error);
        toast.error('No se pudo guardar la nueva posición');
        setColumns(originalColumnsRef.current);
        queryClient.invalidateQueries({ queryKey: ['board', board.id] });
      });
  };

  const columnIds = columns.map((c) => c.id);

  return (
    <>
      <DndContext
        sensors={sensors}
        collisionDetection={collisionDetectionStrategy}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
      >
        <div className="flex-1 overflow-x-auto p-3 sm:p-6 flex gap-3 sm:gap-4 items-start h-full bg-[#f8fafc] dark:bg-[#060911] transition-colors snap-x snap-mandatory scroll-smooth">
          <SortableContext items={columnIds} strategy={horizontalListSortingStrategy}>
            {columns.map((col, idx) => {
              const filteredTasks = col.tasks.filter((t) => {
                const matchesQuery =
                  !searchQuery ||
                  t.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                  t.description?.toLowerCase().includes(searchQuery.toLowerCase());
                const matchesPriority =
                  priorityFilter === 'ALL' || t.priority === priorityFilter;
                return matchesQuery && matchesPriority;
              });

              return (
                <KanbanColumn
                  key={col.id}
                  column={col}
                  tasks={filteredTasks}
                  canManageColumns={canManageColumns}
                  isFirst={idx === 0}
                  isLast={idx === columns.length - 1}
                  onEditColumn={(c) => setEditingColumn(c)}
                  onDeleteColumn={(c) => setDeletingColumn(c)}
                  onMoveColumn={handleMoveColumnByStep}
                />
              );
            })}
          </SortableContext>

          {canManageColumns && (
            <button
              type="button"
              onClick={() => setCreatingColumn(true)}
              className="w-[85vw] max-w-[310px] sm:w-[270px] shrink-0 snap-start py-4 px-4 rounded-2xl border-2 border-dashed border-slate-300/80 dark:border-[#1a2947] hover:border-blue-500/60 dark:hover:border-blue-500/50 bg-slate-100/40 dark:bg-[#0b1120]/50 hover:bg-blue-500/5 text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 flex items-center justify-center gap-2 text-xs font-semibold transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Nueva columna
            </button>
          )}
        </div>

        <DragOverlay dropAnimation={{ duration: 150, easing: 'cubic-bezier(0.18, 0.67, 0.6, 1.22)' }}>
          {activeTask ? (
            <div className="rotate-1 scale-102 shadow-2xl opacity-95 pointer-events-none w-[286px]">
              <KanbanCard task={activeTask} />
            </div>
          ) : activeColumn ? (
            <div className="opacity-95 pointer-events-none">
              <KanbanColumn
                column={activeColumn}
                tasks={activeColumn.tasks || []}
                isOverlay
              />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      {creatingColumn && (
        <ColumnFormModal boardId={board.id} onClose={() => setCreatingColumn(false)} />
      )}

      {editingColumn && (
        <ColumnFormModal
          boardId={board.id}
          column={editingColumn}
          onClose={() => setEditingColumn(null)}
        />
      )}

      {deletingColumn && (
        <DeleteColumnModal
          boardId={board.id}
          column={deletingColumn}
          allColumns={columns}
          onClose={() => setDeletingColumn(null)}
        />
      )}
    </>
  );
};
