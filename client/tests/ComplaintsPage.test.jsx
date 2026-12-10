import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../src/features/auth/useAuth.js';
import { ComplaintsPage } from '../src/features/complaints/ComplaintsPage.jsx';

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
        <ComplaintsPage />
      </AuthContext.Provider>
    </MemoryRouter>
  );
}

describe('Phase 11 ComplaintsPage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders complaints table and opens timeline modal', async () => {
    const fetchMock = vi.fn().mockImplementation((url) => {
      const target = String(url);
      if (target.includes('/departments')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ success: true, data: { items: [] } }),
        });
      }
      if (target.includes('/complaints/c1')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            success: true,
            data: {
              complaint: {
                id: 'c1',
                ticketNumber: 'CMP-20261210-AA11BB',
                category: 'Lab Safety',
                privacyLevel: 'CONFIDENTIAL',
                status: 'IN_PROGRESS',
                description: 'Broken AC unit in lab.',
                reporter: { id: 'u1', name: 'Student One' },
                statusHistory: [
                  {
                    id: 'h1',
                    toStatus: 'SUBMITTED',
                    note: 'Complaint submitted',
                    createdAt: '2026-12-10T10:00:00.000Z',
                    changedBy: { name: 'Student One' },
                  },
                ],
                comments: [],
                permissions: { isReporter: true, canHandleStaffActions: false },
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
                id: 'c1',
                ticketNumber: 'CMP-20261210-AA11BB',
                category: 'Lab Safety',
                privacyLevel: 'CONFIDENTIAL',
                status: 'IN_PROGRESS',
                reporter: { id: 'u1', name: 'Student One' },
                department: { code: 'CSE' },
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
      permissions: ['COMPLAINT_CREATE'],
    });

    await waitFor(() => {
      expect(screen.getByText('CMP-20261210-AA11BB')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /track & discuss/i }));
    expect(await screen.findByText('Status Timeline')).toBeInTheDocument();
    expect(screen.getByText('Broken AC unit in lab.')).toBeInTheDocument();
  });
});
