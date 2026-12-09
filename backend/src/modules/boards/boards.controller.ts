import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '../../middlewares/auth.middleware.js';
import { BoardsService } from './boards.service.js';
import {
  createBoardSchema,
  updateBoardSchema,
  updateBoardColumnPermissionSchema,
} from './boards.schemas.js';
import { emitToBoard } from '../../sockets/index.js';

export class BoardsController {
  static async list(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const boards = await BoardsService.listByProject(req.params.projectId);
      res.json({ success: true, data: boards });
    } catch (error) {
      next(error);
    }
  }

  static async getById(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const board = await BoardsService.getById(req.params.boardId, req.user!.userId);
      res.json({ success: true, data: board });
    } catch (error) {
      next(error);
    }
  }

  static async create(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const data = createBoardSchema.parse(req.body);
      const board = await BoardsService.create(req.params.projectId, req.user!.userId, data);
      res.status(201).json({ success: true, data: board });
    } catch (error) {
      next(error);
    }
  }

  static async update(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const data = updateBoardSchema.parse(req.body);
      const board = await BoardsService.update(req.params.boardId, data);
      res.json({ success: true, data: board });
    } catch (error) {
      next(error);
    }
  }

  static async delete(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      await BoardsService.delete(req.params.boardId);
      res.json({ success: true, message: 'Tablero eliminado con éxito' });
    } catch (error) {
      next(error);
    }
  }

  static async getColumnPermissions(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await BoardsService.getColumnPermissions(
        req.params.boardId,
        req.user!.userId
      );
      res.json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  static async setColumnPermission(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { canManageColumns } = updateBoardColumnPermissionSchema.parse(req.body);
      const result = await BoardsService.setColumnPermission(
        req.params.boardId,
        req.user!.userId,
        req.params.userId,
        canManageColumns
      );
      emitToBoard(req.params.boardId, 'board:permissions_updated', {
        userId: req.params.userId,
        canManageColumns,
      });
      res.json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }
}
