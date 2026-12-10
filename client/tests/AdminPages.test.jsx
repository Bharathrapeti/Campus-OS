import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DepartmentsAdminPage } from '../src/features/admin/DepartmentsAdminPage.jsx';
import { AuthContext } from '../src/features/auth/useAuth.js';
import { ProfilePage } from '../src/features/profile/ProfilePage.jsx';

function renderWithAuth(ui, user) {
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
        {ui}
      </AuthContext.Provider>
    </MemoryRouter>
  );
}

describe('Phase 6 Profile & Department Admin Pages', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders ProfilePage with read-only identifier and saves permitted edits', async () => {
    const profileUser = {
      id: 'stu1',
      name: 'Ananya Verma',
      email: 'ananya@campus.edu',
      accountStatus: 'ACTIVE',
      emailVerified: true,
      hasCompletedOnboarding: true,
      roles: ['STUDENT'],
      permissions: ['PROFILE_UPDATE_SELF'],
      roleAssignments: [{ roleName: 'STUDENT', departmentId: null, clubId: null }],
      studentProfile: {
        studentIdentifier: '2024CSE011',
        academicYear: 2,
        programme: 'B.Tech CSE',
        bio: 'Initial bio',
        interests: ['AI'],
        skills: ['React'],
        department: { id: 'd1', name: 'Computer Science', code: 'CSE' },
      },
    };

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: true, data: { user: profileUser } }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: true,
          data: { user: { ...profileUser, name: 'Ananya V.' } },
        }),
      });
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    renderWithAuth(<ProfilePage />, profileUser);

    await waitFor(() => {
      expect(screen.getByText('2024CSE011')).toBeInTheDocument();
    });

    const nameInput = screen.getByLabelText(/display name/i);
    await user.clear(nameInput);
    await user.type(nameInput, 'Ananya V.');
    await user.click(screen.getByRole('button', { name: /save permitted changes/i }));

    await waitFor(() => {
      expect(screen.getByText('Profile details saved successfully.')).toBeInTheDocument();
    });
  });

  it('renders DepartmentsAdminPage and opens Create Department modal for SUPER_ADMIN', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          success: true,
          data: {
            items: [{ id: 'd1', name: 'Computer Science', code: 'CSE', isActive: true }],
          },
        }),
      })
    );

    const user = userEvent.setup();
    renderWithAuth(<DepartmentsAdminPage />, {
      id: 'adm1',
      name: 'Super Admin',
      email: 'admin@campus.edu',
      accountStatus: 'ACTIVE',
      roles: ['SUPER_ADMIN'],
    });

    await waitFor(() => {
      expect(screen.getByText('Computer Science')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /add department/i }));
    expect(screen.getByRole('dialog')).toHaveTextContent('Create Department');
  });
});
