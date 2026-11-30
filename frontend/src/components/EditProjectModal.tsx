import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client.js';
import { useAuthStore } from '../stores/authStore.js';
import { X, Pencil, Trash2, AlertTriangle } from 'lucide-react';
import toast from 'react-hot-toast';
import { Project } from '../types/index.js';

interface EditProjectModalProps {
  project: Project;
  onClose: () => void;
}

export const EditProjectModal: React.FC<EditProjectModalProps> = ({ project, onClose }) => {
  const queryClient = useQueryClient();
  const { currentWorkspace } = useAuthStore();

  const [name, setName] = useState(project.name);
  const [description, setDescription] = useState(project.description ?? '');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteText, setDeleteText] = useState('');

  /* ── Actualizar proyecto ── */
  const updateMutation = useMutation({
    mutationFn: async () => {
      const res = await api.patch(`/projects/${project.id}`, {
        name: name.trim(),
        description: description.trim() || undefined,
      });
      return res.data.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects', currentWorkspace?.id] });
      toast.success('Proyecto actualizado');
      onClose();
    },
    onError: () => toast.error('Error al actualizar el proyecto'),
  });

  /* ── Eliminar proyecto ── */
  const deleteMutation = useMutation({
    mutationFn: async () => {
      await api.delete(`/projects/${project.id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects', currentWorkspace?.id] });
      toast.success('Proyecto eliminado');
      onClose();
    },
    onError: () => toast.error('Error al eliminar el proyecto'),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    updateMutation.mutate();
  };

  const handleDelete = () => {
    if (deleteText !== project.name) {
      toast.error('El nombre no coincide');
      return;
    }
    deleteMutation.mutate();
  };

  return (
    <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center z-50 p-4">
      <div className="bg-white dark:bg-[#0b1120] rounded-2xl w-full max-w-md border border-slate-200 dark:border-[#1a2947] shadow-2xl overflow-hidden animate-in fade-in zoom-in-95">

        {/* Header */}
        <div className="p-5 border-b border-slate-200 dark:border-[#1a2947] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Pencil className="w-4 h-4 text-blue-500" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Editar Proyecto</h2>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg text-slate-400 hover:text-slate-200 transition">
            <X className="w-5 h-5" />
          </button>
        </div>

        {!confirmDelete ? (
          /* ── Formulario edición ── */
          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            {/* Clave (solo lectura) */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Clave del Proyecto
              </label>
              <div className="px-3.5 py-2 rounded-lg text-xs bg-slate-100 dark:bg-[#070b14] border border-slate-200 dark:border-[#1a2947] text-slate-500 dark:text-slate-500 font-mono">
                {project.key}
                <span className="ml-2 text-[10px] text-slate-400">(no editable)</span>
              </div>
            </div>

            {/* Nombre */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Nombre del Proyecto *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3.5 py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#101a30] border border-slate-200 dark:border-[#1a2947] text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 transition"
              />
            </div>

            {/* Descripción */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Descripción
              </label>
              <textarea
                rows={3}
                placeholder="Objetivos y alcance del proyecto..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-3.5 py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#101a30] border border-slate-200 dark:border-[#1a2947] text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 transition resize-none"
              />
            </div>

            {/* Acciones */}
            <div className="flex items-center justify-between pt-3 border-t border-slate-200 dark:border-[#1a2947]">
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg text-red-500 hover:bg-red-500/10 transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Eliminar proyecto
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-semibold rounded-lg text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#101a30] transition"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={updateMutation.isPending || !name.trim()}
                  className="px-4 py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white rounded-lg shadow-sm transition disabled:opacity-50"
                >
                  {updateMutation.isPending ? 'Guardando...' : 'Guardar Cambios'}
                </button>
              </div>
            </div>
          </form>
        ) : (
          /* ── Confirmación eliminación ── */
          <div className="p-6 space-y-4">
            <div className="flex items-start gap-3 p-4 rounded-xl bg-red-500/10 border border-red-500/20">
              <AlertTriangle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
              <div className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                <p className="font-bold text-red-500 mb-1">Esta acción es irreversible.</p>
                Se eliminarán el proyecto, todos sus tableros, columnas y tareas permanentemente.
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                Escribe <span className="text-red-400 font-mono">"{project.name}"</span> para confirmar
              </label>
              <input
                type="text"
                placeholder={project.name}
                value={deleteText}
                onChange={(e) => setDeleteText(e.target.value)}
                className="w-full px-3.5 py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#101a30] border border-red-400/30 text-slate-900 dark:text-white focus:outline-none focus:border-red-500 transition"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => { setConfirmDelete(false); setDeleteText(''); }}
                className="flex-1 px-4 py-2 text-xs font-semibold rounded-lg text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#101a30] transition"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={deleteMutation.isPending || deleteText !== project.name}
                className="flex-1 px-4 py-2 text-xs font-semibold bg-red-600 hover:bg-red-500 text-white rounded-lg transition disabled:opacity-40"
              >
                {deleteMutation.isPending ? 'Eliminando...' : 'Eliminar definitivamente'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
