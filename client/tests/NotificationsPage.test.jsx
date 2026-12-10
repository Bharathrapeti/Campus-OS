import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../src/features/auth/useAuth.js';
import { NotificationContext } from '../src/features/notifications/useNotifications.js';
import { NotificationsPage } from '../src/features/notifications/NotificationsPage.jsx';

describe('Phase 13 NotificationsPage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders notification history and toggles delivery preferences', async () => {
    const fetchMock = vi.fn().mockImplementation((url, options) => {
      const target = String(url);
      if (target.includes('/notification-preferences')) {
        if (options?.method === 'PATCH') {
          return Promise.resolve({
            ok: true,
            json: async () => ({
              success: true,
              data: {
                preferences: {
                  inAppEnabled: true,
                  emailEnabled: true,
                  announcementAlerts: true,
                  eventReminders: true,
                  complaintUpdates: true,
                  opportunityAlerts: true,
                },
              },
            }),
          });
        }
        return Promise.resolve({
          ok: true,
          json: async () => ({
            success: true,
            data: {
              preferences: {
                inAppEnabled: true,
                emailEnabled: false,
                announcementAlerts: true,
                eventReminders: true,
                complaintUpdates: true,
                opportunityAlerts: true,
              },
            },
          }),
        });
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({
          success: true,
          data: {
            items: [
              {
                id: 'n1',
                title: 'New announcement: Exam Schedule',
                body: 'Academic (HIGH)',
                isRead: false,
                createdAt: '2026-12-10T10:00:00.000Z',
              },
            ],
          },
          meta: { unreadCount: 1 },
        }),
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <AuthContext.Provider
          value={{
            user: {
              id: 'u1',
              name: 'Student One',
              email: 's1@campus.edu',
              accountStatus: 'ACTIVE',
              roles: ['STUDENT'],
              permissions: [],
            },
            loading: false,
            activeRole: 'STUDENT',
            setActiveRole: vi.fn(),
            setUser: vi.fn(),
            refreshUser: vi.fn(),
            register: vi.fn(),
            login: vi.fn(),
            googleSignIn: vi.fn(),
            logout: vi.fn(),
          }}
        >
          <NotificationContext.Provider
            value={{
              unreadCount: 1,
              connected: true,
              refreshUnreadCount: vi.fn(),
              decrementUnread: vi.fn(),
              clearUnread: vi.fn(),
            }}
          >
            <NotificationsPage />
          </NotificationContext.Provider>
        </AuthContext.Provider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('New announcement: Exam Schedule')).toBeInTheDocument();
    });
    expect(screen.getByText('Live Socket Connected')).toBeInTheDocument();

    const emailCheckbox = screen.getByLabelText(/email notifications/i);
    await user.click(emailCheckbox);
    expect(await screen.findByText('Notification preferences updated.')).toBeInTheDocument();
  });
});
