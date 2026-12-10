import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../src/features/auth/useAuth.js';
import { OpportunitiesPage } from '../src/features/opportunities/OpportunitiesPage.jsx';

describe('Phase 12 OpportunitiesPage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders opportunities with explainable rule-based match reasons', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          success: true,
          data: {
            items: [
              {
                id: 'opp1',
                provider: 'Campus Lab',
                title: 'Full-Stack Research Intern',
                description: 'Build web tools with React.',
                type: 'INTERNSHIP',
                isRemote: true,
                applicationUrl: 'https://example.edu/apply',
                deadline: '2026-12-30T00:00:00.000Z',
                status: 'PUBLISHED',
                skills: ['React'],
                isBookmarked: false,
                myApplication: null,
                matchScore: 85,
                matchReasons: [
                  'Matches 1 required skill(s): React',
                  'Eligible for your department (CSE)',
                ],
              },
            ],
          },
        }),
      })
    );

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
              permissions: ['OPPORTUNITY_READ'],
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
          <OpportunitiesPage />
        </AuthContext.Provider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Full-Stack Research Intern')).toBeInTheDocument();
    });
    expect(screen.getByText(/Rule-Based Match \(85%\)/)).toBeInTheDocument();
  });
});
