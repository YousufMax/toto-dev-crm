import React, { useEffect, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Clock,
  Coffee,
  Settings2,
  Shield,
  Smartphone,
  Users,
  XCircle,
} from 'lucide-react';
import { api } from '../api';

export const HRControlView: React.FC = () => {
  const [subTab, setSubTab] = useState<'overview' | 'leaves' | 'shifts' | 'devices' | 'policies'>('overview');
  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState<{ workDate: string; stats: any; employees: any[] } | null>(null);
  const [leaves, setLeaves] = useState<any[]>([]);
  const [corrections, setCorrections] = useState<any[]>([]);
  const [shifts, setShifts] = useState<any[]>([]);
  const [holidays, setHolidays] = useState<any[]>([]);
  const [devices, setDevices] = useState<any[]>([]);
  const [policies, setPolicies] = useState<any>(null);
  const [savingPolicy, setSavingPolicy] = useState(false);

  // Holiday quick form
  const [holidayTitle, setHolidayTitle] = useState('');
  const [holidayDate, setHolidayDate] = useState('');

  const loadAll = async () => {
    setLoading(true);
    try {
      const [ov, lv, cor, sh, hol, dev, pol] = await Promise.all([
        api.getAttendanceOverview(),
        api.getAllLeaves(),
        api.getAttendanceCorrections(),
        api.getShifts(),
        api.getHolidays(),
        api.getMobileDevices(),
        api.getHRPolicies(),
      ]);
      setOverview(ov);
      setLeaves(lv.leaves || []);
      setCorrections(cor.corrections || []);
      setShifts(sh.shifts || []);
      setHolidays(hol.holidays || []);
      setDevices(dev.devices || []);
      setPolicies(pol.policies || null);
    } catch (err) {
      console.error('Failed to load HR Control Center:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleSavePolicies = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!policies) return;
    setSavingPolicy(true);
    try {
      const res = await api.updateHRPolicies(policies);
      setPolicies(res.policies);
      alert('Centralized HR & Mobile policies updated.');
    } catch (err: any) {
      alert(err.message || 'Failed to save policies');
    } finally {
      setSavingPolicy(false);
    }
  };

  const handleAddHoliday = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!holidayTitle.trim() || !holidayDate) return;
    await api.createHoliday({ title: holidayTitle.trim(), holidayDate, holidayType: 'Public' });
    setHolidayTitle('');
    setHolidayDate('');
    loadAll();
  };

  const stats = overview?.stats || {};

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
            <Users className="h-6 w-6 text-[#8b7dff]" />
            HR, Attendance &amp; Mobile App Control
          </h2>
          <p className="text-xs text-white/50 mt-0.5">
            Centralized control center for Employee Attendance, Leave Approvals, Shifts, Policies &amp; Mobile Devices
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-white/[0.08] bg-[#111113] p-1">
          {[
            { id: 'overview', label: 'Attendance' },
            { id: 'leaves', label: 'Leaves & Corrections' },
            { id: 'shifts', label: 'Shifts & Holidays' },
            { id: 'devices', label: 'Mobile Devices' },
            { id: 'policies', label: 'Policies' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id as any)}
              className={`rounded-xl px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                subTab === t.id
                  ? 'bg-[#8b7dff] text-white'
                  : 'text-white/60 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {loading && !overview ? (
        <div className="flex h-48 items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#8b7dff] border-t-transparent" />
        </div>
      ) : (
        <>
          {/* Attendance Overview */}
          {subTab === 'overview' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                {[
                  { label: 'Total Staff', val: stats.totalEmployees || 0, cls: 'text-white' },
                  { label: 'Present Today', val: stats.presentToday || 0, cls: 'text-emerald-400' },
                  { label: 'Absent Today', val: stats.absentToday || 0, cls: 'text-rose-400' },
                  { label: 'Working Now', val: stats.currentlyWorking || 0, cls: 'text-[#a59bff]' },
                  { label: 'On Break', val: stats.currentlyOnBreak || 0, cls: 'text-amber-400' },
                  { label: 'Pending Leaves', val: stats.pendingLeaveApplications || 0, cls: 'text-sky-400' },
                ].map((k) => (
                  <div key={k.label} className="rounded-2xl border border-white/[0.08] bg-[#111113] p-3.5">
                    <p className="text-[11px] text-white/50">{k.label}</p>
                    <p className={`mt-1 text-xl font-bold font-mono ${k.cls}`}>{k.val}</p>
                  </div>
                ))}
              </div>

              <div className="rounded-[20px] border border-white/[0.08] bg-[#111113] overflow-hidden">
                <div className="overflow-x-auto cd-scroll">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="border-b border-white/[0.07] bg-white/[0.02] text-[10.5px] uppercase tracking-wider text-white/45">
                      <tr>
                        <th className="py-3.5 px-4">Employee</th>
                        <th className="py-3.5 px-3">Department</th>
                        <th className="py-3.5 px-3">Live Status</th>
                        <th className="py-3.5 px-3">Check-In</th>
                        <th className="py-3.5 px-3">Check-Out</th>
                        <th className="py-3.5 px-4 text-right">Net Hours</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.05] text-white/85">
                      {(overview?.employees || []).map((emp) => (
                        <tr key={emp.userId} className="hover:bg-white/[0.03]">
                          <td className="py-3 px-4">
                            <div className="font-semibold text-white">{emp.name}</div>
                            <div className="text-[11px] text-white/45">{emp.designation}</div>
                          </td>
                          <td className="py-3 px-3 text-white/70">{emp.department}</td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10.5px] font-semibold ${
                                emp.state === 'WORKING' || emp.state === 'WORKING_AGAIN'
                                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                                  : emp.state === 'ON_BREAK'
                                  ? 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                                  : emp.state === 'CHECKED_OUT'
                                  ? 'border-blue-500/30 bg-blue-500/10 text-blue-300'
                                  : 'border-white/10 bg-white/5 text-white/50'
                              }`}
                            >
                              {emp.state.replace(/_/g, ' ')}
                            </span>
                            {emp.isLate && (
                              <span className="ml-1.5 rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-rose-300">
                                +{emp.lateMinutes}m Late
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 font-mono text-white/70">
                            {emp.checkInAt ? new Date(emp.checkInAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}
                          </td>
                          <td className="py-3 px-3 font-mono text-white/70">
                            {emp.checkOutAt ? new Date(emp.checkOutAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-semibold text-white">
                            {Math.floor((emp.netWorkMinutes || 0) / 60)}h {(emp.netWorkMinutes || 0) % 60}m
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* Leaves & Corrections */}
          {subTab === 'leaves' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="rounded-2xl border border-white/[0.08] bg-[#111113] p-5 space-y-3">
                <h3 className="text-sm font-bold text-white">Leave Applications</h3>
                {leaves.length === 0 ? (
                  <p className="text-xs text-white/40 py-6 text-center">No leave applications found.</p>
                ) : (
                  leaves.map((lv) => (
                    <div key={lv.id} className="rounded-xl border border-white/[0.07] bg-[#09090b] p-3.5 text-xs space-y-2">
                      <div className="flex items-center justify-between">
                        <div>
                          <span className="font-bold text-white">{lv.employee_name || lv.username}</span>
                          <span className="ml-2 text-[#a59bff] font-medium">{lv.leave_type_name}</span>
                        </div>
                        <span className="rounded-full bg-white/5 border border-white/10 px-2 py-0.5 text-[10px] font-semibold">
                          {lv.status}
                        </span>
                      </div>
                      <p className="text-white/60">
                        {String(lv.start_date).slice(0, 10)} to {String(lv.end_date).slice(0, 10)} ({lv.total_days} days)
                      </p>
                      <p className="text-white/80">{lv.reason}</p>
                      {lv.status === 'Pending' && (
                        <div className="flex gap-2 pt-1">
                          <button
                            type="button"
                            onClick={async () => {
                              await api.approveLeave(lv.id, 'Approved by Admin');
                              loadAll();
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600/20 border border-emerald-500/30 px-2.5 py-1 text-emerald-300 hover:bg-emerald-600/30"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await api.rejectLeave(lv.id, 'Rejected by Admin');
                              loadAll();
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-rose-600/20 border border-rose-500/30 px-2.5 py-1 text-rose-300 hover:bg-rose-600/30"
                          >
                            <XCircle className="h-3.5 w-3.5" /> Reject
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>

              <div className="rounded-2xl border border-white/[0.08] bg-[#111113] p-5 space-y-3">
                <h3 className="text-sm font-bold text-white">Attendance Correction Requests</h3>
                {corrections.length === 0 ? (
                  <p className="text-xs text-white/40 py-6 text-center">No correction requests.</p>
                ) : (
                  corrections.map((c) => (
                    <div key={c.id} className="rounded-xl border border-white/[0.07] bg-[#09090b] p-3.5 text-xs space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-white">{c.employee_name || c.username} — {c.correction_type}</span>
                        <span className="rounded-full bg-white/5 border border-white/10 px-2 py-0.5 text-[10px]">
                          {c.status}
                        </span>
                      </div>
                      <p className="text-white/60">Date: {String(c.work_date).slice(0, 10)}</p>
                      <p className="text-white/80">{c.reason}</p>
                      {c.status === 'Pending' && (
                        <div className="flex gap-2 pt-1">
                          <button
                            type="button"
                            onClick={async () => {
                              await api.reviewAttendanceCorrection(c.id, 'Approved', 'Approved by Admin');
                              loadAll();
                            }}
                            className="rounded-lg bg-emerald-600/20 border border-emerald-500/30 px-2.5 py-1 text-emerald-300"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await api.reviewAttendanceCorrection(c.id, 'Rejected', 'Rejected by Admin');
                              loadAll();
                            }}
                            className="rounded-lg bg-rose-600/20 border border-rose-500/30 px-2.5 py-1 text-rose-300"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* Shifts & Holidays */}
          {subTab === 'shifts' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="rounded-2xl border border-white/[0.08] bg-[#111113] p-5 space-y-3">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Clock className="h-4 w-4 text-[#8b7dff]" /> Configured Work Shifts
                </h3>
                {shifts.map((s) => (
                  <div key={s.id} className="rounded-xl border border-white/[0.07] bg-[#09090b] p-3.5 text-xs flex items-center justify-between">
                    <div>
                      <p className="font-bold text-white">{s.name}</p>
                      <p className="text-white/50 mt-0.5">
                        {s.start_time} – {s.end_time} &bull; Grace: {s.grace_minutes}m &bull; Break Max: {s.max_break_minutes}m
                      </p>
                    </div>
                    <span className="rounded-full bg-[#8b7dff]/15 px-2.5 py-0.5 text-[10px] font-semibold text-[#a59bff]">
                      {s.shift_type}
                    </span>
                  </div>
                ))}
              </div>

              <div className="rounded-2xl border border-white/[0.08] bg-[#111113] p-5 space-y-3">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-emerald-400" /> Holiday Calendar
                </h3>
                <form onSubmit={handleAddHoliday} className="flex gap-2 text-xs">
                  <input
                    type="text"
                    placeholder="Holiday Title"
                    value={holidayTitle}
                    onChange={(e) => setHolidayTitle(e.target.value)}
                    className="flex-1 rounded-xl border border-white/10 bg-[#09090b] px-3 py-2 text-white"
                  />
                  <input
                    type="date"
                    value={holidayDate}
                    onChange={(e) => setHolidayDate(e.target.value)}
                    className="rounded-xl border border-white/10 bg-[#09090b] px-3 py-2 text-white"
                  />
                  <button type="submit" className="rounded-xl bg-[#8b7dff] px-3.5 py-2 font-semibold text-white">
                    Add
                  </button>
                </form>
                <div className="space-y-2">
                  {holidays.map((h) => (
                    <div key={h.id} className="rounded-xl border border-white/[0.07] bg-[#09090b] p-3 text-xs flex justify-between">
                      <span className="font-semibold text-white">{h.title}</span>
                      <span className="font-mono text-white/60">{String(h.holiday_date).slice(0, 10)}</span>
                    </div>
                  ))}
                  {holidays.length === 0 && <p className="text-xs text-white/40 py-4 text-center">No holidays configured.</p>}
                </div>
              </div>
            </div>
          )}

          {/* Mobile Devices & Session Revocation */}
          {subTab === 'devices' && (
            <div className="rounded-[20px] border border-white/[0.08] bg-[#111113] overflow-hidden">
              <div className="p-4 border-b border-white/[0.07] flex items-center gap-2">
                <Smartphone className="h-4 w-4 text-[#8b7dff]" />
                <h3 className="text-sm font-bold text-white">Registered Mobile Devices &amp; Active Sessions</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="border-b border-white/[0.07] bg-white/[0.02] text-[10.5px] uppercase text-white/45">
                    <tr>
                      <th className="py-3 px-4">Employee</th>
                      <th className="py-3 px-3">Device / Platform</th>
                      <th className="py-3 px-3">Last Active</th>
                      <th className="py-3 px-3">Status</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05] text-white/85">
                    {devices.map((d) => (
                      <tr key={d.id}>
                        <td className="py-3 px-4 font-semibold text-white">{d.employee_name || d.username}</td>
                        <td className="py-3 px-3">{d.device_name} ({d.platform})</td>
                        <td className="py-3 px-3 font-mono text-white/60">
                          {new Date(d.last_active_at).toLocaleString()}
                        </td>
                        <td className="py-3 px-3">
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${d.revoked_at ? 'bg-rose-500/15 text-rose-300' : 'bg-emerald-500/15 text-emerald-300'}`}>
                            {d.revoked_at ? 'Revoked' : 'Active'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          {!d.revoked_at && (
                            <button
                              type="button"
                              onClick={async () => {
                                await api.revokeMobileDevice(d.id);
                                loadAll();
                              }}
                              className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/20"
                            >
                              Remote Logout
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                    {devices.length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-white/40">No mobile devices registered yet.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Centralized HR & GPS Policies */}
          {subTab === 'policies' && policies && (
            <form onSubmit={handleSavePolicies} className="rounded-2xl border border-white/[0.08] bg-[#111113] p-6 space-y-4 max-w-2xl text-xs">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Settings2 className="h-4 w-4 text-[#8b7dff]" /> Centralized Mobile &amp; Attendance Policy
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  { key: 'mobileAccessEnabled', label: 'Enable Mobile App Access' },
                  { key: 'gpsRequired', label: 'Require GPS for Check-In' },
                  { key: 'geofenceEnabled', label: 'Enforce Office Geofence' },
                  { key: 'autoApproveOvertime', label: 'Auto-Approve Overtime' },
                ].map((item) => (
                  <label key={item.key} className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-[#09090b] p-3 cursor-pointer">
                    <span className="text-white/85 font-medium">{item.label}</span>
                    <input
                      type="checkbox"
                      checked={Boolean(policies[item.key])}
                      onChange={(e) => setPolicies({ ...policies, [item.key]: e.target.checked })}
                      className="accent-[#8b7dff] h-4 w-4"
                    />
                  </label>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-white/50 mb-1">Office Latitude</label>
                  <input
                    type="number"
                    step="0.0001"
                    value={policies.officeLatitude}
                    onChange={(e) => setPolicies({ ...policies, officeLatitude: Number(e.target.value) })}
                    className="w-full rounded-xl border border-white/10 bg-[#09090b] px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-white/50 mb-1">Office Longitude</label>
                  <input
                    type="number"
                    step="0.0001"
                    value={policies.officeLongitude}
                    onChange={(e) => setPolicies({ ...policies, officeLongitude: Number(e.target.value) })}
                    className="w-full rounded-xl border border-white/10 bg-[#09090b] px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-white/50 mb-1">Geofence Radius (m)</label>
                  <input
                    type="number"
                    value={policies.geofenceRadiusMeters}
                    onChange={(e) => setPolicies({ ...policies, geofenceRadiusMeters: Number(e.target.value) })}
                    className="w-full rounded-xl border border-white/10 bg-[#09090b] px-3 py-2 text-white"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={savingPolicy}
                className="rounded-xl bg-[#8b7dff] px-5 py-2.5 font-semibold text-white hover:opacity-90"
              >
                {savingPolicy ? 'Saving...' : 'Save Centralized Policies'}
              </button>
            </form>
          )}
        </>
      )}
    </div>
  );
};
