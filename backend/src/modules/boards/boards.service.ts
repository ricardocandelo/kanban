import { prisma, ensureDynamicColumnsSchema } from '../../config/db.js';
import { BadRequestError, NotFoundError } from '../../utils/errors.js';
import { CreateBoardInput, UpdateBoardInput } from './boards.schemas.js';
import {
  assertCanManageColumnPermissions,
  getBoardPermissions,
} from './board-permissions.helper.js';

export class BoardsService {
  static async listByProject(projectId: string) {
    return prisma.board.findMany({
      where: { projectId, isArchived: false },
      include: {
        _count: {
          select: { columns: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  static async getById(boardId: string, userId: string) {
    await ensureDynamicColumnsSchema();

    const [board, permResult] = await Promise.all([
      prisma.board.findUnique({
        where: { id: boardId },
        include: {
          createdBy: {
            select: { id: true, firstName: true, lastName: true, email: true, avatarUrl: true },
          },
          project: {
            select: {
              id: true,
              name: true,
              key: true,
              workspaceId: true,
              workspace: {
                select: { id: true, name: true, slug: true, ownerId: true },
              },
            },
          },
          columns: {
            orderBy: { position: 'asc' },
            include: {
              tasks: {
                where: { isArchived: false },
                orderBy: { position: 'asc' },
                include: {
                  assignees: {
                    include: {
                      user: {
                        select: { id: true, firstName: true, lastName: true, avatarUrl: true },
                      },
                    },
                  },
                  labels: {
                    include: { label: true },
                  },
                  subtasks: {
                    select: { id: true, isCompleted: true },
                  },
                  _count: {
                    select: { comments: true, attachments: true },
                  },
                },
              },
            },
          },
        },
      }),
      getBoardPermissions(boardId, userId),
    ]);

    if (!board) throw new NotFoundError('Tablero no encontrado');
    return {
      ...board,
      permissions: permResult.permissions,
    };
  }

  static async create(projectId: string, userId: string, input: CreateBoardInput) {
    await ensureDynamicColumnsSchema();

    return prisma.$transaction(async (tx) => {
      const board = await tx.board.create({
        data: {
          projectId,
          createdById: userId,
          name: input.name,
          description: input.description,
        },
      });

      const defaultCols = [
        { name: 'Por Hacer', color: '#64748B', position: 1000 },
        { name: 'En Progreso', color: '#3B82F6', position: 2000 },
        { name: 'En Revisión', color: '#F59E0B', position: 3000 },
        { name: 'Finalizado', color: '#10B981', position: 4000, isDone: true },
      ];

      for (const col of defaultCols) {
        await tx.column.create({
          data: {
            boardId: board.id,
            name: col.name,
            color: col.color,
            position: col.position,
            isDone: col.isDone || false,
          },
        });
      }

      return board;
    });
  }

  static async update(boardId: string, input: UpdateBoardInput) {
    return prisma.board.update({
      where: { id: boardId },
      data: input,
    });
  }

  static async delete(boardId: string) {
    return prisma.board.delete({ where: { id: boardId } });
  }

  static async getColumnPermissions(boardId: string, userId: string) {
    await assertCanManageColumnPermissions(boardId, userId);

    const board = await prisma.board.findUnique({
      where: { id: boardId },
      include: {
        createdBy: {
          select: { id: true, firstName: true, lastName: true, email: true, avatarUrl: true },
        },
        members: {
          include: {
            user: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                email: true,
                avatarUrl: true,
                isSuperAdmin: true,
                isActive: true,
              },
            },
          },
        },
        project: {
          include: {
            workspace: {
              include: {
                members: {
                  include: {
                    user: {
                      select: {
                        id: true,
                        firstName: true,
                        lastName: true,
                        email: true,
                        avatarUrl: true,
                        isSuperAdmin: true,
                        isActive: true,
                      },
                    },
                  },
                },
              },
            },
            members: {
              include: {
                user: {
                  select: {
                    id: true,
                    firstName: true,
                    lastName: true,
                    email: true,
                    avatarUrl: true,
                    isSuperAdmin: true,
                    isActive: true,
                  },
                },
              },
            },
            teams: {
              include: {
                team: {
                  include: {
                    members: {
                      include: {
                        user: {
                          select: {
                            id: true,
                            firstName: true,
                            lastName: true,
                            email: true,
                            avatarUrl: true,
                            isSuperAdmin: true,
                            isActive: true,
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!board) throw new NotFoundError('Tablero no encontrado');

    const effectiveCreatorId = board.createdById ?? board.project.workspace.ownerId;
    const explicitPermissionsMap = new Map<string, boolean>();
    board.members.forEach((bm) => {
      explicitPermissionsMap.set(bm.userId, bm.canManageColumns);
    });

    const userMap = new Map<
      string,
      {
        id: string;
        firstName: string;
        lastName: string;
        email: string;
        avatarUrl: string | null;
        isSuperAdmin: boolean;
        isBoardCreator: boolean;
        hasExplicitPermission: boolean;
        canManageColumns: boolean;
        source: 'project' | 'workspace';
      }
    >();

    const upsertCandidate = (
      u: {
        id: string;
        firstName: string;
        lastName: string;
        email: string;
        avatarUrl: string | null;
        isSuperAdmin: boolean;
        isActive: boolean;
      },
      source: 'project' | 'workspace'
    ) => {
      if (!u.isActive) return;
      const existing = userMap.get(u.id);
      if (existing && existing.source === 'project') return;

      const isBoardCreator = u.id === effectiveCreatorId;
      const hasExplicitPermission = Boolean(explicitPermissionsMap.get(u.id));
      userMap.set(u.id, {
        id: u.id,
        firstName: u.firstName,
        lastName: u.lastName,
        email: u.email,
        avatarUrl: u.avatarUrl,
        isSuperAdmin: u.isSuperAdmin,
        isBoardCreator,
        hasExplicitPermission,
        canManageColumns: u.isSuperAdmin || isBoardCreator || hasExplicitPermission,
        source: existing ? existing.source : source,
      });
    };

    board.project.members.forEach((pm) => upsertCandidate(pm.user, 'project'));
    board.project.teams.forEach((pt) =>
      pt.team.members.forEach((tm) => upsertCandidate(tm.user, 'project'))
    );
    board.project.workspace.members.forEach((wm) => upsertCandidate(wm.user, 'workspace'));
    board.members.forEach((bm) => upsertCandidate(bm.user, 'workspace'));

    const users = Array.from(userMap.values()).sort((a, b) => {
      if (a.isBoardCreator !== b.isBoardCreator) return a.isBoardCreator ? -1 : 1;
      if (a.isSuperAdmin !== b.isSuperAdmin) return a.isSuperAdmin ? -1 : 1;
      if (a.canManageColumns !== b.canManageColumns) return a.canManageColumns ? -1 : 1;
      return `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`);
    });

    return {
      board: {
        id: board.id,
        name: board.name,
        createdById: effectiveCreatorId,
        createdBy: board.createdBy,
      },
      users,
    };
  }

  static async setColumnPermission(
    boardId: string,
    requesterId: string,
    targetUserId: string,
    canManageColumns: boolean
  ) {
    const { board } = await assertCanManageColumnPermissions(boardId, requesterId);

    const targetUser = await prisma.user.findUnique({
      where: { id: targetUserId },
      select: { id: true, isSuperAdmin: true, isActive: true, firstName: true, lastName: true, email: true },
    });
    if (!targetUser || !targetUser.isActive) {
      throw new NotFoundError('Usuario no encontrado o inactivo');
    }

    const effectiveCreatorId = board.createdById ?? board.project.workspace.ownerId;
    if (targetUser.id === effectiveCreatorId || targetUser.isSuperAdmin) {
      throw new BadRequestError(
        'El creador del tablero y el administrador del sistema tienen este permiso por defecto'
      );
    }

    const record = await prisma.boardMember.upsert({
      where: {
        boardId_userId: { boardId, userId: targetUserId },
      },
      update: { canManageColumns },
      create: {
        boardId,
        userId: targetUserId,
        canManageColumns,
      },
    });

    return record;
  }
}
