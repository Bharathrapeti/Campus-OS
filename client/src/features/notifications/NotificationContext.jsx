import { useCallback, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { fetchNotifications } from '../../api/notifications.js';
import { useAuth } from '../auth/useAuth.js';
import { NotificationContext } from './useNotifications.js';

export function NotificationProvider({ children }) {
  const { user } = useAuth();
  const [unreadCount, setUnreadCount] = useState(0);
  const [connected, setConnected] = useState(false);
  const socketRef = useRef(null);

  const refreshUnreadCount = useCallback(async () => {
    if (!user || user.accountStatus !== 'ACTIVE') {
      setUnreadCount(0);
      return;
    }
    try {
      const data = await fetchNotifications({ unreadOnly: true, limit: 1 });
      setUnreadCount(data.items?.length ? Number(data.items.length) : 0);
      // Use meta.unreadCount if apiFetch preserves or read full list if needed
    } catch {
      // Ignore transient network errors
    }
  }, [user]);

  useEffect(() => {
    if (!user || user.accountStatus !== 'ACTIVE') {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      setConnected(false);
      setUnreadCount(0);
      return undefined;
    }

    let active = true;
    const apiBase = import.meta.env.VITE_API_BASE_URL || '/api/v1';
    const socketOrigin = apiBase.startsWith('http')
      ? new URL(apiBase).origin
      : window.location.origin;

    // Fetch exact unread count on mount/reconnect
    fetch(`${apiBase}/notifications?unreadOnly=true&limit=1`, { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((payload) => {
        if (active && payload?.meta?.unreadCount !== undefined) {
          setUnreadCount(payload.meta.unreadCount);
        }
      })
      .catch(() => {});

    if (import.meta.env.MODE === 'test') {
      return () => {
        active = false;
      };
    }

    const socket = io(socketOrigin, {
      withCredentials: true,
      reconnection: true,
      reconnectionAttempts: 5,
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      if (active) setConnected(true);
    });
    socket.on('disconnect', () => {
      if (active) setConnected(false);
    });
    socket.on('notification:new', () => {
      if (active) setUnreadCount((prev) => prev + 1);
    });

    return () => {
      active = false;
      socket.disconnect();
      socketRef.current = null;
    };
  }, [user]);

  const decrementUnread = useCallback(() => {
    setUnreadCount((prev) => Math.max(0, prev - 1));
  }, []);

  const clearUnread = useCallback(() => {
    setUnreadCount(0);
  }, []);

  return (
    <NotificationContext.Provider
      value={{
        unreadCount,
        connected,
        refreshUnreadCount,
        decrementUnread,
        clearUnread,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
}
