import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../src/features/auth/useAuth.js';
import { ClubsPage } from '../src/features/clubs/ClubsPage.jsx';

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
        <ClubsPage />
      </AuthContext.Provider>
    </MemoryRouter>
  );
}

describe('Phase 9 ClubsPage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders discoverable clubs and lets coordinator open application review modal', async () => {
    const fetchMock = vi.fn().mockImplementation((url) => {
      if (String(url).includes('/applications')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            success: true,
            data: {
              items: [
                {
                  id: 'app1',
                  user: { id: 'u9', name: 'Riya Patel', email: 'riya@campus.edu' },
                },
              ],
            },
          }),
        });
      }
      if (String(url).includes('/members')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ success: true, data: { items: [] } }),
        });
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({
          success: true,
          data: {
            items: [
              {
                id: 'c1',
                name: 'Robotics Guild',
                category: 'Technical',
                description: 'Autonomous systems and hardware prototyping.',
                status: 'ACTIVE',
                memberCount: 12,
                canManage: true,
                myMembership: null,
              },
            ],
          },
        }),
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    renderWithAuth({
      id: 'coord1',
      name: 'Coordinator One',
      email: 'coord@campus.edu',
      accountStatus: 'ACTIVE',
      roles: ['CLUB_COORDINATOR'],
      permissions: ['CLUB_MANAGE_ASSIGNED'],
    });

    await waitFor(() => {
      expect(screen.getByText('Robotics Guild')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /manage club/i }));
    expect(await screen.findByText('Riya Patel')).toBeInTheDocument();
  });
});
