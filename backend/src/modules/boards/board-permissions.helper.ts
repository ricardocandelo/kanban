import { prisma, ensureDynamicColumnsSchema } from '../../config/db.js';
import { ForbiddenError, NotFoundError } from '../../utils/errors.js';

export interface BoardPermissionSummary {
  canManageColumns: boolean;
  canManageColumnPermissions: boolean;
  isBoardCreator: boolean;
  isSystemAdmin: boolean;
}

/**
 * Calcula los permisos de gestión de columnas de un usuario sobre un tablero específico.
 * Tienen permiso por defecto:
 *  - El administrador del sistema (user.isSuperAdmin)
 *  - El usuario creador del tablero (board.createdById; fallback al owner del workspace en tableros legados)
 *  - Usuarios con permiso explícito en BoardMember.canManageColumns
 */
export async function getBoardPermissions(boardId: string, userId: string): Promise<{
  board: {
    id: string;
    name: string;
    projectId: string;
    createdById: string | null;
    project: {
      id: string;
      workspaceId: string;
      workspace: { id: string; ownerId: string };
    };
  };
  permissions: BoardPermissionSummary;
}> {
  await ensureDynamicColumnsSchema();

  const [user, board, boardMember] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, isSuperAdmin: true, isActive: true },
    }),
    prisma.board.findUnique({
      where: { id: boardId },
      select: {
        id: true,
        name: true,
        projectId: true,
        createdById: true,
        project: {
          select: {
            id: true,
            workspaceId: true,
            workspace: {
              select: { id: true, ownerId: true },
            },
          },
        },
      },
    }),
    prisma.boardMember.findUnique({
      where: { boardId_userId: { boardId, userId } },
      select: { canManageColumns: true },
    }),
  ]);

  if (!board) {
    throw new NotFoundError('Tablero no encontrado');
  }

  const isSystemAdmin = Boolean(user?.isSuperAdmin);
  const effectiveCreatorId = board.createdById ?? board.project.workspace.ownerId;
  const isBoardCreator = effectiveCreatorId === userId;
  const hasExplicitPermission = Boolean(boardMember?.canManageColumns);

  return {
    board,
    permissions: {
      canManageColumns: isSystemAdmin || isBoardCreator || hasExplicitPermission,
      canManageColumnPermissions: isSystemAdmin || isBoardCreator,
      isBoardCreator,
      isSystemAdmin,
    },
  };
}

export async function assertCanManageColumns(boardId: string, userId: string) {
  const result = await getBoardPermissions(boardId, userId);
  if (!result.permissions.canManageColumns) {
    throw new ForbiddenError('No tienes permiso para gestionar las columnas de este tablero');
  }
  return result;
}

export async function assertCanManageColumnPermissions(boardId: string, userId: string) {
  const result = await getBoardPermissions(boardId, userId);
  if (!result.permissions.canManageColumnPermissions) {
    throw new ForbiddenError(
      'Solo el creador del tablero o el administrador del sistema pueden administrar estos permisos'
    );
  }
  return result;
}
