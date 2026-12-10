import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../src/app.js';

describe('CampusOS API baseline', () => {
  it('GET /api/v1/health returns 200 and service status envelope', async () => {
    const response = await request(app).get('/api/v1/health');

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data).toMatchObject({
      status: 'ok',
      service: 'campusos-api',
    });
    expect(typeof response.body.data.timestamp).toBe('string');
  });

  it('returns consistent 404 envelope for unknown routes', async () => {
    const response = await request(app).get('/api/v1/unknown-route');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      success: false,
      error: {
        code: 'NOT_FOUND',
        message: 'Route not found: GET /api/v1/unknown-route',
      },
    });
  });
});
