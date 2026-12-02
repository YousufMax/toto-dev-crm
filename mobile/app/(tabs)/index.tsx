import React, { useCallback, useEffect, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  Pressable,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  Bell,
  Calendar,
  Clock,
  Coffee,
  QrCode,
  WifiOff,
  ArrowRight,
} from 'lucide-react-native';
import { mobileApi } from '../../src/api/client';
import { useAuth } from '../../src/context/AuthContext';
import { offlineCache } from '../../src/services/offlineCache';
import { MiniBarChart, ProgressRing } from '../../src/components/SvgRings';
import { colors, radii, spacing } from '../../src/theme/tokens';
import { EmployeeDashboardPayload } from '../../src/types';
import {
  formatDateDhaka,
  formatHMS,
  formatMinutes,
  formatTimeDhaka,
} from '../../src/utils/format';

export default function HomeDashboardScreen() {
  const { user, isOnline } = useAuth();
  const router = useRouter();
  const [data, setData] = useState<EmployeeDashboardPayload | null>(null);
  const [cachedAt, setCachedAt] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);

  const load = useCallback(async () => {
    try {
      const payload = await mobileApi.getEmployeeDashboard();
      setData(payload);
      setCachedAt(null);
      await offlineCache.set('employee_dashboard', payload);
    } catch {
      const cached = await offlineCache.get<EmployeeDashboardPayload>(
        'employee_dashboard'
      );
      if (cached) {
        setData(cached.data);
        setCachedAt(cached.updatedAt);
      }
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  const session = data?.today?.session ?? null;
  const activeBreak = data?.today?.activeBreak ?? null;

  useEffect(() => {
    const compute = () => {
      if (!session || session.status === 'checked_out') {
        setElapsedSec((session?.total_work_minutes || 0) * 60);
        return;
      }
      const startMs = new Date(session.check_in_time).getTime();
      const nowMs = Date.now();
      const totalBreakSec = (session.total_break_minutes || 0) * 60;
      const activeBreakSec = activeBreak
        ? Math.max(0, (nowMs - new Date(activeBreak.start_time).getTime()) / 1000)
        : 0;
      setElapsedSec(
        Math.max(0, (nowMs - startMs) / 1000 - totalBreakSec - activeBreakSec)
      );
    };
    compute();
    const timer = setInterval(compute, 1000);
    return () => clearInterval(timer);
  }, [session, activeBreak]);

  const monthly = data?.monthlySummary;
  const targetMinutes = 22 * 8 * 60;
  const monthProgress = monthly
    ? Math.min(1, (monthly.totalWorkMinutes || 0) / targetMinutes)
    : 0;

  const statusColor =
    session?.status === 'checked_in'
      ? colors.success
      : session?.status === 'on_break'
      ? colors.warning
      : session?.status === 'checked_out'
      ? colors.info
      : colors.textMuted;

  const statusText =
    session?.status === 'checked_in'
      ? 'Checked In'
      : session?.status === 'on_break'
      ? 'On Break'
      : session?.status === 'checked_out'
      ? 'Shift Completed'
      : 'Not Checked In';

  const totalLeaveRemaining = (data?.leaveBalances || []).reduce(
    (sum, b) => sum + Number(b.remaining_days || 0),
    0
  );

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.accent}
          />
        }
      >
        <View style={styles.header}>
          <View>
            <Text style={styles.greeting}>
              Welcome back, {data?.employee?.name || user?.name || 'Team'}
            </Text>
            <Text style={styles.roleTag}>
              {user?.role || 'Employee'} · Asia/Dhaka
            </Text>
          </View>
          <View style={styles.headerActions}>
            <Pressable
              style={styles.iconBtn}
              onPress={() => router.push('/scanner')}
            >
              <QrCode size={18} color={colors.text} />
            </Pressable>
            <Pressable
              style={styles.iconBtn}
              onPress={() => router.push('/notifications')}
            >
              <Bell size={18} color={colors.text} />
              {(data?.unreadNotifications || 0) > 0 ? (
                <View style={styles.badgeDot} />
              ) : null}
            </Pressable>
          </View>
        </View>

        {!isOnline || cachedAt ? (
          <View style={styles.offlineBanner}>
            <WifiOff size={15} color={colors.warning} />
            <Text style={styles.offlineText}>
              {!isOnline
                ? 'Offline mode — showing cached workspace data'
                : `Cached snapshot from ${formatTimeDhaka(cachedAt)}`}
            </Text>
          </View>
        ) : null}

        {/* Live Attendance Card */}
        <View style={styles.heroCard}>
          <View style={styles.heroTop}>
            <View style={[styles.statusPill, { borderColor: statusColor }]}>
              <View style={[styles.statusDot, { backgroundColor: statusColor }]} />
              <Text style={[styles.statusPillText, { color: statusColor }]}>
                {statusText}
              </Text>
            </View>
            <Text style={styles.shiftText}>
              {data?.today?.shift?.name || 'Standard Shift'}
            </Text>
          </View>

          <Text style={styles.timerValue}>{formatHMS(elapsedSec)}</Text>
          <Text style={styles.timerSub}>
            {session
              ? `In at ${formatTimeDhaka(session.check_in_time)}${
                  session.check_out_time
                    ? ` · Out at ${formatTimeDhaka(session.check_out_time)}`
                    : ''
                }`
              : 'Tap below to record today’s attendance'}
          </Text>

          <Pressable
            style={styles.heroActionBtn}
            onPress={() => router.push('/(tabs)/attendance')}
          >
            <Clock size={16} color="#fff" />
            <Text style={styles.heroActionText}>
              {!session
                ? 'Check In Now'
                : session.status === 'on_break'
                ? 'Manage Active Break'
                : session.status === 'checked_in'
                ? 'Break or Check Out'
                : 'View Attendance Details'}
            </Text>
            <ArrowRight size={16} color="#fff" />
          </Pressable>
        </View>

        {/* Monthly Progress + Mini Chart */}
        <View style={styles.statsRow}>
          <View style={[styles.card, styles.statCard]}>
            <ProgressRing
              progress={monthProgress}
              label={`${monthly?.presentDays ?? 0}d`}
              sublabel="Present"
            />
            <View style={styles.statMeta}>
              <Text style={styles.statTitle}>Monthly Hours</Text>
              <Text style={styles.statBig}>
                {formatMinutes(monthly?.totalWorkMinutes)}
              </Text>
              <Text style={styles.statSub}>
                Late: {monthly?.lateDays ?? 0}d · OT:{' '}
                {formatMinutes(monthly?.overtimeMinutes)}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.twoCol}>
          <Pressable
            style={[styles.card, styles.halfCard]}
            onPress={() => router.push('/(tabs)/leave')}
          >
            <Calendar size={18} color={colors.accent} />
            <Text style={styles.halfValue}>{totalLeaveRemaining}d</Text>
            <Text style={styles.halfLabel}>Leave Remaining</Text>
            <Text style={styles.halfSub}>
              {data?.pendingLeaveCount ?? 0} pending requests
            </Text>
          </Pressable>

          <Pressable
            style={[styles.card, styles.halfCard]}
            onPress={() => router.push('/(tabs)/attendance')}
          >
            <Coffee size={18} color={colors.warning} />
            <Text style={styles.halfValue}>
              {formatMinutes(monthly?.totalBreakMinutes)}
            </Text>
            <Text style={styles.halfLabel}>Month Breaks</Text>
            <MiniBarChart
              values={[
                monthly?.presentDays || 1,
                Math.max(1, (monthly?.presentDays || 2) - 1),
                monthly?.lateDays || 1,
                Math.round((monthly?.totalWorkMinutes || 60) / 60),
                Math.round((monthly?.overtimeMinutes || 0) / 30) + 1,
              ]}
              height={22}
            />
          </Pressable>
        </View>

        {/* Upcoming Holidays */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Upcoming Holidays</Text>
          {(data?.upcomingHolidays || []).length === 0 ? (
            <Text style={styles.emptyText}>No upcoming holidays scheduled.</Text>
          ) : (
            (data?.upcomingHolidays || []).slice(0, 4).map(h => (
              <View key={h.id} style={styles.holidayRow}>
                <Text style={styles.holidayName}>{h.name}</Text>
                <Text style={styles.holidayDate}>
                  {formatDateDhaka(h.holiday_date)}
                </Text>
              </View>
            ))
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: spacing.lg, gap: spacing.lg, paddingBottom: 32 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  greeting: {
    color: colors.text,
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  roleTag: {
    color: colors.textSecondary,
    fontSize: 12,
    marginTop: 2,
  },
  headerActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeDot: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.accent,
  },
  offlineBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.warningSoft,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  offlineText: {
    color: colors.warning,
    fontSize: 12,
    fontWeight: '500',
  },
  heroCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.accentBorder,
    padding: spacing.xl,
  },
  heroTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  statusPillText: { fontSize: 12, fontWeight: '600' },
  shiftText: { color: colors.textMuted, fontSize: 12 },
  timerValue: {
    color: colors.text,
    fontSize: 36,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    marginTop: spacing.md,
    letterSpacing: -0.5,
  },
  timerSub: {
    color: colors.textSecondary,
    fontSize: 13,
    marginTop: 4,
  },
  heroActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.accent,
    borderRadius: radii.md,
    height: 46,
    marginTop: spacing.lg,
  },
  heroActionText: { color: '#fff', fontSize: 14, fontWeight: '700' },
  statsRow: { gap: spacing.md },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
  },
  statCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
  },
  statMeta: { flex: 1 },
  statTitle: { color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
  statBig: { color: colors.text, fontSize: 22, fontWeight: '700', marginTop: 2 },
  statSub: { color: colors.textMuted, fontSize: 12, marginTop: 4 },
  twoCol: { flexDirection: 'row', gap: spacing.md },
  halfCard: { flex: 1, gap: 6 },
  halfValue: { color: colors.text, fontSize: 22, fontWeight: '700', marginTop: 4 },
  halfLabel: { color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
  halfSub: { color: colors.textMuted, fontSize: 11 },
  sectionTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
    marginBottom: spacing.sm,
  },
  emptyText: { color: colors.textMuted, fontSize: 13 },
  holidayRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  holidayName: { color: colors.text, fontSize: 13, fontWeight: '500' },
  holidayDate: { color: colors.textSecondary, fontSize: 12 },
});
