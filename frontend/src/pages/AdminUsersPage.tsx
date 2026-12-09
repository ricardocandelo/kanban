import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client.js';
import { useAuthStore } from '../stores/authStore.js';
import { useNavigate } from 'react-router-dom';
import {
  Users, Shield, Search, UserPlus, UserX, UserCheck,
  KeyRound, Trash2, Eye, EyeOff, AlertTriangle, ChevronDown,
  CheckCircle2, XCircle, Loader2, RefreshCw, X,
} from 'lucide-react';
import toast from 'react-hot-toast';

interface UserRow {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  avatarUrl?: string | null;
  isActive: boolean;
  isSuperAdmin: boolean;
  createdAt?: string;
  workspaces?: Array<{ workspaceId: string; role: string }>;
}

// ── Componentes auxiliares ────────────────────────────────────────────────────
const Badge: React.FC<{ active: boolean }> = ({ active }) => (
  <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border ${
    active
      ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
      : 'bg-red-500/10 text-red-500 dark:text-red-400 border-red-500/20'
  }`}>
    {active ? <CheckCircle2 className="w-2.5 h-2.5" /> : <XCircle className="w-2.5 h-2.5" />}
    {active ? 'Activo' : 'Inactivo'}
  </span>
);

const Avatar: React.FC<{ user: UserRow; size?: string }> = ({ user, size = 'w-9 h-9' }) => (
  user.avatarUrl
    ? <img src={user.avatarUrl} alt={user.firstName} className={`${size} rounded-full object-cover border border-slate-200 dark:border-[#1a2947] shrink-0`} />
    : <div className={`${size} rounded-full bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 flex items-center justify-center text-xs font-bold shrink-0 border border-blue-200 dark:border-blue-800/50`}>
        {user.firstName[0]}{user.lastName[0]}
      </div>
);

// ── Modal: Resetear contraseña ────────────────────────────────────────────────
const ResetPasswordModal: React.FC<{
  user: UserRow;
  onClose: () => void;
  onConfirm: (pw: string) => void;
  loading: boolean;
}> = ({ user, onClose, onConfirm, loading }) => {
  const [pw, setPw] = useState('');
  const [show, setShow] = useState(false);

  return (
    <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-white dark:bg-[#0b1120] border border-slate-200 dark:border-[#1a2947] rounded-2xl p-6 w-full max-w-sm shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-blue-500" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Restablecer contraseña</h3>
          </div>
          <button onClick={onClose} className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"><X className="w-4 h-4" /></button>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
          Nueva contraseña para <span className="font-semibold text-slate-700 dark:text-slate-200">{user.firstName} {user.lastName}</span>
        </p>
        <div className="relative mb-4">
          <input
            type={show ? 'text' : 'password'}
            value={pw}
            onChange={e => setPw(e.target.value)}
            placeholder="Mínimo 6 caracteres"
            className="w-full px-3 pr-10 py-2.5 rounded-lg text-xs bg-slate-50 dark:bg-[#101a30] border border-slate-200 dark:border-[#1a2947] text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
          />
          <button type="button" onClick={() => setShow(v => !v)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
            {show ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          </button>
        </div>
        <div className="flex gap-2 justify-end">
          <button onClick={onClose} className="px-4 py-2 text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg transition">Cancelar</button>
          <button
            onClick={() => pw.length >= 6 && onConfirm(pw)}
            disabled={pw.length < 6 || loading}
            className="px-4 py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white rounded-lg disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
          >
            {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Cambiar contraseña
          </button>
        </div>
      </div>
    </div>
  );
};

// ── Modal: Confirm delete ─────────────────────────────────────────────────────
const DeleteModal: React.FC<{
  user: UserRow;
  onClose: () => void;
  onConfirm: () => void;
  loading: boolean;
}> = ({ user, onClose, onConfirm, loading }) => (
  <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
    <div className="bg-white dark:bg-[#0b1120] border border-slate-200 dark:border-[#1a2947] rounded-2xl p-6 w-full max-w-sm shadow-2xl">
      <div className="flex items-center gap-3 mb-4">
        <div className="w-10 h-10 rounded-full bg-red-500/10 flex items-center justify-center shrink-0">
          <AlertTriangle className="w-5 h-5 text-red-500" />
        </div>
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">Eliminar usuario</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">Esta acción no se puede deshacer.</p>
        </div>
      </div>
      <p className="text-xs text-slate-600 dark:text-slate-300 mb-5">
        ¿Confirmas eliminar permanentemente a <span className="font-bold text-slate-900 dark:text-white">{user.firstName} {user.lastName}</span> ({user.email})?
      </p>
      <div className="flex gap-2 justify-end">
        <button onClick={onClose} className="px-4 py-2 text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg transition">Cancelar</button>
        <button
          onClick={onConfirm}
          disabled={loading}
          className="px-4 py-2 text-xs font-semibold bg-red-600 hover:bg-red-500 text-white rounded-lg disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
        >
          {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          Eliminar
        </button>
      </div>
    </div>
  </div>
);

// ── Página principal ──────────────────────────────────────────────────────────
export const AdminUsersPage: React.FC = () => {
  const { user: currentUser } = useAuthStore();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'active' | 'inactive' | 'superadmin'>('all');
  const [pwdUser, setPwdUser] = useState<UserRow | null>(null);
  const [deleteUser, setDeleteUser] = useState<UserRow | null>(null);

  // Crear usuario
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ firstName: '', lastName: '', email: '', password: '', isSuperAdmin: false });
  const [showPw, setShowPw] = useState(false);

  if (!currentUser) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="w-7 h-7 text-blue-500 animate-spin" />
      </div>
    );
  }

  if (!currentUser.isSuperAdmin) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-4 text-center p-8">
        <Shield className="w-10 h-10 text-red-400" />
        <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">Acceso restringido</p>
        <button onClick={() => navigate('/dashboard')} className="text-xs text-blue-500 hover:underline">Volver al panel</button>
      </div>
    );
  }

  // ── Queries ─────────────────────────────────────────────────────────────────
  const { data: users = [], isLoading, refetch, isFetching } = useQuery<UserRow[]>({
    queryKey: ['admin-users', search],
    queryFn: async () => {
      const res = await api.get('/users', { params: { q: search || undefined } });
      return res.data.data;
    },
  });

  const filtered = users.filter(u => {
    if (filter === 'active') return u.isActive;
    if (filter === 'inactive') return !u.isActive;
    if (filter === 'superadmin') return u.isSuperAdmin;
    return true;
  });

  // ── Mutations ────────────────────────────────────────────────────────────────
  const toggleStatus = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      api.patch(`/users/${id}/status`, { isActive }),
    onSuccess: (_, v) => {
      qc.invalidateQueries({ queryKey: ['admin-users'] });
      toast.success(v.isActive ? 'Usuario activado' : 'Usuario desactivado');
    },
    onError: (e: any) => toast.error(e.response?.data?.message || 'Error'),
  });

  const resetPwd = useMutation({
    mutationFn: ({ id, pw }: { id: string; pw: string }) =>
      api.post(`/users/${id}/reset-password`, { newPassword: pw }),
    onSuccess: () => { toast.success('Contraseña actualizada'); setPwdUser(null); },
    onError: (e: any) => toast.error(e.response?.data?.message || 'Error'),
  });

  const deleteUserMut = useMutation({
    mutationFn: (id: string) => api.delete(`/users/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-users'] });
      qc.invalidateQueries({ queryKey: ['admin-analytics'] });
      toast.success('Usuario eliminado');
      setDeleteUser(null);
    },
    onError: (e: any) => toast.error(e.response?.data?.message || 'Error al eliminar'),
  });

  const createUser = useMutation({
    mutationFn: () => api.post('/users', { ...form, role: 'MEMBER' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-users'] });
      qc.invalidateQueries({ queryKey: ['admin-analytics'] });
      toast.success('Usuario creado');
      setShowCreate(false);
      setForm({ firstName: '', lastName: '', email: '', password: '', isSuperAdmin: false });
    },
    onError: (e: any) => toast.error(e.response?.data?.message || 'Error'),
  });

  const toggleSuperAdmin = useMutation({
    mutationFn: ({ id, isSuperAdmin }: { id: string; isSuperAdmin: boolean }) =>
      api.patch(`/users/${id}`, { isSuperAdmin }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin-users'] }); toast.success('Permisos actualizados'); },
    onError: (e: any) => toast.error(e.response?.data?.message || 'Error'),
  });

  // ── Stats rápidas ──────────────────────────────────────────────────────────
  const stats = {
    total: users.length,
    active: users.filter(u => u.isActive).length,
    inactive: users.filter(u => !u.isActive).length,
    admins: users.filter(u => u.isSuperAdmin).length,
  };

  return (
    <div className="flex-1 overflow-y-auto w-full">
      <div className="p-5 md:p-7 max-w-7xl mx-auto space-y-6 pb-16">
        {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Users className="w-5 h-5 text-blue-500" />
            Gestión de Usuarios
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Administra cuentas, permisos y accesos del sistema
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => refetch()}
            className={`p-2 rounded-lg border border-slate-200 dark:border-[#1a2947] text-slate-500 hover:text-slate-800 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-[#101a30] transition ${isFetching ? 'animate-spin' : ''}`}
            title="Refrescar"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <button
            onClick={() => setShowCreate(v => !v)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold shadow-md shadow-blue-500/20 transition cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            Nuevo usuario
          </button>
        </div>
      </div>

      {/* Stats rápidas */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: 'Total', value: stats.total, key: 'all', color: 'text-blue-500' },
          { label: 'Activos', value: stats.active, key: 'active', color: 'text-emerald-500' },
          { label: 'Inactivos', value: stats.inactive, key: 'inactive', color: 'text-red-500' },
          { label: 'Super Admin', value: stats.admins, key: 'superadmin', color: 'text-amber-500' },
        ].map(s => (
          <button
            key={s.key}
            onClick={() => setFilter(s.key as any)}
            className={`text-left p-3.5 rounded-xl border transition cursor-pointer ${
              filter === s.key
                ? 'bg-blue-50 dark:bg-blue-950/30 border-blue-500/30'
                : 'bg-white dark:bg-[#0b1120] border-slate-200 dark:border-[#1a2947] hover:border-slate-300 dark:hover:border-slate-600'
            }`}
          >
            <p className="text-xs text-slate-500 dark:text-slate-400">{s.label}</p>
            <p className={`text-2xl font-bold mt-0.5 ${s.color}`}>{s.value}</p>
          </button>
        ))}
      </div>

      {/* Formulario crear usuario */}
      {showCreate && (
        <div className="bg-white dark:bg-[#0b1120] border border-blue-500/30 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400">Registrar nuevo usuario</h2>
            <button onClick={() => setShowCreate(false)} className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-white"><X className="w-4 h-4" /></button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[
              { key: 'firstName', label: 'Nombre *', placeholder: 'Carlos' },
              { key: 'lastName', label: 'Apellido *', placeholder: 'Pérez' },
              { key: 'email', label: 'Correo *', placeholder: 'carlos@empresa.com', type: 'email' },
            ].map(f => (
              <div key={f.key}>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">{f.label}</label>
                <input
                  type={f.type || 'text'}
                  required
                  placeholder={f.placeholder}
                  value={(form as any)[f.key]}
                  onChange={e => setForm(p => ({ ...p, [f.key]: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#101a30] border border-slate-200 dark:border-[#1a2947] text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                />
              </div>
            ))}
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">Contraseña *</label>
              <div className="relative">
                <input
                  type={showPw ? 'text' : 'password'}
                  required
                  minLength={6}
                  placeholder="Mín. 6 caracteres"
                  value={form.password}
                  onChange={e => setForm(p => ({ ...p, password: e.target.value }))}
                  className="w-full px-3 pr-9 py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#101a30] border border-slate-200 dark:border-[#1a2947] text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                />
                <button type="button" onClick={() => setShowPw(v => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
                  {showPw ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          </div>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={form.isSuperAdmin}
              onChange={e => setForm(p => ({ ...p, isSuperAdmin: e.target.checked }))}
              className="w-4 h-4 accent-amber-500"
            />
            <span className="text-xs font-semibold text-amber-600 dark:text-amber-400">Asignar permisos de Super Admin</span>
          </label>
          <div className="flex justify-end gap-2">
            <button onClick={() => setShowCreate(false)} className="px-4 py-2 text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg">Cancelar</button>
            <button
              onClick={() => createUser.mutate()}
              disabled={createUser.isPending || !form.firstName || !form.lastName || !form.email || form.password.length < 6}
              className="px-4 py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white rounded-lg disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
            >
              {createUser.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Crear usuario
            </button>
          </div>
        </div>
      )}

      {/* Búsqueda */}
      <div className="relative max-w-sm">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          placeholder="Buscar por nombre o correo..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="w-full pl-9 pr-3 py-2.5 rounded-lg text-xs bg-white dark:bg-[#0b1120] border border-slate-200 dark:border-[#1a2947] text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 transition"
        />
      </div>

      {/* Tabla */}
      <div className="bg-white dark:bg-[#0b1120] border border-slate-200 dark:border-[#1a2947] rounded-xl overflow-hidden">
        {/* Cabecera tabla */}
        <div className="hidden md:grid grid-cols-[2fr_2fr_1fr_1fr_auto] gap-3 px-5 py-3 bg-slate-50 dark:bg-[#070b14] border-b border-slate-200 dark:border-[#1a2947]">
          {['Usuario', 'Correo', 'Estado', 'Rol', 'Acciones'].map(h => (
            <span key={h} className="text-[10px] font-bold uppercase tracking-widest text-slate-400">{h}</span>
          ))}
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="w-7 h-7 text-blue-500 animate-spin" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3 text-center">
            <Users className="w-9 h-9 text-slate-300 dark:text-slate-600" />
            <p className="text-sm text-slate-500 dark:text-slate-400">No se encontraron usuarios</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-[#1a2947]">
            {filtered.map(u => (
              <div
                key={u.id}
                className="grid grid-cols-1 md:grid-cols-[2fr_2fr_1fr_1fr_auto] gap-3 items-center px-5 py-4 hover:bg-slate-50 dark:hover:bg-[#070b14] transition"
              >
                {/* Usuario */}
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar user={u} />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {u.firstName} {u.lastName}
                      </span>
                      {u.isSuperAdmin && (
                        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-500 border border-amber-500/20 shrink-0">
                          SUPER ADMIN
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-slate-400 md:hidden">{u.email}</span>
                  </div>
                </div>

                {/* Correo */}
                <span className="hidden md:block text-xs text-slate-500 dark:text-slate-400 truncate">{u.email}</span>

                {/* Estado */}
                <div className="flex items-center">
                  <Badge active={u.isActive} />
                </div>

                {/* Rol (Super Admin toggle) */}
                <div>
                  {u.id !== currentUser.id ? (
                    <button
                      onClick={() => toggleSuperAdmin.mutate({ id: u.id, isSuperAdmin: !u.isSuperAdmin })}
                      disabled={toggleSuperAdmin.isPending}
                      title={u.isSuperAdmin ? 'Quitar Super Admin' : 'Dar Super Admin'}
                      className={`flex items-center gap-1 text-[10px] font-semibold px-2 py-1 rounded-lg border transition cursor-pointer ${
                        u.isSuperAdmin
                          ? 'text-amber-600 dark:text-amber-400 border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20'
                          : 'text-slate-500 dark:text-slate-400 border-slate-200 dark:border-[#1a2947] hover:bg-slate-100 dark:hover:bg-[#101a30]'
                      }`}
                    >
                      <Shield className="w-3 h-3" />
                      {u.isSuperAdmin ? 'Super Admin' : 'Miembro'}
                      <ChevronDown className="w-2.5 h-2.5" />
                    </button>
                  ) : (
                    <span className="text-[11px] text-slate-400 italic">Tú</span>
                  )}
                </div>

                {/* Acciones */}
                <div className="flex items-center gap-1.5">
                  {/* Activar / Desactivar */}
                  {u.id !== currentUser.id && (
                    <button
                      onClick={() => toggleStatus.mutate({ id: u.id, isActive: !u.isActive })}
                      disabled={toggleStatus.isPending}
                      title={u.isActive ? 'Desactivar acceso' : 'Activar acceso'}
                      className={`p-1.5 rounded-lg border transition cursor-pointer ${
                        u.isActive
                          ? 'text-amber-500 border-amber-500/30 hover:bg-amber-500/10'
                          : 'text-emerald-500 border-emerald-500/30 hover:bg-emerald-500/10'
                      }`}
                    >
                      {u.isActive ? <UserX className="w-4 h-4" /> : <UserCheck className="w-4 h-4" />}
                    </button>
                  )}

                  {/* Resetear contraseña */}
                  <button
                    onClick={() => setPwdUser(u)}
                    title="Restablecer contraseña"
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-[#1a2947] text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 hover:border-blue-500/30 hover:bg-blue-500/10 transition cursor-pointer"
                  >
                    <KeyRound className="w-4 h-4" />
                  </button>

                  {/* Eliminar */}
                  {u.id !== currentUser.id && (
                    <button
                      onClick={() => setDeleteUser(u)}
                      title="Eliminar usuario"
                      className="p-1.5 rounded-lg border border-red-500/20 text-red-500 hover:bg-red-500/10 transition cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Footer */}
        {!isLoading && filtered.length > 0 && (
          <div className="px-5 py-3 border-t border-slate-100 dark:border-[#1a2947] bg-slate-50/50 dark:bg-[#070b14]/50">
            <p className="text-[11px] text-slate-400">
              Mostrando <span className="font-semibold text-slate-600 dark:text-slate-300">{filtered.length}</span> de{' '}
              <span className="font-semibold text-slate-600 dark:text-slate-300">{users.length}</span> usuarios
            </p>
          </div>
        )}
      </div>

      {/* Modales */}
      {pwdUser && (
        <ResetPasswordModal
          user={pwdUser}
          onClose={() => setPwdUser(null)}
          onConfirm={pw => resetPwd.mutate({ id: pwdUser.id, pw })}
          loading={resetPwd.isPending}
        />
      )}
      {deleteUser && (
        <DeleteModal
          user={deleteUser}
          onClose={() => setDeleteUser(null)}
          onConfirm={() => deleteUserMut.mutate(deleteUser.id)}
          loading={deleteUserMut.isPending}
        />
      )}
    </div>
  </div>
  );
};
