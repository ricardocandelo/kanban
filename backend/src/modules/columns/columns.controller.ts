import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '../../middlewares/auth.middleware.js';
import { ColumnsService } from './columns.service.js';
import {
  createColumnSchema,
  updateColumnSchema,
  reorderColumnSchema,
  reorderBoardColumnsSchema,
  deleteColumnSchema,
} from './columns.schemas.js';
import { emitToBoard } from '../../sockets/index.js';

export class ColumnsController {
  static async create(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const data = createColumnSchema.parse(req.body);
      const column = await ColumnsService.create(req.params.boardId, req.user!.userId, data);
      emitToBoard(req.params.boardId, 'column:created', column);
      res.status(201).json({ success: true, data: column });
    } catch (error) {
      next(error);
    }
  }

  static async update(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const data = updateColumnSchema.parse(req.body);
      const column = await ColumnsService.update(req.params.columnId, req.user!.userId, data);
      emitToBoard(column.boardId, 'column:updated', column);
      res.json({ success: true, data: column });
    } catch (error) {
      next(error);
    }
  }

  static async reorder(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const data = reorderColumnSchema.parse(req.body);
      const column = await ColumnsService.reorder(req.params.columnId, req.user!.userId, data);
      emitToBoard(column.boardId, 'column:moved', column);
      res.json({ success: true, data: column });
    } catch (error) {
      next(error);
    }
  }

  static async reorderBoardColumns(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { columnIds } = reorderBoardColumnsSchema.parse(req.body);
      const columns = await ColumnsService.reorderBoardColumns(
        req.params.boardId,
        req.user!.userId,
        columnIds
      );
      emitToBoard(req.params.boardId, 'column:moved', { columnIds });
      res.json({ success: true, data: columns });
    } catch (error) {
      next(error);
    }
  }

  static async delete(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const rawOptions = {
        taskAction: req.body?.taskAction ?? req.query?.taskAction,
        targetColumnId: req.body?.targetColumnId ?? req.query?.targetColumnId,
      };
      const options = deleteColumnSchema.parse(rawOptions);
      const result = await ColumnsService.delete(req.params.columnId, req.user!.userId, options);
      emitToBoard(result.boardId, 'column:deleted', {
        columnId: req.params.columnId,
        ...result,
      });
      res.json({
        success: true,
        message: 'Columna eliminada con éxito',
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }
}
