import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, isSessionExpiredError } from '../api/client.js';
import { useAuthStore } from '../stores/authStore.js';
import { useNavigate } from 'react-router-dom';
import {
  Users, Building2, FolderKanban, CheckSquare, MessageSquare,
  TrendingUp, Activity, Shield, Link, Wifi, UserPlus, AlertTriangle,
} from 'lucide-react';
import {
  AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, Tooltip, ResponsiveContainer, Legend,
} from 'recharts';

// ── Colores ───────────────────────────────────────────────────────────────────
const PRIORITY_COLORS: Record<string, string> = {
  LOW: '#64748b',
  MEDIUM: '#3b82f6',
  HIGH: '#f59e0b',
  URGENT: '#ef4444',
};

const CHART_COLORS = {
  users: '#3b82f6',
  activity: '#10b981',
  tasks: '#8b5cf6',
};

// ── Componentes auxiliares ────────────────────────────────────────────────────
const StatCard: React.FC<{
  icon: React.ReactNode;
  label: string;
  value: string | number;
  sub?: string;
  color?: string;
}> = ({ icon, label, value, sub, color = 'text-blue-500' }) => (
  <div className="bg-white dark:bg-[#0b1120] border border-slate-200 dark:border-[#1a2947] rounded-xl p-4 flex items-start gap-3">
    <div className={`mt-0.5 ${color}`}>{icon}</div>
    <div className="min-w-0">
      <p className="text-xs text-slate-500 dark:text-slate-400 mb-0.5">{label}</p>
      <p className="text-xl font-bold text-slate-900 dark:text-white leading-none">{value}</p>
      {sub && <p className="text-[11px] text-slate-400 mt-0.5">{sub}</p>}
    </div>
  </div>
);

const SectionTitle: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <h2 className="text-xs font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500 mb-3">{children}</h2>
);

const tooltipStyle = {
  contentStyle: {
    background: '#0b1120',
    border: '1px solid #1a2947',
    borderRadius: '10px',
    fontSize: '11px',
    color: '#e2e8f0',
  },
};

