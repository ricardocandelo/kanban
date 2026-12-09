import { z } from 'zod';

export const createColumnSchema = z.object({
  name: z.string().trim().min(1, 'El nombre de la columna es obligatorio').max(80, 'Máximo 80 caracteres'),
  color: z.string().trim().min(1).default('#64748B'),
  wipLimit: z.number().int().positive().nullable().optional(),
  isDone: z.boolean().default(false),
  prevPos: z.number().optional().nullable(),
  nextPos: z.number().optional().nullable(),
});

export const updateColumnSchema = z.object({
  name: z.string().trim().min(1, 'El nombre de la columna es obligatorio').max(80, 'Máximo 80 caracteres').optional(),
  color: z.string().trim().min(1).optional(),
  wipLimit: z.number().int().positive().nullable().optional(),
  isDone: z.boolean().optional(),
  position: z.number().optional(),
});

export const reorderColumnSchema = z.object({
  prevPos: z.number().optional().nullable(),
  nextPos: z.number().optional().nullable(),
});

export const reorderBoardColumnsSchema = z.object({
  columnIds: z.array(z.string().min(1)).min(1, 'Debes indicar al menos una columna'),
});

export const deleteColumnSchema = z.object({
  taskAction: z.enum(['move', 'delete']).optional(),
  targetColumnId: z.string().optional().nullable(),
});

export type CreateColumnInput = z.infer<typeof createColumnSchema>;
export type UpdateColumnInput = z.infer<typeof updateColumnSchema>;
export type ReorderColumnInput = z.infer<typeof reorderColumnSchema>;
export type ReorderBoardColumnsInput = z.infer<typeof reorderBoardColumnsSchema>;
export type DeleteColumnInput = z.infer<typeof deleteColumnSchema>;
