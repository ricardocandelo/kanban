import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client.js';
import { Column } from '../types/index.js';
import { X, AlertTriangle, ArrowRightLeft, Trash2, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';

interface DeleteColumnModalProps {
  boardId: string;
  column: Column;
  allColumns: Column[];
  onClose: () => void;
}

export const DeleteColumnModal: React.FC<DeleteColumnModalProps> = ({
  boardId,
  column,
  allColumns,
  onClose,
}) => {
  const queryClient = useQueryClient();
  const otherColumns = allColumns.filter((c) => c.id !== column.id);
  const taskCount = column.tasks?.length || 0;

  const [taskAction, setTaskAction] = useState<'move' | 'delete'>(
    otherColumns.length > 0 ? 'move' : 'delete'
  );
  const [targetColumnId, setTargetColumnId] = useState<string>(otherColumns[0]?.id || '');
  const [confirmDeleteTasks, setConfirmDeleteTasks] = useState(false);

  const deleteMutation = useMutation({
    mutationFn: async () => {
      const payload =
        taskCount > 0
          ? {
              taskAction,
              targetColumnId: taskAction === 'move' ? targetColumnId : undefined,
            }
          : {};

      const res = await api.delete(`/columns/${column.id}`, {
        data: payload,
        params: payload,
      });
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['board', boardId] });
      toast.success(
        taskCount > 0 && taskAction === 'move'
          ? `Columna eliminada y ${taskCount} tarea(s) movida(s)`
          : 'Columna eliminada con éxito'
      );
      onClose();
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || 'No se pudo eliminar la columna');
    },
  });

  const isSubmitDisabled =
    deleteMutation.isPending ||
    (taskCount > 0 && taskAction === 'move' && !targetColumnId) ||
    (taskCount > 0 && taskAction === 'delete' && !confirmDeleteTasks);

  return (
    <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center z-50 p-4">
      <div className="bg-white dark:bg-[#0b1120] rounded-2xl w-full max-w-md border border-slate-200 dark:border-[#1a2947] shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="p-5 border-b border-slate-200 dark:border-[#1a2947] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-red-500/10 text-red-500 flex items-center justify-center">
              <Trash2 className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Eliminar Columna
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mt-0.5">
                <span
                  className="w-2 h-2 rounded-full inline-block"
                  style={{ backgroundColor: column.color || '#64748B' }}
                />
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {column.name}
                </span>
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {taskCount === 0 ? (
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#101a30] border border-slate-200 dark:border-[#1a2947] text-xs text-slate-600 dark:text-slate-300">
              Esta columna no tiene tareas activas. Puedes eliminarla de forma segura.
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-start gap-3 p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25">
                <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                  Esta columna contiene{' '}
                  <span className="font-bold">
                    {taskCount} {taskCount === 1 ? 'tarea' : 'tareas'}
                  </span>
                  . Elige qué deseas hacer con ellas antes de eliminar la columna.
                </p>
              </div>

              {otherColumns.length > 0 && (
                <label
                  className={`block p-3.5 rounded-xl border transition cursor-pointer ${
                    taskAction === 'move'
                      ? 'border-blue-500 bg-blue-500/5'
                      : 'border-slate-200 dark:border-[#1a2947] bg-slate-50 dark:bg-[#101a30]'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <input
                      type="radio"
                      name="taskAction"
                      checked={taskAction === 'move'}
                      onChange={() => setTaskAction('move')}
                      className="accent-blue-600 cursor-pointer"
                    />
                    <ArrowRightLeft className="w-3.5 h-3.5 text-blue-500" />
                    <span className="text-xs font-semibold text-slate-900 dark:text-white">
                      Mover tareas a otra columna
                    </span>
                  </div>

                  {taskAction === 'move' && (
                    <div className="mt-3 pl-6">
                      <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                        Columna de destino
                      </label>
                      <select
                        value={targetColumnId}
                        onChange={(e) => setTargetColumnId(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg text-xs bg-white dark:bg-[#0b1120] border border-slate-200 dark:border-[#1a2947] text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-500"
                      >
                        {otherColumns.map((col) => (
                          <option key={col.id} value={col.id}>
                            {col.name} ({col.tasks?.length || 0} tareas)
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </label>
              )}

              <label
                className={`block p-3.5 rounded-xl border transition cursor-pointer ${
                  taskAction === 'delete'
                    ? 'border-red-500 bg-red-500/5'
                    : 'border-slate-200 dark:border-[#1a2947] bg-slate-50 dark:bg-[#101a30]'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <input
                    type="radio"
                    name="taskAction"
                    checked={taskAction === 'delete'}
                    onChange={() => setTaskAction('delete')}
                    className="accent-red-600 cursor-pointer"
                  />
                  <Trash2 className="w-3.5 h-3.5 text-red-500" />
                  <span className="text-xs font-semibold text-red-600 dark:text-red-400">
                    Eliminar la columna junto con sus tareas
                  </span>
                </div>

                {taskAction === 'delete' && (
                  <div className="mt-3 pl-6">
                    <label className="flex items-start gap-2 text-[11px] text-red-600 dark:text-red-400 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={confirmDeleteTasks}
                        onChange={(e) => setConfirmDeleteTasks(e.target.checked)}
                        className="mt-0.5 accent-red-600 cursor-pointer"
                      />
                      <span>
                        Confirmo que deseo eliminar permanentemente las {taskCount} tarea(s) de esta
                        columna.
                      </span>
                    </label>
                  </div>
                )}
              </label>
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200 dark:border-[#1a2947]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold rounded-lg text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#101a30] transition cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => deleteMutation.mutate()}
              disabled={isSubmitDisabled}
              className="px-4 py-2 text-xs font-semibold bg-red-600 hover:bg-red-500 text-white rounded-lg shadow-sm transition disabled:opacity-40 flex items-center gap-1.5 cursor-pointer"
            >
              {deleteMutation.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Eliminar columna
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
