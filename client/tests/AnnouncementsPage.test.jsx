import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AnnouncementsPage } from '../src/features/announcements/AnnouncementsPage.jsx';
import { AuthContext } from '../src/features/auth/useAuth.js';

function renderWithAuth(user) {
  return render(
    <MemoryRouter>
      <AuthContext.Provider
        value={{
          user,
          loading: false,
          activeRole: user.roles[0],
          setActiveRole: vi.fn(),
          setUser: vi.fn(),
          refreshUser: vi.fn(),
          register: vi.fn(),
          login: vi.fn(),
          googleSignIn: vi.fn(),
          logout: vi.fn(),
        }}
      >
        <AnnouncementsPage />
      </AuthContext.Provider>
    </MemoryRouter>
  );
}

describe('Phase 7 AnnouncementsPage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders targeted announcements feed for students and opens full notice modal', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          success: true,
          data: {
            items: [
              {
                id: 'a1',
                title: 'Semester Registration Window',
                body: 'Complete course registration before Friday 5 PM.',
                category: 'Academic',
                priority: 'HIGH',
                status: 'PUBLISHED',
                createdAt: '2026-12-10T10:00:00.000Z',
                author: { id: 'f1', name: 'Dr. Rao' },
                audiences: [{ id: 'aud1', audienceType: 'ALL' }],
                attachments: [],
              },
            ],
          },
        }),
      })
    );

    const user = userEvent.setup();
    renderWithAuth({
      id: 's1',
      name: 'Student One',
      email: 's1@campus.edu',
      accountStatus: 'ACTIVE',
      roles: ['STUDENT'],
      permissions: ['ANNOUNCEMENT_READ'],
    });

    await waitFor(() => {
      expect(screen.getByText('Semester Registration Window')).toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: /new announcement/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /read full notice/i }));
    expect(screen.getByRole('dialog')).toHaveTextContent('Semester Registration Window');
  });

  it('shows composer and approval queue tabs for authorized administrators', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ success: true, data: { items: [] } }),
      })
    );

    const user = userEvent.setup();
    renderWithAuth({
      id: 'adm1',
      name: 'Super Admin',
      email: 'admin@campus.edu',
      accountStatus: 'ACTIVE',
      roles: ['SUPER_ADMIN'],
      permissions: [
        'ANNOUNCEMENT_READ',
        'ANNOUNCEMENT_CREATE',
        'ANNOUNCEMENT_APPROVE',
        'ANNOUNCEMENT_PUBLISH',
      ],
    });

    await waitFor(() => {
      expect(screen.getByRole('tab', { name: 'Approval Queue' })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /new announcement/i }));
    expect(screen.getByRole('dialog')).toHaveTextContent('Compose Announcement');
  });
});
