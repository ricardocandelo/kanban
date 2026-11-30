import { Router, Response, NextFunction } from 'express';
import { AuthenticatedRequest, authenticate } from '../../middlewares/auth.middleware.js';
import { prisma } from '../../config/db.js';
import { ForbiddenError } from '../../utils/errors.js';

const router = Router();
router.use(authenticate as any);

// Solo Super Admin puede acceder a analytics globales
router.get('/admin/analytics', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.userId;

    const reqUser = await prisma.user.findUnique({ where: { id: userId }, select: { isSuperAdmin: true } });
    if (!reqUser?.isSuperAdmin) throw new ForbiddenError('Solo Super Administradores pueden ver las analíticas globales');

    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    // ── Totales globales ──────────────────────────────────────────────
    const [
      totalUsers,
      activeUsers,
      totalWorkspaces,
      totalProjects,
      totalBoards,
      totalTasks,
      completedTasks,
      totalComments,
      totalInviteLinks,
      acceptedInvites,
      newUsersLast7d,
      newUsersLast30d,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.user.count({ where: { isActive: true } }),
      prisma.workspace.count(),
      prisma.project.count({ where: { isArchived: false } }),
      prisma.board.count({ where: { isArchived: false } }),
      prisma.task.count({ where: { isArchived: false } }),
      prisma.task.count({ where: { isCompleted: true, isArchived: false } }),
      prisma.comment.count(),
      prisma.projectInviteLink.count({ where: { isActive: true } }),
      // Usuarios que entraron por invitación (proyectos con >1 miembro y al menos un invite)
      prisma.projectInviteLink.count({ where: { isActive: false } }), // desactivados = usados
      prisma.user.count({ where: { createdAt: { gte: sevenDaysAgo } } }),
      prisma.user.count({ where: { createdAt: { gte: thirtyDaysAgo } } }),
    ]);

    // ── Usuarios nuevos por día (últimos 30 días) ─────────────────────
    const usersRaw = await prisma.user.findMany({
      where: { createdAt: { gte: thirtyDaysAgo } },
      select: { createdAt: true },
      orderBy: { createdAt: 'asc' },
    });

    const usersByDay = buildDailyBuckets(usersRaw.map(u => u.createdAt), thirtyDaysAgo, now);

    // ── Actividad (logins / acciones) por día últimos 30 días ─────────
    const activityRaw = await prisma.activityLog.findMany({
      where: { createdAt: { gte: thirtyDaysAgo } },
      select: { createdAt: true },
      orderBy: { createdAt: 'asc' },
    });

    const activityByDay = buildDailyBuckets(activityRaw.map(a => a.createdAt), thirtyDaysAgo, now);

    // ── Tareas creadas por día (últimos 30 días) ──────────────────────
    const tasksRaw = await prisma.task.findMany({
      where: { createdAt: { gte: thirtyDaysAgo }, isArchived: false },
      select: { createdAt: true },
      orderBy: { createdAt: 'asc' },
    });

    const tasksByDay = buildDailyBuckets(tasksRaw.map(t => t.createdAt), thirtyDaysAgo, now);

    // ── Top 5 workspaces por nº de miembros ───────────────────────────
    const topWorkspacesRaw = await prisma.workspace.findMany({
      take: 5,
      include: {
        _count: { select: { members: true, projects: true } },
      },
      orderBy: { members: { _count: 'desc' } },
    });

    const topWorkspaces = topWorkspacesRaw.map(w => ({
      id: w.id,
      name: w.name,
      members: w._count.members,
      projects: w._count.projects,
    }));

    // ── Distribución de tareas por prioridad ─────────────────────────
    const priorityDist = await prisma.task.groupBy({
      by: ['priority'],
      where: { isArchived: false },
      _count: true,
    });

    // ── Sesiones (refresh tokens activos como proxy de sesiones) ──────
    const activeSessions = await prisma.refreshToken.count({
      where: { expiresAt: { gte: now } },
    });

    // ── Usuarios más activos (por actividad) ──────────────────────────
    const topUsersRaw = await prisma.activityLog.groupBy({
      by: ['userId'],
      _count: { userId: true },
      where: { createdAt: { gte: thirtyDaysAgo } },
      orderBy: { _count: { userId: 'desc' } },
      take: 5,
    });

    const topUserIds = topUsersRaw.map(u => u.userId);
    const topUsersInfo = await prisma.user.findMany({
      where: { id: { in: topUserIds } },
      select: { id: true, firstName: true, lastName: true, avatarUrl: true, email: true },
    });

    const topUsers = topUsersRaw.map(u => {
      const info = topUsersInfo.find(i => i.id === u.userId);
      return { ...info, actions: u._count.userId };
    });

    res.json({
      success: true,
      data: {
        totals: {
          totalUsers,
          activeUsers,
          inactiveUsers: totalUsers - activeUsers,
          totalWorkspaces,
          totalProjects,
          totalBoards,
          totalTasks,
          completedTasks,
          pendingTasks: totalTasks - completedTasks,
          completionRate: totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0,
          totalComments,
          totalInviteLinks,
          acceptedInvites,
          activeSessions,
          newUsersLast7d,
          newUsersLast30d,
        },
        charts: {
          usersByDay,
          activityByDay,
          tasksByDay,
          priorityDist: priorityDist.map(p => ({ priority: p.priority, count: p._count })),
        },
        topWorkspaces,
        topUsers,
      },
    });
  } catch (error) {
    next(error);
  }
});

/** Genera buckets diarios entre start y end con conteo de fechas */
function buildDailyBuckets(dates: Date[], start: Date, end: Date): Array<{ date: string; count: number }> {
  const buckets: Record<string, number> = {};

  // Pre-fill all days with 0
  const cursor = new Date(start);
  while (cursor <= end) {
    buckets[cursor.toISOString().slice(0, 10)] = 0;
    cursor.setDate(cursor.getDate() + 1);
  }

  for (const d of dates) {
    const key = d.toISOString().slice(0, 10);
    if (key in buckets) buckets[key]++;
  }

  return Object.entries(buckets).map(([date, count]) => ({ date, count }));
}

export default router;
