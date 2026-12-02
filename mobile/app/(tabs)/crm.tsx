import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
import { useRouter } from 'expo-router';
import { Plus, QrCode, Search } from 'lucide-react-native';
import { mobileApi } from '../../src/api/client';
import { useAuth } from '../../src/context/AuthContext';
import { colors, radii, spacing } from '../../src/theme/tokens';
import {
  ExpenseItem,
  OfficialDocumentItem,
  OrderItem,
  PayoutItem,
} from '../../src/types';
import { formatBDT, formatDateDhaka } from '../../src/utils/format';

type CrmSection = 'orders' | 'expenses' | 'payouts' | 'documents';

export default function CrmHubScreen() {
  const { hasPermission } = useAuth();
  const router = useRouter();

  const availableSections = useMemo<CrmSection[]>(() => {
    const list: CrmSection[] = [];
    if (hasPermission('orders', 'view')) list.push('orders');
    if (hasPermission('expenses', 'view')) list.push('expenses');
    if (hasPermission('payouts', 'view')) list.push('payouts');
    if (hasPermission('orders', 'view') || hasPermission('dashboard', 'view')) {
      list.push('documents');
    }
    return list.length > 0 ? list : ['documents'];
  }, [hasPermission]);

  const [section, setSection] = useState<CrmSection>(availableSections[0]);
  const [search, setSearch] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const [orders, setOrders] = useState<OrderItem[]>([]);
  const [expenses, setExpenses] = useState<ExpenseItem[]>([]);
  const [payouts, setPayouts] = useState<PayoutItem[]>([]);
  const [documents, setDocuments] = useState<OfficialDocumentItem[]>([]);

  // Create Modals
  const [showOrderModal, setShowOrderModal] = useState(false);
  const [clientName, setClientName] = useState('');
  const [projectTitle, setProjectTitle] = useState('');
  const [orderAmount, setOrderAmount] = useState('');

  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [expTitle, setExpTitle] = useState('');
  const [expCategory, setExpCategory] = useState('Operations');
  const [expAmount, setExpAmount] = useState('');

  const load = useCallback(async () => {
    try {
      const tasks: Promise<void>[] = [];
      if (hasPermission('orders', 'view')) {
        tasks.push(
          mobileApi
            .getOrders()
            .then(res => setOrders(Array.isArray(res) ? res : []))
            .catch(() => {})
        );
      }
      if (hasPermission('expenses', 'view')) {
        tasks.push(
          mobileApi
            .getExpenses()
            .then(res => setExpenses(Array.isArray(res) ? res : []))
            .catch(() => {})
        );
      }
      if (hasPermission('payouts', 'view')) {
        tasks.push(
          mobileApi
            .getPayouts()
            .then(res => setPayouts(Array.isArray(res) ? res : []))
            .catch(() => {})
        );
      }
      tasks.push(
        mobileApi
          .getDocuments()
          .then(res => {
            const list = Array.isArray(res) ? res : res?.documents || [];
            setDocuments(list);
          })
          .catch(() => {})
      );
      await Promise.all(tasks);
    } catch {
      // handled per endpoint
    }
  }, [hasPermission]);

  useEffect(() => {
    load();
  }, [load]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const handleCreateOrder = async () => {
    if (!clientName.trim() || !projectTitle.trim() || !Number(orderAmount)) {
      Alert.alert('Order', 'Client, project title, and valid amount are required.');
      return;
    }
    try {
      await mobileApi.createOrder({
        clientName: clientName.trim(),
        projectTitle: projectTitle.trim(),
        amount: Number(orderAmount),
        status: 'pending',
      });
      setShowOrderModal(false);
      setClientName('');
      setProjectTitle('');
      setOrderAmount('');
      await load();
    } catch (err: any) {
      Alert.alert('Order Failed', err?.message || 'Unable to create order.');
    }
  };

  const handleCreateExpense = async () => {
    if (!expTitle.trim() || !Number(expAmount)) {
      Alert.alert('Expense', 'Title and valid amount are required.');
      return;
    }
    try {
      await mobileApi.createExpense({
        title: expTitle.trim(),
        category: expCategory.trim() || 'Operations',
        amount: Number(expAmount),
      });
      setShowExpenseModal(false);
      setExpTitle('');
      setExpAmount('');
      await load();
    } catch (err: any) {
      Alert.alert('Expense Failed', err?.message || 'Unable to record expense.');
    }
  };

  const q = search.trim().toLowerCase();

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.topHeader}>
        <View>
          <Text style={styles.title}>CRM Workspace</Text>
          <Text style={styles.subtitle}>Role-scoped live PostgreSQL data</Text>
        </View>
        <View style={styles.topActions}>
          <Pressable
            style={styles.scanBtn}
            onPress={() => router.push('/scanner')}
          >
            <QrCode size={16} color={colors.accent} />
            <Text style={styles.scanBtnText}>Verify</Text>
          </Pressable>
          {section === 'orders' && hasPermission('orders', 'create') ? (
            <Pressable
              style={styles.addBtn}
              onPress={() => setShowOrderModal(true)}
            >
              <Plus size={18} color="#fff" />
            </Pressable>
          ) : null}
          {section === 'expenses' && hasPermission('expenses', 'create') ? (
            <Pressable
              style={styles.addBtn}
              onPress={() => setShowExpenseModal(true)}
            >
              <Plus size={18} color="#fff" />
            </Pressable>
          ) : null}
        </View>
      </View>

      <View style={styles.tabStrip}>
        {availableSections.map(s => (
          <Pressable
            key={s}
            style={[styles.tabPill, section === s && styles.tabPillActive]}
            onPress={() => setSection(s)}
          >
            <Text
              style={[
                styles.tabPillText,
                section === s && styles.tabPillTextActive,
              ]}
            >
              {s.charAt(0).toUpperCase() + s.slice(1)}
            </Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.searchWrap}>
        <Search size={16} color={colors.textMuted} />
        <TextInput
          style={styles.searchInput}
          placeholder={`Search ${section}...`}
          placeholderTextColor={colors.textMuted}
          value={search}
          onChangeText={setSearch}
        />
      </View>

      <ScrollView
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.accent}
          />
        }
      >
        {section === 'orders' &&
          orders
            .filter(o => {
              if (!q) return true;
              const hay = `${o.clientName || o.client_name || ''} ${
                o.projectTitle || o.project_title || ''
              } ${o.orderNumber || o.order_number || ''}`.toLowerCase();
              return hay.includes(q);
            })
            .slice(0, 40)
            .map(o => (
              <View key={o.id} style={styles.itemCard}>
                <View style={styles.itemRow}>
                  <Text style={styles.itemTitle}>
                    {o.projectTitle || o.project_title || 'Project'}
                  </Text>
                  <Text style={styles.itemAmount}>{formatBDT(o.amount)}</Text>
                </View>
                <Text style={styles.itemSub}>
                  {o.clientName || o.client_name || 'Client'} ·{' '}
                  {o.orderNumber || o.order_number || o.id}
                </Text>
                <Text style={styles.itemStatus}>
                  {(o.status || 'pending').toUpperCase()}
                </Text>
              </View>
            ))}

        {section === 'expenses' &&
          expenses
            .filter(e => {
              if (!q) return true;
              const hay = `${e.title || e.description || ''} ${
                e.category || ''
              }`.toLowerCase();
              return hay.includes(q);
            })
            .slice(0, 40)
            .map(e => (
              <View key={e.id} style={styles.itemCard}>
                <View style={styles.itemRow}>
                  <Text style={styles.itemTitle}>
                    {e.title || e.description || 'Expense'}
                  </Text>
                  <Text style={[styles.itemAmount, { color: colors.warning }]}>
                    {formatBDT(e.amount)}
                  </Text>
                </View>
                <Text style={styles.itemSub}>
                  {e.category} · {formatDateDhaka(e.date || e.expense_date)}
                </Text>
              </View>
            ))}

        {section === 'payouts' &&
          payouts
            .filter(p => {
              if (!q) return true;
              const hay = `${p.employeeName || p.employee_name || ''} ${
                p.notes || ''
              }`.toLowerCase();
              return hay.includes(q);
            })
            .slice(0, 40)
            .map(p => (
              <View key={p.id} style={styles.itemCard}>
                <View style={styles.itemRow}>
                  <Text style={styles.itemTitle}>
                    {p.employeeName || p.employee_name || 'Employee'}
                  </Text>
                  <Text style={[styles.itemAmount, { color: colors.success }]}>
                    {formatBDT(p.amount)}
                  </Text>
                </View>
                <Text style={styles.itemSub}>
                  {formatDateDhaka(p.date || p.payout_date)} ·{' '}
                  {(p.status || 'paid').toUpperCase()}
                </Text>
              </View>
            ))}

        {section === 'documents' &&
          documents
            .filter(d => {
              if (!q) return true;
              const hay = `${d.document_number} ${d.verification_code} ${
                d.title
              } ${d.recipient_name || ''}`.toLowerCase();
              return hay.includes(q);
            })
            .slice(0, 40)
            .map(d => (
              <View key={d.id} style={styles.itemCard}>
                <View style={styles.itemRow}>
                  <Text style={styles.itemTitle}>{d.title}</Text>
                  {d.amount ? (
                    <Text style={styles.itemAmount}>{formatBDT(d.amount)}</Text>
                  ) : null}
                </View>
                <Text style={styles.itemSub}>
                  {d.document_number} · {d.verification_code}
                </Text>
                <Text style={styles.itemStatus}>
                  {d.document_type.toUpperCase()} · {d.status.toUpperCase()}
                </Text>
              </View>
            ))}
      </ScrollView>

      {/* New Order Modal */}
      <Modal visible={showOrderModal} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>New Order</Text>
            <TextInput
              style={styles.input}
              placeholder="Client Name"
              placeholderTextColor={colors.textMuted}
              value={clientName}
              onChangeText={setClientName}
            />
            <TextInput
              style={styles.input}
              placeholder="Project Title"
              placeholderTextColor={colors.textMuted}
              value={projectTitle}
              onChangeText={setProjectTitle}
            />
            <TextInput
              style={styles.input}
              placeholder="Amount (BDT)"
              placeholderTextColor={colors.textMuted}
              keyboardType="numeric"
              value={orderAmount}
              onChangeText={setOrderAmount}
            />
            <View style={styles.modalActions}>
              <Pressable
                style={[styles.modalBtn, { backgroundColor: colors.surfaceElevated }]}
                onPress={() => setShowOrderModal(false)}
              >
                <Text style={styles.modalBtnText}>Cancel</Text>
              </Pressable>
              <Pressable
                style={[styles.modalBtn, { backgroundColor: colors.accent }]}
                onPress={handleCreateOrder}
              >
                <Text style={styles.modalBtnText}>Create</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* New Expense Modal */}
      <Modal visible={showExpenseModal} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Record Expense</Text>
            <TextInput
              style={styles.input}
              placeholder="Title"
              placeholderTextColor={colors.textMuted}
              value={expTitle}
              onChangeText={setExpTitle}
            />
            <TextInput
              style={styles.input}
              placeholder="Category"
              placeholderTextColor={colors.textMuted}
              value={expCategory}
              onChangeText={setExpCategory}
            />
            <TextInput
              style={styles.input}
              placeholder="Amount (BDT)"
              placeholderTextColor={colors.textMuted}
              keyboardType="numeric"
              value={expAmount}
              onChangeText={setExpAmount}
            />
            <View style={styles.modalActions}>
              <Pressable
                style={[styles.modalBtn, { backgroundColor: colors.surfaceElevated }]}
                onPress={() => setShowExpenseModal(false)}
              >
                <Text style={styles.modalBtnText}>Cancel</Text>
              </Pressable>
              <Pressable
                style={[styles.modalBtn, { backgroundColor: colors.accent }]}
                onPress={handleCreateExpense}
              >
                <Text style={styles.modalBtnText}>Save</Text>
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
  topHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
  title: { color: colors.text, fontSize: 22, fontWeight: '700' },
  subtitle: { color: colors.textSecondary, fontSize: 12, marginTop: 2 },
  topActions: { flexDirection: 'row', gap: spacing.sm },
  scanBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.accentSoft,
    borderWidth: 1,
    borderColor: colors.accentBorder,
    borderRadius: radii.md,
    paddingHorizontal: 12,
    height: 38,
  },
  scanBtnText: { color: colors.accent, fontSize: 12, fontWeight: '700' },
  addBtn: {
    width: 38,
    height: 38,
    borderRadius: radii.md,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabStrip: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    marginTop: spacing.md,
  },
  tabPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  tabPillActive: {
    backgroundColor: colors.accentSoft,
    borderColor: colors.accent,
  },
  tabPillText: { color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
  tabPillTextActive: { color: colors.accent },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    marginHorizontal: spacing.lg,
    marginTop: spacing.md,
    paddingHorizontal: spacing.md,
    height: 42,
  },
  searchInput: { flex: 1, color: colors.text, fontSize: 14 },
  list: { padding: spacing.lg, gap: spacing.md, paddingBottom: 32 },
  itemCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: 4,
  },
  itemRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  itemTitle: { color: colors.text, fontSize: 15, fontWeight: '700', flex: 1 },
  itemAmount: { color: colors.accent, fontSize: 15, fontWeight: '700' },
  itemSub: { color: colors.textSecondary, fontSize: 12 },
  itemStatus: { color: colors.textMuted, fontSize: 11, fontWeight: '600', marginTop: 2 },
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
  input: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
    paddingHorizontal: spacing.md,
    height: 44,
    fontSize: 14,
  },
  modalActions: { flexDirection: 'row', gap: spacing.md, marginTop: 4 },
  modalBtn: {
    flex: 1,
    height: 44,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBtnText: { color: '#fff', fontSize: 14, fontWeight: '700' },
});
