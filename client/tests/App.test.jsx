import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../src/app/App.jsx';
import { AuthProvider } from '../src/features/auth/AuthContext.jsx';

function renderWithRouter(initialEntries = ['/']) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </MemoryRouter>
  );
}

describe('CampusOS Phase 5 Application Shell & Role Navigation', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('redirects unauthenticated users to login and validates form inputs', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        json: async () => ({
          success: false,
          error: { code: 'UNAUTHORIZED', message: 'Auth required' },
        }),
      })
    );

    const user = userEvent.setup();
    renderWithRouter(['/dashboard']);

    await waitFor(() => {
      expect(screen.getByText('Sign in to CampusOS')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /sign in/i }));
    expect(await screen.findByText('Enter a valid college email address')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Create Account' }));
    expect(screen.getByText('Create your CampusOS account')).toBeInTheDocument();
  });

  it('routes PENDING_VERIFICATION users who completed onboarding to pending verification gate', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          data: {
            user: {
              id: 'u1',
              name: 'Pending Student',
              email: 'pending@campus.edu',
              accountStatus: 'PENDING_VERIFICATION',
              hasCompletedOnboarding: true,
              roles: ['STUDENT'],
              permissions: [],
            },
          },
        }),
      })
    );

    renderWithRouter(['/dashboard']);

    await waitFor(() => {
      expect(screen.getByText('Account verification pending')).toBeInTheDocument();
    });
  });

  it('renders Student navigation for ACTIVE student and Admin navigation for SUPER_ADMIN', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          data: {
            user: {
              id: 'u2',
              name: 'Active Student',
              email: 'student@campus.edu',
              accountStatus: 'ACTIVE',
              hasCompletedOnboarding: true,
              roles: ['STUDENT'],
              permissions: ['ANNOUNCEMENT_READ'],
            },
          },
        }),
      })
    );

    const { unmount } = renderWithRouter(['/dashboard']);

    await waitFor(() => {
      expect(screen.getByText('Welcome back, Active Student')).toBeInTheDocument();
    });
    const studentNav = within(screen.getByRole('navigation', { name: 'Primary navigation' }));
    expect(studentNav.getByText('My Activities')).toBeInTheDocument();
    expect(studentNav.queryByText('Audit Logs')).not.toBeInTheDocument();

    unmount();

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          data: {
            user: {
              id: 'u3',
              name: 'Campus Admin',
              email: 'admin@campus.edu',
              accountStatus: 'ACTIVE',
              hasCompletedOnboarding: true,
              roles: ['SUPER_ADMIN'],
              permissions: ['USER_ADMIN'],
            },
          },
        }),
      })
    );

    renderWithRouter(['/dashboard']);

    await waitFor(() => {
      expect(screen.getByText('Welcome back, Campus Admin')).toBeInTheDocument();
    });
    const adminNav = within(screen.getByRole('navigation', { name: 'Primary navigation' }));
    expect(adminNav.getByRole('link', { name: /audit logs/i })).toBeInTheDocument();
    expect(adminNav.getByRole('link', { name: /settings/i })).toBeInTheDocument();
  });
});
