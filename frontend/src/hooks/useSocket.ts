import { useEffect, useRef } from 'react';
import { io, Socket } from 'socket.io-client';
import { useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../stores/authStore.js';
import { refreshAccessToken } from '../api/client.js';
import { ACCESS_TOKEN_KEY } from '../utils/authToken.js';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000';
const IS_SERVERLESS_HOST =
  SOCKET_URL.includes('vercel.app') && import.meta.env.VITE_ENABLE_SOCKET !== 'true';

export const isRealtimeSocketEnabled = () => !IS_SERVERLESS_HOST;

export const useSocket = (boardId?: string) => {
  const socketRef = useRef<Socket | null>(null);
  const queryClient = useQueryClient();
  const { accessToken, user } = useAuthStore();

  useEffect(() => {
    if (IS_SERVERLESS_HOST) return;
    const token = accessToken || localStorage.getItem(ACCESS_TOKEN_KEY);
    if (!token || !user) return;

    const socket = io(SOCKET_URL, {
      auth: { token },
      withCredentials: true,
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 5,
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      if (boardId) {
        socket.emit('board:join', boardId);
      }
    });

    socket.on('connect_error', (err) => {
      if (
        err?.message?.includes('Token inválido') ||
        err?.message?.includes('Autenticación requerida')
      ) {
        refreshAccessToken().catch(() => {});
      }
    });

    const invalidateBoard = () => {
      if (boardId) queryClient.invalidateQueries({ queryKey: ['board', boardId] });
    };

    // Escucha de eventos en tiempo real
    socket.on('task:created', invalidateBoard);
    socket.on('task:updated', invalidateBoard);
    socket.on('task:moved', invalidateBoard);
    socket.on('task:deleted', invalidateBoard);
    socket.on('task:assigned', invalidateBoard);
    socket.on('comment:created', invalidateBoard);
    socket.on('column:created', invalidateBoard);
    socket.on('column:updated', invalidateBoard);
    socket.on('column:moved', invalidateBoard);
    socket.on('column:deleted', invalidateBoard);
    socket.on('board:permissions_updated', invalidateBoard);

    return () => {
      if (boardId) {
        socket.emit('board:leave', boardId);
      }
      socket.disconnect();
      socketRef.current = null;
    };
  }, [boardId, queryClient, accessToken, user]);

  return socketRef.current;
};
