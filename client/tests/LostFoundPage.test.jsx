import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../src/features/auth/useAuth.js';
import { LostFoundPage } from '../src/features/lost-found/LostFoundPage.jsx';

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
        <LostFoundPage />
      </AuthContext.Provider>
    </MemoryRouter>
  );
}

describe('Phase 10 LostFoundPage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders listings and displays possible match disclaimer in item detail modal', async () => {
    const fetchMock = vi.fn().mockImplementation((url) => {
      const target = String(url);
      if (target.includes('/matches')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            success: true,
            data: {
              disclaimer: 'Possible match suggested by rule-based comparison.',
              items: [],
            },
          }),
        });
      }
      if (target.includes('/lost-found/lf1')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            success: true,
            data: {
              item: {
                id: 'lf1',
                type: 'FOUND',
                title: 'Blue Water Bottle',
                category: 'Accessories',
                description: 'Found near Lecture Hall 3.',
                location: 'Lecture Hall 3',
                incidentDate: '2026-12-10T00:00:00.000Z',
                status: 'OPEN',
                reporter: { id: 'u2', name: 'Alex' },
                isReporter: false,
                claims: [],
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
                id: 'lf1',
                type: 'FOUND',
                title: 'Blue Water Bottle',
                category: 'Accessories',
                description: 'Found near Lecture Hall 3.',
                location: 'Lecture Hall 3',
                incidentDate: '2026-12-10T00:00:00.000Z',
                status: 'OPEN',
                reporter: { id: 'u2', name: 'Alex' },
              },
            ],
          },
        }),
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    renderWithAuth({
      id: 'u1',
      name: 'Student One',
      email: 's1@campus.edu',
      accountStatus: 'ACTIVE',
      roles: ['STUDENT'],
      permissions: ['LOST_FOUND_CREATE'],
    });

    await waitFor(() => {
      expect(screen.getByText('Blue Water Bottle')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /inspect & possible matches/i }));
    expect(
      await screen.findByText('Possible match suggested by rule-based comparison.')
    ).toBeInTheDocument();
  });
});
