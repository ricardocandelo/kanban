import { prisma } from '../../config/db.js';
import { calculatePosition } from '../../utils/fractional.js';
import { BadRequestError, NotFoundError } from '../../utils/errors.js';
import { assertCanManageColumns } from '../boards/board-permissions.helper.js';
import {
  CreateColumnInput,
  UpdateColumnInput,
  ReorderColumnInput,
  DeleteColumnInput,
} from './columns.schemas.js';

export class ColumnsService {
  static async create(boardId: string, userId: string, input: CreateColumnInput) {
    const { board } = await assertCanManageColumns(boardId, userId);

    let position: number;
    if (input.prevPos == null && input.nextPos == null) {
      const lastColumn = await prisma.column.findFirst({
        where: { boardId },
        orderBy: { position: 'desc' },
        select: { position: true },
      });
      position = lastColumn ? lastColumn.position + 1000 : 1000;
    } else {
      position = calculatePosition(input.prevPos, input.nextPos);
    }

    const column = await prisma.$transaction(async (tx) => {
      const created = await tx.column.create({
        data: {
          boardId,
          name: input.name,
          color: input.color,
          wipLimit: input.wipLimit ?? null,
          isDone: input.isDone,
          position,
        },
        include: { tasks: true },
      });

      await tx.activityLog.create({
        data: {
          workspaceId: board.project.workspaceId,
          projectId: board.projectId,
          userId,
          action: 'COLUMN_CREATED',
          details: { boardId, columnId: created.id, name: created.name },
        },
      });

      return created;
    });

    return column;
  }

  static async update(columnId: string, userId: string, input: UpdateColumnInput) {
    const existing = await prisma.column.findUnique({
      where: { id: columnId },
      select: { id: true, boardId: true, name: true },
    });
    if (!existing) throw new NotFoundError('Columna no encontrada');

    const { board } = await assertCanManageColumns(existing.boardId, userId);

    const updated = await prisma.$transaction(async (tx) => {
      const col = await tx.column.update({
        where: { id: columnId },
        data: input,
      });

      await tx.activityLog.create({
        data: {
          workspaceId: board.project.workspaceId,
          projectId: board.projectId,
          userId,
          action: 'COLUMN_UPDATED',
          details: { boardId: existing.boardId, columnId: col.id, changes: input },
        },
      });

      return col;
    });

    return updated;
  }

  static async reorder(columnId: string, userId: string, input: ReorderColumnInput) {
    const existing = await prisma.column.findUnique({
      where: { id: columnId },
      select: { id: true, boardId: true },
    });
    if (!existing) throw new NotFoundError('Columna no encontrada');

    const { board } = await assertCanManageColumns(existing.boardId, userId);
    const position = calculatePosition(input.prevPos, input.nextPos);

    const updated = await prisma.$transaction(async (tx) => {
      const col = await tx.column.update({
        where: { id: columnId },
        data: { position },
      });

      await tx.activityLog.create({
        data: {
          workspaceId: board.project.workspaceId,
          projectId: board.projectId,
          userId,
          action: 'COLUMN_MOVED',
          details: { boardId: existing.boardId, columnId: col.id, position },
        },
      });

      return col;
    });

    return updated;
  }

  static async reorderBoardColumns(boardId: string, userId: string, columnIds: string[]) {
    const { board } = await assertCanManageColumns(boardId, userId);

    const boardColumns = await prisma.column.findMany({
      where: { boardId },
      select: { id: true },
    });

    const boardColIds = new Set(boardColumns.map((c) => c.id));
    if (columnIds.length !== boardColumns.length || columnIds.some((id) => !boardColIds.has(id))) {
      throw new BadRequestError('La lista de columnas no coincide con las del tablero');
    }

    await prisma.$transaction(async (tx) => {
      for (let i = 0; i < columnIds.length; i++) {
        await tx.column.update({
          where: { id: columnIds[i] },
          data: { position: (i + 1) * 1000 },
        });
      }

      await tx.activityLog.create({
        data: {
          workspaceId: board.project.workspaceId,
          projectId: board.projectId,
          userId,
          action: 'COLUMN_MOVED',
          details: { boardId, columnIds },
        },
      });
    });

    return prisma.column.findMany({
      where: { boardId },
      orderBy: { position: 'asc' },
    });
  }

