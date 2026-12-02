import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import http from 'http';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

import { postgresAuthRepo } from '../src/db/authRepo.js';
import { postgresHRRepo } from '../src/db/hrRepo.js';
import { query } from '../src/db/postgres.js';
import { mobileAuthRouter } from '../src/routes/mobileAuth.js';
import { attendanceRouter } from '../src/routes/attendance.js';
import { leavesRouter } from '../src/routes/leaves.js';
import { hrRouter } from '../src/routes/hr.js';

describe('TOTO CRM — Mobile & HR Full E2E Integration Suite (Phase 14)', () => {
  let server: http.Server;
  let baseUrl = '';
  const ts = Date.now();
  const adminUsername = `mobile_admin_${ts}`;
  const empUsername = `mobile_emp_${ts}`;
  const disabledUsername = `mobile_disabled_${ts}`;
  const testPassword = 'TestPassword123!';

  let adminUserId = '';
  let empUserId = '';
  let disabledUserId = '';

  let adminToken = '';
  let adminRefresh = '';
  let empToken = '';
  let empRefresh = '';

  beforeAll(async () => {
    await postgresAuthRepo.initSchema();
    await postgresHRRepo.initSchema();

    const roles = await postgresAuthRepo.getRoles();
    const superRole = roles.find((r) => r.name === 'Super Admin') || roles[0];
    const empRole = roles.find((r) => r.name === 'Employee') || roles[roles.length - 1] || superRole;

    const adminUser = await postgresAuthRepo.createUser({
      username: adminUsername,
      name: 'Mobile Admin Test',
      email: `${adminUsername}@totodev.test`,
      password: testPassword,
      roleId: superRole.id,
      role: superRole.name,
      status: 'Active',
    });
    adminUserId = adminUser.id;

    const empUser = await postgresAuthRepo.createUser({
      username: empUsername,
      name: 'Mobile Employee Test',
      email: `${empUsername}@totodev.test`,
      password: testPassword,
      roleId: empRole.id,
      role: empRole.name,
      status: 'Active',
    });
    empUserId = empUser.id;

    const disUser = await postgresAuthRepo.createUser({
      username: disabledUsername,
      name: 'Disabled User Test',
      email: `${disabledUsername}@totodev.test`,
      password: testPassword,
      roleId: empRole.id,
      role: empRole.name,
      status: 'Inactive',
    });
    disabledUserId = disUser.id;

    const app = express();
    app.use(express.json());
    app.use('/api/mobile', mobileAuthRouter);
    app.use('/api/attendance', attendanceRouter);
    app.use('/api/leaves', leavesRouter);
    app.use('/api/hr', hrRouter);

    await new Promise<void>((resolve) => {
      server = app.listen(0, () => {
        const addr = server.address() as any;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    for (const uid of [adminUserId, empUserId, disabledUserId]) {
      if (!uid) continue;
      await query('DELETE FROM break_sessions WHERE user_id = $1', [uid]).catch(() => {});
      await query('DELETE FROM attendance_sessions WHERE user_id = $1', [uid]).catch(() => {});
      await query('DELETE FROM leave_requests WHERE user_id = $1', [uid]).catch(() => {});
      await query('DELETE FROM leave_balances WHERE user_id = $1', [uid]).catch(() => {});
      await query('DELETE FROM mobile_devices WHERE user_id = $1', [uid]).catch(() => {});
      await query('DELETE FROM users WHERE id = $1', [uid]).catch(() => {});
    }
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  // --- 1. Authentication & Security ---
  it('rejects unauthenticated requests to strict mobile/HR endpoints with 401', async () => {
    const endpoints = [
      '/api/attendance/today',
      '/api/attendance/summary',
      '/api/attendance/break/history',
      '/api/leaves',
      '/api/hr/employee/dashboard',
      '/api/mobile/devices',
    ];
    for (const ep of endpoints) {
      const res = await fetch(`${baseUrl}${ep}`);
      expect(res.status).toBe(401);
    }
  });

  it('rejects invalid credentials (401) and disabled accounts (403)', async () => {
    const badRes = await fetch(`${baseUrl}/api/mobile/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        usernameOrEmail: adminUsername,
        password: 'WrongPassword!',
        deviceId: 'test-dev-admin',
      }),
    });
    expect(badRes.status).toBe(401);

    const disRes = await fetch(`${baseUrl}/api/mobile/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        usernameOrEmail: disabledUsername,
        password: testPassword,
        deviceId: 'test-dev-dis',
      }),
    });
    expect(disRes.status).toBe(403);
  });

  it('authenticates admin & employee and rotates refresh tokens securely', async () => {
    const login = async (usernameOrEmail: string, deviceId: string) => {
      const res = await fetch(`${baseUrl}/api/mobile/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          usernameOrEmail,
          password: testPassword,
          deviceId,
          deviceName: 'Vitest Runner',
          platform: 'android',
        }),
      });
      expect(res.status).toBe(200);
      return res.json();
    };

    const aBody = await login(adminUsername, 'test-dev-admin');
    adminToken = aBody.accessToken;
    adminRefresh = aBody.refreshToken;

    const eBody = await login(empUsername, 'test-dev-emp');
    empToken = eBody.accessToken;
    empRefresh = eBody.refreshToken;

    // Rotate employee refresh token and ensure old token cannot be reused
    const rotRes = await fetch(`${baseUrl}/api/mobile/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: empRefresh, deviceId: 'test-dev-emp' }),
    });
    expect(rotRes.status).toBe(200);
    const rotBody = await rotRes.json();
    expect(rotBody.refreshToken).not.toBe(empRefresh);

    const reuseRes = await fetch(`${baseUrl}/api/mobile/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: empRefresh, deviceId: 'test-dev-emp' }),
    });
    expect(reuseRes.status).toBe(401);

    empToken = rotBody.accessToken;
    empRefresh = rotBody.refreshToken;
  });

  // --- 2. Attendance State Machine & Breaks ---
  it('enforces attendance state machine (check-in, duplicate, break, check-out)', async () => {
    const headers = {
      Authorization: `Bearer ${empToken}`,
      'Content-Type': 'application/json',
    };

    // Cannot start break before check-in
    const preBreak = await fetch(`${baseUrl}/api/attendance/break/start`, {
      method: 'POST',
      headers,
      body: JSON.stringify({}),
    });
    expect(preBreak.status).toBe(400);

    // Check-In
    const ci = await fetch(`${baseUrl}/api/attendance/check-in`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ notes: 'Test check-in' }),
    });
    expect(ci.status).toBe(201);
    const ciBody = await ci.json();
    expect(ciBody.session.state).toBe('WORKING');

    // Duplicate Check-In -> 409
    const dupCi = await fetch(`${baseUrl}/api/attendance/check-in`, {
      method: 'POST',
      headers,
      body: JSON.stringify({}),
    });
    expect(dupCi.status).toBe(409);

    // Break Start -> ON_BREAK
    const bs = await fetch(`${baseUrl}/api/attendance/break/start`, {
      method: 'POST',
      headers,
      body: JSON.stringify({}),
    });
    expect(bs.status).toBe(201);
    expect((await bs.json()).session.state).toBe('ON_BREAK');

    // Duplicate Break Start -> 409
    const dupBs = await fetch(`${baseUrl}/api/attendance/break/start`, {
      method: 'POST',
      headers,
      body: JSON.stringify({}),
    });
    expect(dupBs.status).toBe(409);

    // Break End -> WORKING
    const be = await fetch(`${baseUrl}/api/attendance/break/end`, {
      method: 'POST',
      headers,
    });
    expect(be.status).toBe(200);
    expect((await be.json()).session.state).toBe('WORKING_AGAIN');

    // Break History
    const bh = await fetch(`${baseUrl}/api/attendance/break/history`, { headers });
    expect(bh.status).toBe(200);
    const bhBody = await bh.json();
    expect(bhBody.breaks.length).toBeGreaterThanOrEqual(1);

    // Check-Out -> CHECKED_OUT
    const co = await fetch(`${baseUrl}/api/attendance/check-out`, {
      method: 'POST',
      headers,
      body: JSON.stringify({}),
    });
    expect(co.status).toBe(200);
    expect((await co.json()).session.state).toBe('CHECKED_OUT');

    // Duplicate Check-Out -> 409
    const dupCo = await fetch(`${baseUrl}/api/attendance/check-out`, {
      method: 'POST',
      headers,
      body: JSON.stringify({}),
    });
    expect(dupCo.status).toBe(409);

    // Monthly Summary
    const sumRes = await fetch(`${baseUrl}/api/attendance/summary`, { headers });
    expect(sumRes.status).toBe(200);
    const sumBody = await sumRes.json();
    expect(Number(sumBody.summary.present_days)).toBeGreaterThanOrEqual(1);
  });

  // --- 3. Leave Workflow & Cross-Employee Security ---
  it('enforces leave workflow, overlap detection, balance deduction, and RBAC', async () => {
    const empHeaders = {
      Authorization: `Bearer ${empToken}`,
      'Content-Type': 'application/json',
    };
    const adminHeaders = {
      Authorization: `Bearer ${adminToken}`,
      'Content-Type': 'application/json',
    };

    const typesRes = await fetch(`${baseUrl}/api/leaves/types`, { headers: empHeaders });
    const typesBody = await typesRes.json();
    const leaveTypeId = typesBody.leaveTypes[0].id;

    // Apply Leave
    const applyRes = await fetch(`${baseUrl}/api/leaves/apply`, {
      method: 'POST',
      headers: empHeaders,
      body: JSON.stringify({
        leaveTypeId,
        startDate: '2026-12-20',
        endDate: '2026-12-21',
        reason: 'Family event',
      }),
    });
    expect(applyRes.status).toBe(201);
    const leaveId = (await applyRes.json()).leave.id;

    // Overlapping Leave -> 409
    const overlapRes = await fetch(`${baseUrl}/api/leaves/apply`, {
      method: 'POST',
      headers: empHeaders,
      body: JSON.stringify({
        leaveTypeId,
        startDate: '2026-12-21',
        endDate: '2026-12-22',
        reason: 'Overlap test',
      }),
    });
    expect(overlapRes.status).toBe(409);

    // Employee cannot approve own leave -> 403
    const empApprove = await fetch(`${baseUrl}/api/leaves/${leaveId}/approve`, {
      method: 'POST',
      headers: empHeaders,
      body: JSON.stringify({}),
    });
    expect(empApprove.status).toBe(403);

    // Admin approves leave -> Balance updated
    const admApprove = await fetch(`${baseUrl}/api/leaves/${leaveId}/approve`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ note: 'Approved in test' }),
    });
    expect(admApprove.status).toBe(200);

    const balRes = await fetch(`${baseUrl}/api/leaves/balance?year=2026`, { headers: empHeaders });
    const balBody = await balRes.json();
    const matchedBal = balBody.balances.find((b: any) => b.leave_type_id === leaveTypeId);
    expect(Number(matchedBal.used_days)).toBeGreaterThanOrEqual(2);

    // Apply second leave and test self-cancel
    const apply2 = await fetch(`${baseUrl}/api/leaves/apply`, {
      method: 'POST',
      headers: empHeaders,
      body: JSON.stringify({
        leaveTypeId,
        startDate: '2026-12-28',
        endDate: '2026-12-28',
        reason: 'Cancel test',
      }),
    });
    expect(apply2.status).toBe(201);
    const leave2Id = (await apply2.json()).leave.id;

    // Cross-employee cancel attempt by admin (not owner) -> 403/404
    const otherCancel = await fetch(`${baseUrl}/api/leaves/${leave2Id}/cancel`, {
      method: 'POST',
      headers: adminHeaders,
    });
    expect([403, 404]).toContain(otherCancel.status);

    // Owner cancels own pending leave -> 200
    const selfCancel = await fetch(`${baseUrl}/api/leaves/${leave2Id}/cancel`, {
      method: 'POST',
      headers: empHeaders,
    });
    expect(selfCancel.status).toBe(200);
  });

  // --- 4. Admin HR Endpoints & Logout Revocation ---
  it('supports admin break-types, holidays, leave-types, and revokes session on logout', async () => {
    const adminHeaders = {
      Authorization: `Bearer ${adminToken}`,
      'Content-Type': 'application/json',
    };

    const btRes = await fetch(`${baseUrl}/api/hr/break-types`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ name: `Coffee_${ts}`, maxMinutes: 15, isPaid: true }),
    });
    expect(btRes.status).toBe(201);
    const btId = (await btRes.json()).breakType.id;
    await query('DELETE FROM break_types WHERE id = $1', [btId]);

    const holRes = await fetch(`${baseUrl}/api/hr/holidays`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ title: `TestHoliday_${ts}`, holidayDate: '2026-12-31' }),
    });
    expect(holRes.status).toBe(201);
    const holId = (await holRes.json()).holiday.id;

    const delHol = await fetch(`${baseUrl}/api/hr/holidays/${holId}`, {
      method: 'DELETE',
      headers: adminHeaders,
    });
    expect(delHol.status).toBe(200);

    // Logout revokes refresh token
    const logoutRes = await fetch(`${baseUrl}/api/mobile/auth/logout`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ deviceId: 'test-dev-admin' }),
    });
    expect(logoutRes.status).toBe(200);

    const postLogoutRefresh = await fetch(`${baseUrl}/api/mobile/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: adminRefresh, deviceId: 'test-dev-admin' }),
    });
    expect(postLogoutRefresh.status).toBe(401);
  });
});