// ── Página principal ──────────────────────────────────────────────────────────
export const AdminAnalyticsPage: React.FC = () => {
  const { user } = useAuthStore();
  const navigate = useNavigate();

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['admin-analytics'],
    queryFn: async () => {
      const res = await api.get('/admin/analytics');
      return res.data.data;
    },
    enabled: Boolean(user?.isSuperAdmin),
    refetchInterval: 60_000, // refresca cada minuto
  });

  if (!user) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!user.isSuperAdmin) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-4 text-center p-8">
        <Shield className="w-10 h-10 text-red-400" />
        <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">Acceso restringido</p>
        <p className="text-xs text-slate-400">Esta sección es solo para Super Administradores.</p>
        <button onClick={() => navigate('/dashboard')} className="text-xs text-blue-500 hover:underline">
          Volver al panel
        </button>
      </div>
    );
  }

  if (isLoading || isSessionExpiredError(error)) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-3 text-center p-8">
        <AlertTriangle className="w-9 h-9 text-amber-400" />
        <p className="text-sm text-slate-600 dark:text-slate-300">No se pudieron cargar las analíticas.</p>
      </div>
    );
  }

  const { totals, charts, topWorkspaces, topUsers } = data;

  // Formato fecha corta para ejes
  const fmtDate = (d: any) => {
    if (!d) return '';
    const dt = new Date(d);
    return isNaN(dt.getTime()) ? String(d) : `${dt.getDate()}/${dt.getMonth() + 1}`;
  };

  return (
    <div className="flex-1 overflow-y-auto w-full">
      <div className="p-5 md:p-7 max-w-7xl mx-auto space-y-8 pb-16">
        {/* Header */}
      <div>
        <h1 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Activity className="w-5 h-5 text-blue-500" />
          Analíticas del Sistema
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          Vista global de actividad de FlowBoard · Se actualiza cada minuto
        </p>
      </div>

      {/* ── KPIs ── */}
      <div>
        <SectionTitle>Resumen global</SectionTitle>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
          <StatCard icon={<Users className="w-5 h-5" />} label="Usuarios totales" value={totals.totalUsers}
            sub={`${totals.activeUsers} activos · ${totals.inactiveUsers} inactivos`} color="text-blue-500" />
          <StatCard icon={<UserPlus className="w-5 h-5" />} label="Nuevos (7 días)" value={totals.newUsersLast7d}
            sub={`${totals.newUsersLast30d} en 30 días`} color="text-emerald-500" />
          <StatCard icon={<Building2 className="w-5 h-5" />} label="Workspaces" value={totals.totalWorkspaces}
            color="text-purple-500" />
          <StatCard icon={<FolderKanban className="w-5 h-5" />} label="Proyectos activos" value={totals.totalProjects}
            sub={`${totals.totalBoards} tableros`} color="text-indigo-500" />
          <StatCard icon={<CheckSquare className="w-5 h-5" />} label="Tareas" value={totals.totalTasks}
            sub={`${totals.completionRate}% completadas`} color="text-green-500" />
          <StatCard icon={<MessageSquare className="w-5 h-5" />} label="Comentarios" value={totals.totalComments}
            color="text-cyan-500" />
          <StatCard icon={<Wifi className="w-5 h-5" />} label="Sesiones activas" value={totals.activeSessions}
            sub="Tokens de sesión vigentes" color="text-amber-500" />
          <StatCard icon={<Link className="w-5 h-5" />} label="Invitaciones" value={totals.totalInviteLinks}
            sub={`${totals.acceptedInvites} aceptadas`} color="text-rose-500" />
        </div>
      </div>

      {/* ── Gráficas de línea ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Usuarios nuevos */}
        <div className="bg-white dark:bg-[#0b1120] border border-slate-200 dark:border-[#1a2947] rounded-xl p-5">
          <SectionTitle>Usuarios registrados (últimos 30 días)</SectionTitle>
          <ResponsiveContainer width="100%" height={200}>
            <AreaChart data={charts.usersByDay} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
              <defs>
                <linearGradient id="gUsers" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={CHART_COLORS.users} stopOpacity={0.3} />
                  <stop offset="95%" stopColor={CHART_COLORS.users} stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="date" tickFormatter={fmtDate} tick={{ fontSize: 10, fill: '#64748b' }} tickLine={false} />
              <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: '#64748b' }} tickLine={false} axisLine={false} />
              <Tooltip {...tooltipStyle} labelFormatter={fmtDate} />
              <Area type="monotone" dataKey="count" name="Nuevos usuarios" stroke={CHART_COLORS.users}
                strokeWidth={2} fill="url(#gUsers)" dot={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Actividad */}
        <div className="bg-white dark:bg-[#0b1120] border border-slate-200 dark:border-[#1a2947] rounded-xl p-5">
          <SectionTitle>Acciones del sistema (últimos 30 días)</SectionTitle>
          <ResponsiveContainer width="100%" height={200}>
            <AreaChart data={charts.activityByDay} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
              <defs>
                <linearGradient id="gActivity" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={CHART_COLORS.activity} stopOpacity={0.3} />
                  <stop offset="95%" stopColor={CHART_COLORS.activity} stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="date" tickFormatter={fmtDate} tick={{ fontSize: 10, fill: '#64748b' }} tickLine={false} />
              <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: '#64748b' }} tickLine={false} axisLine={false} />
              <Tooltip {...tooltipStyle} labelFormatter={fmtDate} />
              <Area type="monotone" dataKey="count" name="Acciones" stroke={CHART_COLORS.activity}
                strokeWidth={2} fill="url(#gActivity)" dot={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* ── Tareas por día + Prioridad ── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Tareas por día */}
        <div className="lg:col-span-2 bg-white dark:bg-[#0b1120] border border-slate-200 dark:border-[#1a2947] rounded-xl p-5">
          <SectionTitle>Tareas creadas (últimos 30 días)</SectionTitle>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={charts.tasksByDay} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
              <XAxis dataKey="date" tickFormatter={fmtDate} tick={{ fontSize: 10, fill: '#64748b' }} tickLine={false} />
              <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: '#64748b' }} tickLine={false} axisLine={false} />
              <Tooltip {...tooltipStyle} labelFormatter={fmtDate} />
              <Bar dataKey="count" name="Tareas" fill={CHART_COLORS.tasks} radius={[3, 3, 0, 0]} maxBarSize={20} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Prioridad Pie */}
        <div className="bg-white dark:bg-[#0b1120] border border-slate-200 dark:border-[#1a2947] rounded-xl p-5">
          <SectionTitle>Distribución por prioridad</SectionTitle>
          {charts.priorityDist.length === 0 ? (
            <div className="flex items-center justify-center h-[200px] text-xs text-slate-400">Sin datos</div>
          ) : (
            <ResponsiveContainer width="100%" height={200}>
              <PieChart>
                <Pie data={charts.priorityDist} dataKey="count" nameKey="priority"
                  cx="50%" cy="50%" outerRadius={70} innerRadius={40} paddingAngle={3}>
                  {charts.priorityDist.map((entry: any) => (
                    <Cell key={entry.priority} fill={PRIORITY_COLORS[entry.priority] || '#64748b'} />
                  ))}
                </Pie>
                <Tooltip {...tooltipStyle} formatter={(v: any, n: any) => [v, n]} />
                <Legend iconSize={8} iconType="circle" wrapperStyle={{ fontSize: '11px' }}
                  formatter={(v: string) => ({ LOW: 'Baja', MEDIUM: 'Media', HIGH: 'Alta', URGENT: 'Urgente' }[v] || v)} />
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* ── Top Workspaces + Top Usuarios ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Top Workspaces */}
        <div className="bg-white dark:bg-[#0b1120] border border-slate-200 dark:border-[#1a2947] rounded-xl p-5">
          <SectionTitle>Top workspaces por miembros</SectionTitle>
          <div className="space-y-2">
            {topWorkspaces.length === 0 && (
              <p className="text-xs text-slate-400 italic">Sin datos</p>
            )}
            {topWorkspaces.map((ws: any, i: number) => (
              <div key={ws.id} className="flex items-center gap-3">
                <span className="text-[11px] font-bold text-slate-400 w-4">{i + 1}</span>
                <div className="w-7 h-7 rounded-lg bg-blue-600/15 text-blue-500 border border-blue-500/20 flex items-center justify-center text-[11px] font-bold shrink-0">
                  {ws.name.charAt(0)}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">{ws.name}</p>
                  <p className="text-[11px] text-slate-400">{ws.members} miembro{ws.members !== 1 ? 's' : ''} · {ws.projects} proyecto{ws.projects !== 1 ? 's' : ''}</p>
                </div>
                {/* barra */}
                <div className="w-24 h-1.5 bg-slate-100 dark:bg-[#101a30] rounded-full overflow-hidden">
                  <div className="h-full bg-blue-500 rounded-full"
                    style={{ width: `${Math.min((ws.members / (topWorkspaces[0]?.members || 1)) * 100, 100)}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Top Usuarios activos */}
        <div className="bg-white dark:bg-[#0b1120] border border-slate-200 dark:border-[#1a2947] rounded-xl p-5">
          <SectionTitle>Usuarios más activos (30 días)</SectionTitle>
          <div className="space-y-2">
            {topUsers.length === 0 && (
              <p className="text-xs text-slate-400 italic">Sin datos</p>
            )}
            {topUsers.map((u: any, i: number) => (
              <div key={u.id} className="flex items-center gap-3">
                <span className="text-[11px] font-bold text-slate-400 w-4">{i + 1}</span>
                {u.avatarUrl ? (
                  <img src={u.avatarUrl} alt={u.firstName} className="w-7 h-7 rounded-full object-cover shrink-0 border border-slate-200 dark:border-[#1a2947]" />
                ) : (
                  <div className="w-7 h-7 rounded-full bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 flex items-center justify-center text-[10px] font-bold shrink-0">
                    {u.firstName?.[0]}{u.lastName?.[0]}
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                    {u.firstName} {u.lastName}
                  </p>
                  <p className="text-[11px] text-slate-400 truncate">{u.email}</p>
                </div>
                <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                  {u.actions} acc.
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── Tasa de completado ── */}
      <div className="bg-white dark:bg-[#0b1120] border border-slate-200 dark:border-[#1a2947] rounded-xl p-5">
        <SectionTitle>Tasa de completado global</SectionTitle>
        <div className="flex items-center gap-5">
          <div className="relative w-24 h-24 shrink-0">
            <svg className="w-full h-full -rotate-90" viewBox="0 0 36 36">
              <circle cx="18" cy="18" r="15.9" fill="none" stroke="#1a2947" strokeWidth="3.5" />
              <circle cx="18" cy="18" r="15.9" fill="none" stroke="#3b82f6" strokeWidth="3.5"
                strokeDasharray={`${totals.completionRate} ${100 - totals.completionRate}`}
                strokeLinecap="round" />
            </svg>
            <span className="absolute inset-0 flex items-center justify-center text-lg font-bold text-slate-900 dark:text-white">
              {totals.completionRate}%
            </span>
          </div>
          <div className="space-y-2 flex-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500">Completadas</span>
              <span className="font-semibold text-emerald-500">{totals.completedTasks.toLocaleString()}</span>
            </div>
            <div className="w-full h-1.5 bg-slate-100 dark:bg-[#101a30] rounded-full">
              <div className="h-full bg-emerald-500 rounded-full transition-all" style={{ width: `${totals.completionRate}%` }} />
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500">Pendientes</span>
              <span className="font-semibold text-amber-500">{totals.pendingTasks.toLocaleString()}</span>
            </div>
            <div className="w-full h-1.5 bg-slate-100 dark:bg-[#101a30] rounded-full">
              <div className="h-full bg-amber-500 rounded-full transition-all" style={{ width: `${100 - totals.completionRate}%` }} />
            </div>
          </div>
        </div>
      </div>

      <p className="text-center text-[11px] text-slate-400">
        <TrendingUp className="inline w-3 h-3 mr-1" />
        Datos en tiempo real · FlowBoard Super Admin
      </p>
    </div>
  </div>
  );
};
