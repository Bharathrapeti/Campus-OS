import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../src/features/auth/useAuth.js';
import { EventsPage } from '../src/features/events/EventsPage.jsx';

vi.mock('qrcode', () => ({
  default: {
    toDataURL: vi.fn().mockResolvedValue('data:image/png;base64,MOCKQR'),
  },
}));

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
        <EventsPage />
      </AuthContext.Provider>
    </MemoryRouter>
  );
}

describe('Phase 8 EventsPage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders discoverable events and opens QR pass modal in My Registrations tab', async () => {
    const fetchMock = vi.fn().mockImplementation((url) => {
      if (String(url).includes('/events/my/registrations')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            success: true,
            data: {
              items: [
                {
                  id: 'reg1',
                  status: 'REGISTERED',
                  checkInToken: 'opaque-token-123456',
                  checkedInAt: null,
                  certificate: null,
                  event: {
                    id: 'ev1',
                    title: 'AI Systems Hackathon',
                    venue: 'Main Auditorium',
                    startAt: '2026-12-15T10:00:00.000Z',
                  },
                },
              ],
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
                id: 'ev1',
                title: 'AI Systems Hackathon',
                description: 'Build campus solutions in 24 hours.',
                category: 'Hackathon',
                venue: 'Main Auditorium',
                status: 'PUBLISHED',
                capacity: 100,
                registeredCount: 40,
                remainingCapacity: 60,
                waitlistEnabled: true,
                isEligible: true,
                canManage: false,
                startAt: '2026-12-15T10:00:00.000Z',
                myRegistration: null,
              },
            ],
          },
        }),
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    renderWithAuth({
      id: 'stu1',
      name: 'Student One',
      email: 's1@campus.edu',
      accountStatus: 'ACTIVE',
      roles: ['STUDENT'],
      permissions: ['EVENT_READ', 'EVENT_REGISTER'],
    });

    await waitFor(() => {
      expect(screen.getByText('AI Systems Hackathon')).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /^register$/i })).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /my registrations & qr/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /show qr pass/i })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /show qr pass/i }));
    expect(await screen.findByAltText('Event check-in QR pass')).toBeInTheDocument();
    expect(screen.getByText('opaque-token-123456')).toBeInTheDocument();
  });
});
