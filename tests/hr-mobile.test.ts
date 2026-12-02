import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_APP_POLICIES,
  getDhakaDateString,
  getDhakaMinutesOfDay,
  haversineDistanceMeters,
  parseTimeToMinutes,
} from '../server/src/db/hrRepo.js';
import { generateToken, requireStrictAuth } from '../server/src/middleware/auth.js';
import { formatBDT, formatHMS, formatMinutes } from '../mobile/src/utils/format.ts';

describe('Asia/Dhaka & HR Geo Utilities', () => {
  it('computes Dhaka date string across UTC midnight boundary (UTC+6)', () => {
    // 2026-12-01 18:30:00 UTC === 2026-12-02 00:30:00 Asia/Dhaka
    const utcDate = new Date('2026-12-01T18:30:00.000Z');
    expect(getDhakaDateString(utcDate)).toBe('2026-12-02');
    expect(getDhakaMinutesOfDay(utcDate)).toBe(30);
  });

  it('parses HH:MM shift strings to minutes of day', () => {
    expect(parseTimeToMinutes('09:30')).toBe(570);
    expect(parseTimeToMinutes('18:15')).toBe(1095);
  });

  it('calculates haversine distance accurately', () => {
    expect(haversineDistanceMeters(22.8456, 89.5403, 22.8456, 89.5403)).toBe(0);
    // ~111.19 km per degree of latitude
    const dist = haversineDistanceMeters(22.0, 89.5, 23.0, 89.5);
    expect(dist).toBeGreaterThan(110000);
    expect(dist).toBeLessThan(112500);
  });

  it('keeps GPS optional by default in DEFAULT_APP_POLICIES', () => {
    expect(DEFAULT_APP_POLICIES.mobileAccessEnabled).toBe(true);
    expect(DEFAULT_APP_POLICIES.gpsRequired).toBe(false);
    expect(DEFAULT_APP_POLICIES.geofenceRadiusMeters).toBe(250);
  });
});

describe('Strict Mobile JWT Auth Middleware', () => {
  function mockRes() {
    const res: any = {
      statusCode: 200,
      body: null,
      status(code: number) {
        this.statusCode = code;
        return this;
      },
      json(payload: unknown) {
        this.body = payload;
        return this;
      },
    };
    return res;
  }

  it('rejects requests without Authorization Bearer header with 401', async () => {
    const req: any = { headers: {} };
    const res = mockRes();
    const next = vi.fn();

    await requireStrictAuth(req, res, next);
    expect(res.statusCode).toBe(401);
    expect(next).not.toHaveBeenCalled();
  });

  it('rejects tampered/invalid Bearer JWT with 401', async () => {
    const req: any = { headers: { authorization: 'Bearer invalid.jwt.token' } };
    const res = mockRes();
    const next = vi.fn();

    await requireStrictAuth(req, res, next);
    expect(res.statusCode).toBe(401);
    expect(next).not.toHaveBeenCalled();
  });

  it('generates a signed 3-part JWT via generateToken', () => {
    const token = generateToken(
      {
        id: 'user-1',
        name: 'Test Employee',
        email: 'emp@totodev.com',
        role: 'Employee',
        roleId: 'role-emp',
        status: 'Active',
      },
      'sess-123',
      '15m'
    );
    expect(token.split('.')).toHaveLength(3);
  });
});

describe('Mobile Formatters', () => {
  it('formats BDT currency, durations, and HMS timers', () => {
    expect(formatBDT(12500)).toBe('৳12,500');
    expect(formatMinutes(135)).toBe('2h 15m');
    expect(formatMinutes(45)).toBe('45m');
    expect(formatHMS(3661)).toBe('01:01:01');
  });
});
