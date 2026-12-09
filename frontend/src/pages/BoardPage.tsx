import React, { useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api, isSessionExpiredError } from '../api/client.js';
import { Board } from '../types/index.js';
import { useBoardStore } from '../stores/boardStore.js';
import { useAuthStore } from '../stores/authStore.js';
import { useSocket, isRealtimeSocketEnabled } from '../hooks/useSocket.js';
import { KanbanBoard } from '../components/KanbanBoard.js';
import { ListView } from '../components/ListView.js';
import { CalendarView } from '../components/CalendarView.js';

export const BoardPage: React.FC = () => {
  const { boardId } = useParams<{ boardId: string }>();
  const { setActiveBoard, viewMode } = useBoardStore();
  const { user } = useAuthStore();

  // Socket en tiempo real para este tablero (desactivado automáticamente en hosts serverless)
  useSocket(boardId);

  const { data: board, isLoading, error, refetch } = useQuery<Board>({
    queryKey: ['board', boardId],
    queryFn: async () => {
      const res = await api.get(`/boards/${boardId}`);
      return res.data.data;
    },
    enabled: !!boardId && !!user,
    refetchInterval: isRealtimeSocketEnabled() ? false : 20_000,
  });

  useEffect(() => {
    if (board) {
      setActiveBoard(board);
    }
    return () => setActiveBoard(null);
  }, [board, setActiveBoard]);

  if (isLoading || isSessionExpiredError(error) || !user) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-xs text-slate-400 font-medium">Cargando tablero Kanban...</p>
        </div>
      </div>
    );
  }

  if (error || !board) {
    const status = (error as any)?.response?.status;
    const isServerError = status >= 500 || (!status && Boolean(error));

    return (
      <div className="flex-1 flex items-center justify-center p-8 text-center">
        <div className="max-w-md space-y-3">
          <h2 className="text-sm font-bold text-slate-800 dark:text-slate-200">
            {isServerError ? 'Error al cargar el tablero' : 'Tablero no encontrado'}
          </h2>
          <p className="text-xs text-slate-500">
            {isServerError
              ? 'Ocurrió un problema temporal al consultar el tablero en el servidor.'
              : 'El tablero solicitado no existe o no cuentas con los permisos requeridos para acceder a él.'}
          </p>
          {isServerError && (
            <button
              type="button"
              onClick={() => refetch()}
              className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition cursor-pointer"
            >
              Reintentar
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
      {viewMode === 'kanban' && <KanbanBoard board={board} />}
      {viewMode === 'list' && <ListView board={board} />}
      {viewMode === 'calendar' && <CalendarView board={board} />}
    </div>
  );
};
