import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client.js';
import { Column } from '../types/index.js';
import { X, Columns3, CheckCircle2, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';

const PRESET_COLORS = [
  '#64748B',
  '#3B82F6',
  '#10B981',
  '#F59E0B',
  '#EC4899',
  '#8B5CF6',
  '#EF4444',
  '#06B6D4',
];

interface ColumnFormModalProps {
  boardId: string;
  column?: Column | null;
  onClose: () => void;
}

export const ColumnFormModal: React.FC<ColumnFormModalProps> = ({
  boardId,
  column,
  onClose,
}) => {
  const isEditing = Boolean(column);
  const queryClient = useQueryClient();

  const [name, setName] = useState(column?.name ?? '');
  const [color, setColor] = useState(column?.color ?? '#3B82F6');
  const [wipLimit, setWipLimit] = useState<string>(
    column?.wipLimit != null ? String(column.wipLimit) : ''
  );
  const [isDone, setIsDone] = useState<boolean>(column?.isDone ?? false);

  const mutation = useMutation({
    mutationFn: async () => {
      const parsedWip = wipLimit.trim() === '' ? null : Number(wipLimit);
      if (parsedWip !== null && (!Number.isInteger(parsedWip) || parsedWip <= 0)) {
        throw new Error('El límite WIP debe ser un número entero mayor a 0');
      }

      if (isEditing && column) {
        const res = await api.patch(`/columns/${column.id}`, {
          name: name.trim(),
          color,
          wipLimit: parsedWip,
          isDone,
        });
        return res.data.data;
      }

      const res = await api.post(`/boards/${boardId}/columns`, {
        name: name.trim(),
        color,
        wipLimit: parsedWip,
        isDone,
      });
      return res.data.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['board', boardId] });
      toast.success(isEditing ? 'Columna actualizada' : 'Columna creada');
      onClose();
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || err.message || 'Error al guardar la columna');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    mutation.mutate();
  };

  return (
    <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center z-50 p-4">
      <div className="bg-white dark:bg-[#0b1120] rounded-2xl w-full max-w-md border border-slate-200 dark:border-[#1a2947] shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="p-5 border-b border-slate-200 dark:border-[#1a2947] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-500/10 text-blue-500 flex items-center justify-center">
              <Columns3 className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                {isEditing ? 'Editar Columna' : 'Nueva Columna'}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Configura el nombre, color y reglas de esta sección.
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

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Nombre de la columna *
            </label>
            <input
              type="text"
              required
              autoFocus
              maxLength={80}
              placeholder="Ej: En Revisión QA"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#101a30] border border-slate-200 dark:border-[#1a2947] text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 transition"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
              Color identificador
            </label>
            <div className="flex items-center gap-2 flex-wrap">
              {PRESET_COLORS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setColor(preset)}
                  className={`w-7 h-7 rounded-full transition cursor-pointer flex items-center justify-center border-2 ${
                    color.toLowerCase() === preset.toLowerCase()
                      ? 'border-slate-900 dark:border-white scale-110 shadow-sm'
                      : 'border-transparent hover:scale-105'
                  }`}
                  style={{ backgroundColor: preset }}
                  aria-label={`Color ${preset}`}
                />
              ))}
              <label className="flex items-center gap-1.5 ml-1 px-2 py-1 rounded-lg border border-slate-200 dark:border-[#1a2947] bg-slate-50 dark:bg-[#101a30] cursor-pointer text-[11px] text-slate-600 dark:text-slate-300">
                <input
                  type="color"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="w-4 h-4 rounded border-0 bg-transparent p-0 cursor-pointer"
                />
                <span className="font-mono">{color.toUpperCase()}</span>
              </label>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Límite WIP (máximo de tareas)
            </label>
            <input
              type="number"
              min={1}
              step={1}
              placeholder="Sin límite"
              value={wipLimit}
              onChange={(e) => setWipLimit(e.target.value)}
              className="w-full px-3.5 py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#101a30] border border-slate-200 dark:border-[#1a2947] text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 transition"
            />
            <p className="text-[11px] text-slate-400 mt-1">
              Déjalo vacío si no deseas restringir la cantidad de tareas en esta columna.
            </p>
          </div>

          <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-[#101a30] border border-slate-200 dark:border-[#1a2947] cursor-pointer">
            <input
              type="checkbox"
              checked={isDone}
              onChange={(e) => setIsDone(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-emerald-500 rounded cursor-pointer"
            />
            <div>
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                Columna de finalización
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Indica que las tareas ubicadas aquí representan trabajo terminado.
              </p>
            </div>
          </label>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200 dark:border-[#1a2947]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold rounded-lg text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#101a30] transition cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={mutation.isPending || !name.trim()}
              className="px-4 py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white rounded-lg shadow-sm transition disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
            >
              {mutation.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {isEditing ? 'Guardar cambios' : 'Crear columna'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
