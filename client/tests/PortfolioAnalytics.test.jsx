import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ActivitiesPortfolioPage } from '../src/features/achievements/ActivitiesPortfolioPage.jsx';
import { ReportsAnalyticsPage } from '../src/features/admin/ReportsAnalyticsPage.jsx';
import { AuthContext } from '../src/features/auth/useAuth.js';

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

describe('Phase 14 Portfolio & Analytics Pages', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders verified achievements in ActivitiesPortfolioPage', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          success: true,
          data: {
            achievements: [
              {
                id: 'ach1',
                title: 'Best Capstone Project',
                category: 'Academic Award',
                sourceType: 'DepartmentAward',
                verificationStatus: 'VERIFIED',
                isPublic: true,
                issuedAt: '2026-12-10T10:00:00.000Z',
                issuer: { name: 'Dr. Rao' },
              },
            ],
            certificates: [],
            activities: [],
          },
        }),
      })
    );

    renderWithAuth(<ActivitiesPortfolioPage />, {
      id: 's1',
      name: 'Student One',
      email: 's1@campus.edu',
      accountStatus: 'ACTIVE',
      roles: ['STUDENT'],
      permissions: [],
    });

    await waitFor(() => {
      expect(screen.getByText('Best Capstone Project')).toBeInTheDocument();
    });
    expect(screen.getByText('VERIFIED')).toBeInTheDocument();
  });

  it('renders live KPI metrics in ReportsAnalyticsPage for SUPER_ADMIN', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url) => {
        const target = String(url);
        if (target.includes('/analytics/overview')) {
          return Promise.resolve({
            ok: true,
            json: async () => ({
              success: true,
              data: {
                metrics: {
                  activeUsersCount: 42,
                  pendingVerificationCount: 3,
                  eventsCount: 5,
                  totalRegistrations: 80,
                  totalAttendances: 64,
                  attendanceRatePercent: 80,
                  activeClubsCount: 4,
                  activeClubMembershipsCount: 25,
                  complaintsTotal: 6,
                  complaintsResolved: 5,
                  complaintsOpen: 1,
                  avgComplaintResolutionHours: 14.2,
                },
                departmentalParticipation: [],
              },
            }),
          });
        }
        return Promise.resolve({
          ok: true,
          json: async () => ({ success: true, data: { items: [] } }),
        });
      })
    );

    renderWithAuth(<ReportsAnalyticsPage />, {
      id: 'adm1',
      name: 'Super Admin',
      email: 'admin@campus.edu',
      accountStatus: 'ACTIVE',
      roles: ['SUPER_ADMIN'],
      permissions: ['ANALYTICS_VIEW_CAMPUS'],
    });

    await waitFor(() => {
      expect(screen.getByText('42')).toBeInTheDocument();
    });
    expect(screen.getByText('80%')).toBeInTheDocument();
  });
});
