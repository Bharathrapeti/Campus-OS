import { createContext, useContext } from 'react';

export const NotificationContext = createContext({
  unreadCount: 0,
  connected: false,
  refreshUnreadCount: async () => {},
  decrementUnread: () => {},
  clearUnread: () => {},
});

export function useNotifications() {
  return useContext(NotificationContext);
}