  static async delete(columnId: string, userId: string, options: DeleteColumnInput = {}) {
    const existing = await prisma.column.findUnique({
      where: { id: columnId },
      select: { id: true, boardId: true, name: true },
    });
    if (!existing) throw new NotFoundError('Columna no encontrada');

    const { board } = await assertCanManageColumns(existing.boardId, userId);
    const taskCount = await prisma.task.count({ where: { columnId } });

    if (taskCount > 0) {
      if (options.taskAction === 'move') {
        if (!options.targetColumnId) {
          throw new BadRequestError('Debes seleccionar una columna de destino para mover las tareas');
        }
        if (options.targetColumnId === columnId) {
          throw new BadRequestError('La columna de destino debe ser diferente a la columna eliminada');
        }

        const targetColumn = await prisma.column.findUnique({
          where: { id: options.targetColumnId },
          select: { id: true, boardId: true, name: true },
        });
        if (!targetColumn || targetColumn.boardId !== existing.boardId) {
          throw new BadRequestError('La columna de destino no pertenece a este tablero');
        }

        await prisma.$transaction(async (tx) => {
          const lastTargetTask = await tx.task.findFirst({
            where: { columnId: targetColumn.id },
            orderBy: { position: 'desc' },
            select: { position: true },
          });
          const basePos = lastTargetTask?.position ?? 0;

          const tasksToMove = await tx.task.findMany({
            where: { columnId },
            orderBy: { position: 'asc' },
            select: { id: true },
          });

          for (let i = 0; i < tasksToMove.length; i++) {
            await tx.task.update({
              where: { id: tasksToMove[i].id },
              data: {
                columnId: targetColumn.id,
                position: basePos + (i + 1) * 1000,
              },
            });
          }

          await tx.column.delete({ where: { id: columnId } });

          await tx.activityLog.create({
            data: {
              workspaceId: board.project.workspaceId,
              projectId: board.projectId,
              userId,
              action: 'COLUMN_DELETED',
              details: {
                boardId: existing.boardId,
                columnId,
                name: existing.name,
                taskAction: 'move',
                targetColumnId: targetColumn.id,
                targetColumnName: targetColumn.name,
                movedTasks: tasksToMove.length,
              },
            },
          });
        });

        return { boardId: existing.boardId, movedTasks: taskCount, deletedTasks: 0 };
      }

      if (options.taskAction === 'delete') {
        await prisma.$transaction(async (tx) => {
          await tx.column.delete({ where: { id: columnId } });
          await tx.activityLog.create({
            data: {
              workspaceId: board.project.workspaceId,
              projectId: board.projectId,
              userId,
              action: 'COLUMN_DELETED',
              details: {
                boardId: existing.boardId,
                columnId,
                name: existing.name,
                taskAction: 'delete',
                deletedTasks: taskCount,
              },
            },
          });
        });

        return { boardId: existing.boardId, movedTasks: 0, deletedTasks: taskCount };
      }

      throw new BadRequestError(
        'Esta columna contiene tareas. Debes moverlas a otra columna o confirmar su eliminación.'
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.column.delete({ where: { id: columnId } });
      await tx.activityLog.create({
        data: {
          workspaceId: board.project.workspaceId,
          projectId: board.projectId,
          userId,
          action: 'COLUMN_DELETED',
          details: {
            boardId: existing.boardId,
            columnId,
            name: existing.name,
            taskAction: 'none',
          },
        },
      });
    });

    return { boardId: existing.boardId, movedTasks: 0, deletedTasks: 0 };
  }
}
