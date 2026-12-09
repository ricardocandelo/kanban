import React, { useState, useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client.js';
import { Board, BoardColumnPermissionUser, Column } from '../types/index.js';
import { ColumnFormModal } from './ColumnFormModal.js';
import { DeleteColumnModal } from './DeleteColumnModal.js';
import {
  X,
  Columns3,
  Shield,
  Plus,
  Pencil,
  Trash2,
  ArrowUp,
  ArrowDown,
  Search,
  CheckCircle2,
  Crown,
  Loader2,
  Lock,
} from 'lucide-react';
import toast from 'react-hot-toast';

interface ManageColumnsModalProps {
  board: Board;
  initialTab?: 'columns' | 'permissions';
  onClose: () => void;
}

export const ManageColumnsModal: React.FC<ManageColumnsModalProps> = ({
  board,
  initialTab = 'columns',
  onClose,
}) => {
  const queryClient = useQueryClient();
  const canManageColumns = Boolean(board.permissions?.canManageColumns);
  const canManagePermissions = Boolean(board.permissions?.canManageColumnPermissions);

  const [activeTab, setActiveTab] = useState<'columns' | 'permissions'>(
    initialTab === 'permissions' && canManagePermissions
      ? 'permissions'
      : canManageColumns
        ? 'columns'
        : 'permissions'
  );
  const [orderedColumns, setOrderedColumns] = useState<Column[]>(board.columns || []);
  const [creatingColumn, setCreatingColumn] = useState(false);
  const [editingColumn, setEditingColumn] = useState<Column | null>(null);
  const [deletingColumn, setDeletingColumn] = useState<Column | null>(null);
  const [userSearch, setUserSearch] = useState('');

  useEffect(() => {
    setOrderedColumns(board.columns || []);
  }, [board.columns]);

  const reorderMutation = useMutation({
    mutationFn: async (columnIds: string[]) => {
      const res = await api.put(`/boards/${board.id}/columns/reorder`, { columnIds });
      return res.data.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['board', board.id] });
      toast.success('Orden de columnas actualizado');
    },
    onError: (err: any) => {
      setOrderedColumns(board.columns || []);
      toast.error(err.response?.data?.message || 'Error al reordenar las columnas');
    },
  });

  const handleMove = (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= orderedColumns.length) return;
    const next = [...orderedColumns];
    const [item] = next.splice(index, 1);
    next.splice(targetIndex, 0, item);
    setOrderedColumns(next);
    reorderMutation.mutate(next.map((c) => c.id));
  };

  const { data: permissionsData, isLoading: loadingPermissions } = useQuery<{
    board: { id: string; name: string; createdById: string | null };
    users: BoardColumnPermissionUser[];
  }>({
    queryKey: ['board-column-permissions', board.id],
    queryFn: async () => {
      const res = await api.get(`/boards/${board.id}/column-permissions`);
      return res.data.data;
    },
    enabled: canManagePermissions && activeTab === 'permissions',
  });

  const togglePermissionMutation = useMutation({
    mutationFn: async ({
      userId,
      canManageColumns: allow,
    }: {
      userId: string;
      canManageColumns: boolean;
    }) => {
      const res = await api.put(`/boards/${board.id}/column-permissions/${userId}`, {
        canManageColumns: allow,
      });
      return res.data.data;
    },
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['board-column-permissions', board.id] });
      queryClient.invalidateQueries({ queryKey: ['board', board.id] });
      toast.success(
        vars.canManageColumns
          ? 'Permiso de gestión de columnas concedido'
          : 'Permiso de gestión de columnas revocado'
      );
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || 'No se pudo actualizar el permiso');
    },
  });

  const filteredUsers = (permissionsData?.users || []).filter((u) => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      `${u.firstName} ${u.lastName}`.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q)
    );
  });

  return (
    <>
      <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center z-50 p-4">
        <div className="bg-white dark:bg-[#0b1120] rounded-2xl w-full max-w-2xl max-h-[85vh] flex flex-col border border-slate-200 dark:border-[#1a2947] shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
          {/* Cabecera */}
          <div className="p-5 border-b border-slate-200 dark:border-[#1a2947] flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-blue-500/10 text-blue-500 flex items-center justify-center">
                <Columns3 className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Configuración del Tablero: {board.name}
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Administra las columnas, el orden del flujo y los permisos por tablero.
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

          {/* Tabs */}
          <div className="flex items-center px-6 border-b border-slate-200 dark:border-[#1a2947] bg-slate-50/50 dark:bg-[#0b1120] gap-2">
            {canManageColumns && (
              <button
                onClick={() => setActiveTab('columns')}
                className={`py-3 px-3 text-xs font-semibold flex items-center gap-1.5 border-b-2 transition cursor-pointer ${
                  activeTab === 'columns'
                    ? 'border-blue-600 dark:border-blue-500 text-blue-600 dark:text-blue-400'
                    : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                }`}
              >
                <Columns3 className="w-3.5 h-3.5" />
                Columnas ({orderedColumns.length})
              </button>
            )}
            {canManagePermissions && (
              <button
                onClick={() => setActiveTab('permissions')}
                className={`py-3 px-3 text-xs font-semibold flex items-center gap-1.5 border-b-2 transition cursor-pointer ${
                  activeTab === 'permissions'
                    ? 'border-blue-600 dark:border-blue-500 text-blue-600 dark:text-blue-400'
                    : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                }`}
              >
                <Shield className="w-3.5 h-3.5" />
                Permisos de columnas
              </button>
            )}
          </div>

          {/* Contenido */}
          <div className="flex-1 overflow-y-auto p-6">
            {activeTab === 'columns' && canManageColumns && (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Crea, edita, reorganiza o elimina las columnas de este tablero. Los cambios se
                    guardan automáticamente.
                  </p>
                  <button
                    onClick={() => setCreatingColumn(true)}
                    className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white shadow-xs flex items-center gap-1.5 shrink-0 transition cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Nueva columna
                  </button>
                </div>

                {orderedColumns.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-400 italic border-2 border-dashed border-slate-200 dark:border-[#1a2947] rounded-xl">
                    Este tablero aún no tiene columnas configuradas.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {orderedColumns.map((col, idx) => (
                      <div
                        key={col.id}
                        className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#101a30] border border-slate-200 dark:border-[#1a2947] flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className="w-3 h-3 rounded-full shrink-0"
                            style={{ backgroundColor: col.color || '#64748B' }}
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                {col.name}
                              </span>
                              {col.isDone && (
                                <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                                  <CheckCircle2 className="w-2.5 h-2.5" />
                                  Finalizado
                                </span>
                              )}
                              {col.wipLimit != null && (
                                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-[#16233d] text-slate-600 dark:text-slate-300">
                                  WIP máx: {col.wipLimit}
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] text-slate-400">
                              {col.tasks?.length || 0}{' '}
                              {(col.tasks?.length || 0) === 1 ? 'tarea' : 'tareas'}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            onClick={() => handleMove(idx, -1)}
                            disabled={idx === 0 || reorderMutation.isPending}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-[#16233d] disabled:opacity-30 transition cursor-pointer"
                            title="Mover arriba / izquierda"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleMove(idx, 1)}
                            disabled={
                              idx === orderedColumns.length - 1 || reorderMutation.isPending
                            }
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-[#16233d] disabled:opacity-30 transition cursor-pointer"
                            title="Mover abajo / derecha"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => setEditingColumn(col)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-blue-500 hover:bg-blue-500/10 transition cursor-pointer"
                            title="Editar columna"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => setDeletingColumn(col)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-500/10 transition cursor-pointer"
                            title="Eliminar columna"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'permissions' && canManagePermissions && (
              <div className="space-y-4">
                <div className="p-3.5 rounded-xl bg-blue-500/5 border border-blue-500/20 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  Por defecto, el <strong className="text-slate-900 dark:text-white">Administrador del sistema</strong> y el{' '}
                  <strong className="text-slate-900 dark:text-white">Creador del tablero</strong> pueden gestionar las columnas. Aquí puedes autorizar o revocar el acceso a otros usuarios específicamente para este tablero.
                </div>

                <div className="relative">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Buscar usuario por nombre o correo..."
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#101a30] border border-slate-200 dark:border-[#1a2947] text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                  />
                </div>

                {loadingPermissions ? (
                  <div className="py-10 flex items-center justify-center">
                    <Loader2 className="w-6 h-6 text-blue-500 animate-spin" />
                  </div>
                ) : filteredUsers.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-400 italic">
                    No se encontraron usuarios para este tablero.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {filteredUsers.map((u) => {
                      const isLockedRole = u.isBoardCreator || u.isSuperAdmin;
                      return (
                        <div
                          key={u.id}
                          className="p-3 rounded-xl bg-slate-50 dark:bg-[#101a30] border border-slate-200 dark:border-[#1a2947] flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            {u.avatarUrl ? (
                              <img
                                src={u.avatarUrl}
                                alt={u.firstName}
                                className="w-8 h-8 rounded-full object-cover border border-slate-300 dark:border-[#1a2947] shrink-0"
                              />
                            ) : (
                              <div className="w-8 h-8 rounded-full bg-blue-600 text-white font-bold flex items-center justify-center text-xs shrink-0">
                                {u.firstName.charAt(0)}
                                {u.lastName.charAt(0)}
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                  {u.firstName} {u.lastName}
                                </span>
                                {u.isBoardCreator && (
                                  <span className="inline-flex items-center gap-1 text-[9px] font-bold px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-600 dark:text-blue-400">
                                    <Crown className="w-2.5 h-2.5" />
                                    CREADOR
                                  </span>
                                )}
                                {u.isSuperAdmin && (
                                  <span className="inline-flex items-center gap-1 text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400">
                                    <Shield className="w-2.5 h-2.5" />
                                    ADMIN SISTEMA
                                  </span>
                                )}
                              </div>
                              <span className="text-[11px] text-slate-400 truncate block">
                                {u.email}
                              </span>
                            </div>
                          </div>

                          <div className="shrink-0">
                            {isLockedRole ? (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                                <Lock className="w-3 h-3" />
                                Por defecto
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={togglePermissionMutation.isPending}
                                onClick={() =>
                                  togglePermissionMutation.mutate({
                                    userId: u.id,
                                    canManageColumns: !u.hasExplicitPermission,
                                  })
                                }
                                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                                  u.hasExplicitPermission
                                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/25'
                                    : 'bg-white dark:bg-[#0b1120] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-[#1a2947] hover:border-blue-500/50'
                                }`}
                              >
                                {u.hasExplicitPermission ? 'Autorizado' : 'Sin permiso'}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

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
          allColumns={orderedColumns}
          onClose={() => setDeletingColumn(null)}
        />
      )}
    </>
  );
};
