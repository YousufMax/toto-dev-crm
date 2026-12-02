import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import {
  AlertTriangle,
  Coffee,
  FileEdit,
  LogIn,
  LogOut,
  MapPin,
} from 'lucide-react-native';
import { mobileApi } from '../../src/api/client';
import { useAuth } from '../../src/context/AuthContext';
import {
  cancelBreakReminders,
  scheduleBreakReminders,
} from '../../src/services/notifications';
import { colors, radii, spacing } from '../../src/theme/tokens';
import {
  AttendanceCorrection,
  AttendanceSession,
  TodayAttendancePayload,
} from '../../src/types';
import {
  formatDateDhaka,
  formatHMS,
  formatMinutes,
  formatTimeDhaka,
  getTodayDhakaYMD,
} from '../../src/utils/format';

export default function AttendanceScreen() {
  const { policies } = useAuth();
  const [today, setToday] = useState<TodayAttendancePayload | null>(null);
  const [history, setHistory] = useState<AttendanceSession[]>([]);
  const [corrections, setCorrections] = useState<AttendanceCorrection[]>([]);
  const [workMode, setWorkMode] = useState<'office' | 'remote' | 'field'>('office');
  const [selectedBreakTypeId, setSelectedBreakTypeId] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [breakElapsedSec, setBreakElapsedSec] = useState(0);

  // Correction Modal
  const [showCorrModal, setShowCorrModal] = useState(false);
  const [corrDate, setCorrDate] = useState(getTodayDhakaYMD());
  const [corrCheckIn, setCorrCheckIn] = useState('09:30');
  const [corrCheckOut, setCorrCheckOut] = useState('18:30');
  const [corrReason, setCorrReason] = useState('');

  const load = useCallback(async () => {
    try {
      const [t, h, c] = await Promise.all([
        mobileApi.getTodayAttendance(),
        mobileApi.getAttendanceHistory({ limit: 15 }),
        mobileApi.getCorrections(),
      ]);
      setToday(t);
      setHistory(h.sessions || []);
      setCorrections(c.corrections || []);
      if (!selectedBreakTypeId && t.breakTypes?.length > 0) {
        setSelectedBreakTypeId(t.breakTypes[0].id);
      }
    } catch (err: any) {
      Alert.alert('Attendance', err?.message || 'Failed to load attendance.');
    }
  }, [selectedBreakTypeId]);

  useEffect(() => {
    load();
  }, [load]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const activeBreak = today?.activeBreak ?? null;
  useEffect(() => {
    if (!activeBreak) {
      setBreakElapsedSec(0);
      return;
    }
    const tick = () => {
      const diff = (Date.now() - new Date(activeBreak.start_time).getTime()) / 1000;
      setBreakElapsedSec(Math.max(0, diff));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [activeBreak]);

  const maybeGetLocation = async () => {
    const gpsRequired = Boolean(today?.policy?.gpsRequired ?? policies?.gpsRequired);
    if (!gpsRequired) return {};
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      throw new Error('Location permission is required by company policy.');
    }
    const pos = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    });
    return {
      latitude: pos.coords.latitude,
      longitude: pos.coords.longitude,
      accuracy: pos.coords.accuracy,
    };
  };

  const handleCheckIn = async () => {
    setLoading(true);
    try {
      const coords = await maybeGetLocation();
      await mobileApi.checkIn({ workMode, ...coords });
      await load();
    } catch (err: any) {
      Alert.alert('Check-In Failed', err?.message || 'Unable to check in.');
    } finally {
      setLoading(false);
    }
  };

  const handleCheckOut = async () => {
    setLoading(true);
    try {
      const coords = await maybeGetLocation();
      await mobileApi.checkOut(coords);
      await cancelBreakReminders();
      await load();
    } catch (err: any) {
      Alert.alert('Check-Out Failed', err?.message || 'Unable to check out.');
    } finally {
      setLoading(false);
    }
  };

  const handleStartBreak = async () => {
    setLoading(true);
    try {
      const breakType = today?.breakTypes?.find(b => b.id === selectedBreakTypeId);
      await mobileApi.startBreak({ breakTypeId: selectedBreakTypeId || undefined });
      if (breakType) {
        await scheduleBreakReminders(breakType.name, breakType.max_minutes);
      }
      await load();
    } catch (err: any) {
      Alert.alert('Break Failed', err?.message || 'Unable to start break.');
    } finally {
      setLoading(false);
    }
  };

  const handleEndBreak = async () => {
    setLoading(true);
    try {
      await mobileApi.endBreak();
      await cancelBreakReminders();
      await load();
    } catch (err: any) {
      Alert.alert('End Break Failed', err?.message || 'Unable to end break.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitCorrection = async () => {
    if (!corrReason.trim()) {
      Alert.alert('Correction', 'Please enter a reason.');
      return;
    }
    setLoading(true);
    try {
      await mobileApi.submitCorrection({
        attendanceDate: corrDate,
        requestedCheckIn: `${corrDate}T${corrCheckIn}:00+06:00`,
        requestedCheckOut: `${corrDate}T${corrCheckOut}:00+06:00`,
        reason: corrReason.trim(),
      });
      setShowCorrModal(false);
      setCorrReason('');
      await load();
      Alert.alert('Submitted', 'Attendance correction request sent for approval.');
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to submit correction.');
    } finally {
      setLoading(false);
    }
  };

  const session = today?.session ?? null;
  const maxBreakSec = (activeBreak?.max_minutes || 30) * 60;
  const isBreakOverdue = Boolean(activeBreak && breakElapsedSec > maxBreakSec);
  const gpsRequired = Boolean(today?.policy?.gpsRequired ?? policies?.gpsRequired);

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
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.title}>Attendance</Text>
            <Text style={styles.subtitle}>
              Server-verified timestamps · {today?.date || getTodayDhakaYMD()}
            </Text>
          </View>
          <Pressable
            style={styles.corrBtn}
            onPress={() => setShowCorrModal(true)}
          >
            <FileEdit size={15} color={colors.accent} />
            <Text style={styles.corrBtnText}>Correction</Text>
          </Pressable>
        </View>

        {gpsRequired ? (
          <View style={styles.policyNote}>
            <MapPin size={14} color={colors.info} />
            <Text style={styles.policyNoteText}>
              GPS verification is enabled by your admin policy.
            </Text>
          </View>
        ) : null}

        {/* Primary Action Card */}
        <View style={styles.card}>
          {!session ? (
            <>
              <Text style={styles.sectionTitle}>Select Work Mode</Text>
              <View style={styles.modeRow}>
                {(['office', 'remote', 'field'] as const).map(mode => (
                  <Pressable
                    key={mode}
                    style={[
                      styles.modeChip,
                      workMode === mode && styles.modeChipActive,
                    ]}
                    onPress={() => setWorkMode(mode)}
                  >
                    <Text
                      style={[
                        styles.modeChipText,
                        workMode === mode && styles.modeChipTextActive,
                      ]}
                    >
                      {mode.charAt(0).toUpperCase() + mode.slice(1)}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <Pressable
                style={[styles.primaryBtn, { backgroundColor: colors.success }]}
                onPress={handleCheckIn}
                disabled={loading}
              >
                {loading ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <>
                    <LogIn size={18} color="#fff" />
                    <Text style={styles.primaryBtnText}>Check In</Text>
                  </>
                )}
              </Pressable>
            </>
          ) : session.status === 'checked_out' ? (
            <View style={styles.completedBox}>
              <Text style={styles.completedTitle}>Today’s Shift Completed</Text>
              <Text style={styles.completedMeta}>
                In: {formatTimeDhaka(session.check_in_time)} · Out:{' '}
                {formatTimeDhaka(session.check_out_time)}
              </Text>
              <Text style={styles.completedMeta}>
                Net Work: {formatMinutes(session.total_work_minutes)} · Breaks:{' '}
                {formatMinutes(session.total_break_minutes)}
              </Text>
            </View>
          ) : (
            <>
              <View style={styles.sessionSummary}>
                <Text style={styles.sectionTitle}>
                  Checked in at {formatTimeDhaka(session.check_in_time)}
                </Text>
                {session.is_late ? (
                  <Text style={styles.lateBadge}>
                    Late ({session.late_minutes}m)
                  </Text>
                ) : null}
              </View>

              {activeBreak ? (
                <View
                  style={[
                    styles.breakBox,
                    isBreakOverdue && styles.breakBoxOverdue,
                  ]}
                >
                  <View style={styles.breakHeader}>
                    <Coffee
                      size={18}
                      color={isBreakOverdue ? colors.danger : colors.warning}
                    />
                    <Text style={styles.breakTitle}>
                      {activeBreak.break_type_name || 'Break'} Active
                    </Text>
                    {isBreakOverdue ? (
                      <AlertTriangle size={16} color={colors.danger} />
                    ) : null}
                  </View>
                  <Text style={styles.breakTimer}>
                    {formatHMS(breakElapsedSec)}
                  </Text>
                  <Text style={styles.breakLimit}>
                    Limit: {activeBreak.max_minutes || 30}m
                    {isBreakOverdue ? ' · Overdue!' : ''}
                  </Text>
                  <Pressable
                    style={[styles.primaryBtn, { backgroundColor: colors.warning }]}
                    onPress={handleEndBreak}
                    disabled={loading}
                  >
                    <Text style={styles.primaryBtnText}>End Break</Text>
                  </Pressable>
                </View>
              ) : (
                <>
                  <Text style={styles.subLabel}>Break Type</Text>
                  <View style={styles.modeRow}>
                    {(today?.breakTypes || []).map(bt => (
                      <Pressable
                        key={bt.id}
                        style={[
                          styles.modeChip,
                          selectedBreakTypeId === bt.id && styles.modeChipActive,
                        ]}
                        onPress={() => setSelectedBreakTypeId(bt.id)}
                      >
                        <Text
                          style={[
                            styles.modeChipText,
                            selectedBreakTypeId === bt.id &&
                              styles.modeChipTextActive,
                          ]}
                        >
                          {bt.name} ({bt.max_minutes}m)
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                  <View style={styles.actionRow}>
                    <Pressable
                      style={[
                        styles.halfBtn,
                        { backgroundColor: colors.surfaceElevated },
                      ]}
                      onPress={handleStartBreak}
                      disabled={loading}
                    >
                      <Coffee size={16} color={colors.warning} />
                      <Text style={styles.halfBtnText}>Start Break</Text>
                    </Pressable>
                    <Pressable
                      style={[styles.halfBtn, { backgroundColor: colors.danger }]}
                      onPress={handleCheckOut}
                      disabled={loading}
                    >
                      <LogOut size={16} color="#fff" />
                      <Text style={styles.halfBtnText}>Check Out</Text>
                    </Pressable>
                  </View>
                </>
              )}
            </>
          )}
        </View>

        {/* Recent History */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Recent Attendance</Text>
          {history.length === 0 ? (
            <Text style={styles.emptyText}>No attendance records yet.</Text>
          ) : (
            history.map(item => (
              <View key={item.id} style={styles.historyRow}>
                <View>
                  <Text style={styles.historyDate}>
                    {formatDateDhaka(item.attendance_date)}
                  </Text>
                  <Text style={styles.historyTimes}>
                    {formatTimeDhaka(item.check_in_time)} →{' '}
                    {formatTimeDhaka(item.check_out_time)}
                  </Text>
                </View>
                <View style={styles.historyRight}>
                  <Text style={styles.historyHours}>
                    {formatMinutes(item.total_work_minutes)}
                  </Text>
                  <Text style={styles.historyStatus}>
                    {item.is_late ? `Late ${item.late_minutes}m` : item.work_mode || 'office'}
                  </Text>
                </View>
              </View>
            ))
          )}
        </View>

        {/* Corrections */}
        {corrections.length > 0 ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Correction Requests</Text>
            {corrections.slice(0, 5).map(c => (
              <View key={c.id} style={styles.historyRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.historyDate}>{c.attendance_date}</Text>
                  <Text style={styles.historyTimes} numberOfLines={1}>
                    {c.reason}
                  </Text>
                </View>
                <Text
                  style={[
                    styles.corrStatus,
                    {
                      color:
                        c.status === 'approved'
                          ? colors.success
                          : c.status === 'rejected'
                          ? colors.danger
                          : colors.warning,
                    },
                  ]}
                >
                  {c.status.toUpperCase()}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
      </ScrollView>

      <Modal visible={showCorrModal} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Request Attendance Correction</Text>
            <Text style={styles.subLabel}>Date (YYYY-MM-DD)</Text>
            <TextInput
              style={styles.input}
              value={corrDate}
              onChangeText={setCorrDate}
              placeholderTextColor={colors.textMuted}
            />
            <View style={styles.actionRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.subLabel}>Check-In (HH:MM)</Text>
                <TextInput
                  style={styles.input}
                  value={corrCheckIn}
                  onChangeText={setCorrCheckIn}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.subLabel}>Check-Out (HH:MM)</Text>
                <TextInput
                  style={styles.input}
                  value={corrCheckOut}
                  onChangeText={setCorrCheckOut}
                />
              </View>
            </View>
            <Text style={styles.subLabel}>Reason</Text>
            <TextInput
              style={[styles.input, { height: 76, textAlignVertical: 'top' }]}
              multiline
              placeholder="Explain the missed punch or timing issue"
              placeholderTextColor={colors.textMuted}
              value={corrReason}
              onChangeText={setCorrReason}
            />
            <View style={styles.actionRow}>
              <Pressable
                style={[styles.halfBtn, { backgroundColor: colors.surfaceElevated }]}
                onPress={() => setShowCorrModal(false)}
              >
                <Text style={styles.halfBtnText}>Cancel</Text>
              </Pressable>
              <Pressable
                style={[styles.halfBtn, { backgroundColor: colors.accent }]}
                onPress={handleSubmitCorrection}
              >
                <Text style={styles.halfBtnText}>Submit</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: spacing.lg, gap: spacing.lg, paddingBottom: 32 },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: { color: colors.text, fontSize: 22, fontWeight: '700' },
  subtitle: { color: colors.textSecondary, fontSize: 12, marginTop: 2 },
  corrBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.accentSoft,
    borderWidth: 1,
    borderColor: colors.accentBorder,
    borderRadius: radii.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  corrBtnText: { color: colors.accent, fontSize: 12, fontWeight: '600' },
  policyNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.infoSoft,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  policyNoteText: { color: colors.info, fontSize: 12 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  sectionTitle: { color: colors.text, fontSize: 15, fontWeight: '700' },
  subLabel: { color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
  modeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  modeChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
  },
  modeChipActive: {
    backgroundColor: colors.accentSoft,
    borderColor: colors.accent,
  },
  modeChipText: { color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
  modeChipTextActive: { color: colors.accent },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 48,
    borderRadius: radii.md,
  },
  primaryBtnText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  completedBox: { gap: 4 },
  completedTitle: { color: colors.success, fontSize: 16, fontWeight: '700' },
  completedMeta: { color: colors.textSecondary, fontSize: 13 },
  sessionSummary: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  lateBadge: {
    color: colors.warning,
    fontSize: 12,
    fontWeight: '700',
  },
  breakBox: {
    backgroundColor: colors.warningSoft,
    borderRadius: radii.md,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  breakBoxOverdue: {
    backgroundColor: colors.dangerSoft,
  },
  breakHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  breakTitle: { color: colors.text, fontSize: 15, fontWeight: '700', flex: 1 },
  breakTimer: {
    color: colors.text,
    fontSize: 28,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  breakLimit: { color: colors.textSecondary, fontSize: 12 },
  actionRow: { flexDirection: 'row', gap: spacing.md },
  halfBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 46,
    borderRadius: radii.md,
  },
  halfBtnText: { color: '#fff', fontSize: 14, fontWeight: '700' },
  emptyText: { color: colors.textMuted, fontSize: 13 },
  historyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  historyDate: { color: colors.text, fontSize: 13, fontWeight: '600' },
  historyTimes: { color: colors.textSecondary, fontSize: 12, marginTop: 2 },
  historyRight: { alignItems: 'flex-end' },
  historyHours: { color: colors.text, fontSize: 13, fontWeight: '700' },
  historyStatus: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
  corrStatus: { fontSize: 11, fontWeight: '700' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.75)',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  modalCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xl,
    gap: spacing.md,
  },
  modalTitle: { color: colors.text, fontSize: 17, fontWeight: '700' },
  input: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    fontSize: 14,
  },
});
