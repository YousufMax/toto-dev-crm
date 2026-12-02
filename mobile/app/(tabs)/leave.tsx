import React, { useCallback, useEffect, useState } from 'react';
import {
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
import { Check, Plus, X } from 'lucide-react-native';
import { mobileApi } from '../../src/api/client';
import { useAuth } from '../../src/context/AuthContext';
import { colors, radii, spacing } from '../../src/theme/tokens';
import { LeaveBalance, LeaveRequest, LeaveType } from '../../src/types';
import { formatDateDhaka, getTodayDhakaYMD } from '../../src/utils/format';

export default function LeaveScreen() {
  const { hasPermission } = useAuth();
  const canApprove = hasPermission('employees', 'approve');

  const [scope, setScope] = useState<'mine' | 'team'>('mine');
  const [types, setTypes] = useState<LeaveType[]>([]);
  const [balances, setBalances] = useState<LeaveBalance[]>([]);
  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const [showApply, setShowApply] = useState(false);
  const [selectedTypeId, setSelectedTypeId] = useState('');
  const [startDate, setStartDate] = useState(getTodayDhakaYMD());
  const [endDate, setEndDate] = useState(getTodayDhakaYMD());
  const [reason, setReason] = useState('');

  const load = useCallback(async () => {
    try {
      const [t, b, l] = await Promise.all([
        mobileApi.getLeaveTypes(),
        mobileApi.getLeaveBalances(),
        mobileApi.getLeaves(scope === 'team' ? 'all' : 'mine'),
      ]);
      setTypes(t.leaveTypes || []);
      setBalances(b.balances || []);
      setLeaves(l.leaves || []);
      if (!selectedTypeId && t.leaveTypes?.length > 0) {
        setSelectedTypeId(t.leaveTypes[0].id);
      }
    } catch (err: any) {
      Alert.alert('Leaves', err?.message || 'Failed to load leaves.');
    }
  }, [scope, selectedTypeId]);

  useEffect(() => {
    load();
  }, [load]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const handleApply = async () => {
    if (!selectedTypeId || !startDate || !endDate || !reason.trim()) {
      Alert.alert('Apply Leave', 'Please fill in dates, type, and reason.');
      return;
    }
    try {
      await mobileApi.applyLeave({
        leaveTypeId: selectedTypeId,
        startDate: startDate.trim(),
        endDate: endDate.trim(),
        reason: reason.trim(),
      });
      setShowApply(false);
      setReason('');
      await load();
    } catch (err: any) {
      Alert.alert('Apply Failed', err?.message || 'Could not submit leave request.');
    }
  };

  const handleCancel = async (id: string) => {
    try {
      await mobileApi.cancelLeave(id);
      await load();
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Unable to cancel leave.');
    }
  };

  const handleApprove = async (id: string) => {
    try {
      await mobileApi.approveLeave(id, 'Approved via mobile');
      await load();
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Unable to approve leave.');
    }
  };

  const handleReject = async (id: string) => {
    try {
      await mobileApi.rejectLeave(id, 'Declined via mobile');
      await load();
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Unable to reject leave.');
    }
  };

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
            <Text style={styles.title}>Leave Management</Text>
            <Text style={styles.subtitle}>Balances & approvals</Text>
          </View>
          <Pressable style={styles.applyBtn} onPress={() => setShowApply(true)}>
            <Plus size={16} color="#fff" />
            <Text style={styles.applyBtnText}>Apply</Text>
          </Pressable>
        </View>

        {/* Balances */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.balanceStrip}
        >
          {balances.map(b => (
            <View key={b.leave_type_id} style={styles.balanceCard}>
              <Text style={styles.balanceCode}>{b.code}</Text>
              <Text style={styles.balanceVal}>{b.remaining_days}d</Text>
              <Text style={styles.balanceName}>{b.name}</Text>
              <Text style={styles.balanceMeta}>
                Used {b.used_days} / {b.allocated_days}
              </Text>
            </View>
          ))}
        </ScrollView>

        {canApprove ? (
          <View style={styles.scopeRow}>
            <Pressable
              style={[styles.scopeBtn, scope === 'mine' && styles.scopeBtnActive]}
              onPress={() => setScope('mine')}
            >
              <Text
                style={[
                  styles.scopeText,
                  scope === 'mine' && styles.scopeTextActive,
                ]}
              >
                My Leaves
              </Text>
            </Pressable>
            <Pressable
              style={[styles.scopeBtn, scope === 'team' && styles.scopeBtnActive]}
              onPress={() => setScope('team')}
            >
              <Text
                style={[
                  styles.scopeText,
                  scope === 'team' && styles.scopeTextActive,
                ]}
              >
                Team Requests
              </Text>
            </Pressable>
          </View>
        ) : null}

        {/* Requests */}
        <View style={styles.list}>
          {leaves.length === 0 ? (
            <Text style={styles.emptyText}>No leave requests found.</Text>
          ) : (
            leaves.map(l => {
              const statusColor =
                l.status === 'approved'
                  ? colors.success
                  : l.status === 'rejected'
                  ? colors.danger
                  : l.status === 'cancelled'
                  ? colors.textMuted
                  : colors.warning;
              return (
                <View key={l.id} style={styles.reqCard}>
                  <View style={styles.reqTop}>
                    <Text style={styles.reqType}>
                      {l.employee_name ? `${l.employee_name} · ` : ''}
                      {l.leave_type_name || 'Leave'} ({l.total_days}d)
                    </Text>
                    <Text style={[styles.reqStatus, { color: statusColor }]}>
                      {l.status.toUpperCase()}
                    </Text>
                  </View>
                  <Text style={styles.reqDates}>
                    {formatDateDhaka(l.start_date)} → {formatDateDhaka(l.end_date)}
                  </Text>
                  <Text style={styles.reqReason}>{l.reason}</Text>

                  {l.status === 'pending' && scope === 'mine' ? (
                    <Pressable
                      style={styles.cancelLink}
                      onPress={() => handleCancel(l.id)}
                    >
                      <Text style={styles.cancelLinkText}>Cancel Request</Text>
                    </Pressable>
                  ) : null}

                  {l.status === 'pending' && scope === 'team' && canApprove ? (
                    <View style={styles.approveRow}>
                      <Pressable
                        style={[
                          styles.approveBtn,
                          { backgroundColor: colors.successSoft },
                        ]}
                        onPress={() => handleApprove(l.id)}
                      >
                        <Check size={15} color={colors.success} />
                        <Text style={{ color: colors.success, fontWeight: '700', fontSize: 12 }}>
                          Approve
                        </Text>
                      </Pressable>
                      <Pressable
                        style={[
                          styles.approveBtn,
                          { backgroundColor: colors.dangerSoft },
                        ]}
                        onPress={() => handleReject(l.id)}
                      >
                        <X size={15} color={colors.danger} />
                        <Text style={{ color: colors.danger, fontWeight: '700', fontSize: 12 }}>
                          Reject
                        </Text>
                      </Pressable>
                    </View>
                  ) : null}
                </View>
              );
            })
          )}
        </View>
      </ScrollView>

      <Modal visible={showApply} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Apply for Leave</Text>
            <View style={styles.chipWrap}>
              {types.map(t => (
                <Pressable
                  key={t.id}
                  style={[
                    styles.typeChip,
                    selectedTypeId === t.id && styles.typeChipActive,
                  ]}
                  onPress={() => setSelectedTypeId(t.id)}
                >
                  <Text
                    style={[
                      styles.typeChipText,
                      selectedTypeId === t.id && styles.typeChipTextActive,
                    ]}
                  >
                    {t.name}
                  </Text>
                </Pressable>
              ))}
            </View>
            <View style={styles.approveRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.inputLabel}>Start (YYYY-MM-DD)</Text>
                <TextInput
                  style={styles.input}
                  value={startDate}
                  onChangeText={setStartDate}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.inputLabel}>End (YYYY-MM-DD)</Text>
                <TextInput
                  style={styles.input}
                  value={endDate}
                  onChangeText={setEndDate}
                />
              </View>
            </View>
            <Text style={styles.inputLabel}>Reason</Text>
            <TextInput
              style={[styles.input, { height: 80, textAlignVertical: 'top' }]}
              multiline
              placeholder="Briefly state your reason..."
              placeholderTextColor={colors.textMuted}
              value={reason}
              onChangeText={setReason}
            />
            <View style={styles.approveRow}>
              <Pressable
                style={[styles.modalBtn, { backgroundColor: colors.surfaceElevated }]}
                onPress={() => setShowApply(false)}
              >
                <Text style={styles.modalBtnText}>Cancel</Text>
              </Pressable>
              <Pressable
                style={[styles.modalBtn, { backgroundColor: colors.accent }]}
                onPress={handleApply}
              >
                <Text style={styles.modalBtnText}>Submit</Text>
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
  applyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.accent,
    borderRadius: radii.md,
    paddingHorizontal: 14,
    height: 38,
  },
  applyBtnText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  balanceStrip: { gap: spacing.md },
  balanceCard: {
    width: 136,
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: 4,
  },
  balanceCode: { color: colors.accent, fontSize: 11, fontWeight: '700' },
  balanceVal: { color: colors.text, fontSize: 24, fontWeight: '800' },
  balanceName: { color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
  balanceMeta: { color: colors.textMuted, fontSize: 11 },
  scopeRow: { flexDirection: 'row', gap: spacing.sm },
  scopeBtn: {
    flex: 1,
    height: 38,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scopeBtnActive: {
    backgroundColor: colors.accentSoft,
    borderColor: colors.accent,
  },
  scopeText: { color: colors.textSecondary, fontSize: 13, fontWeight: '600' },
  scopeTextActive: { color: colors.accent },
  list: { gap: spacing.md },
  emptyText: { color: colors.textMuted, fontSize: 13 },
  reqCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: 6,
  },
  reqTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  reqType: { color: colors.text, fontSize: 14, fontWeight: '700', flex: 1 },
  reqStatus: { fontSize: 11, fontWeight: '700' },
  reqDates: { color: colors.textSecondary, fontSize: 12 },
  reqReason: { color: colors.textMuted, fontSize: 12 },
  cancelLink: { marginTop: 4 },
  cancelLinkText: { color: colors.danger, fontSize: 12, fontWeight: '600' },
  approveRow: { flexDirection: 'row', gap: spacing.md, marginTop: 6 },
  approveBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 36,
    borderRadius: radii.sm,
  },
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
  modalTitle: { color: colors.text, fontSize: 18, fontWeight: '700' },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  typeChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
  },
  typeChipActive: {
    backgroundColor: colors.accentSoft,
    borderColor: colors.accent,
  },
  typeChipText: { color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
  typeChipTextActive: { color: colors.accent },
  inputLabel: { color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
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
  modalBtn: {
    flex: 1,
    height: 44,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBtnText: { color: '#fff', fontSize: 14, fontWeight: '700' },
});
