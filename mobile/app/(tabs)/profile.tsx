import React, { useEffect, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Bell, LogOut, Shield, Trash2 } from 'lucide-react-native';
import { mobileApi } from '../../src/api/client';
import { useAuth } from '../../src/context/AuthContext';
import { offlineCache } from '../../src/services/offlineCache';
import { colors, radii, spacing } from '../../src/theme/tokens';

const PREF_LABELS: Array<{ key: string; label: string }> = [
  { key: 'break_reminder', label: 'Break Overdue Reminders' },
  { key: 'leave_updates', label: 'Leave Approval Updates' },
  { key: 'attendance_alerts', label: 'Shift & Attendance Alerts' },
  { key: 'crm_alerts', label: 'CRM Orders & Payouts' },
];

export default function ProfileScreen() {
  const { user, logout, apiBaseUrl, isOnline } = useAuth();
  const [prefs, setPrefs] = useState<Record<string, boolean>>({
    break_reminder: true,
    leave_updates: true,
    attendance_alerts: true,
    crm_alerts: true,
  });

  useEffect(() => {
    mobileApi
      .getNotificationPreferences()
      .then(res => {
        if (res?.preferences) {
          setPrefs(prev => ({ ...prev, ...res.preferences }));
        }
      })
      .catch(() => {});
  }, []);

  const togglePref = async (key: string, val: boolean) => {
    const next = { ...prefs, [key]: val };
    setPrefs(next);
    try {
      await mobileApi.updateNotificationPreferences(next);
    } catch {
      // keep optimistic UI
    }
  };

  const handleClearCache = async () => {
    await offlineCache.clearAll();
    Alert.alert('Cache Cleared', 'Offline cached snapshots have been removed.');
  };

  const handleLogout = () => {
    Alert.alert('Sign Out', 'End this mobile session?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign Out', style: 'destructive', onPress: () => logout() },
    ]);
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.title}>Profile & Security</Text>

        <View style={styles.profileCard}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {(user?.name || 'T').charAt(0).toUpperCase()}
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{user?.name || 'Employee'}</Text>
            <Text style={styles.email}>{user?.email}</Text>
            <View style={styles.roleBadge}>
              <Shield size={12} color={colors.accent} />
              <Text style={styles.roleText}>{user?.role || 'Staff'}</Text>
            </View>
          </View>
        </View>

        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Bell size={16} color={colors.accent} />
            <Text style={styles.cardTitle}>Notification Preferences</Text>
          </View>
          {PREF_LABELS.map(item => (
            <View key={item.key} style={styles.prefRow}>
              <Text style={styles.prefLabel}>{item.label}</Text>
              <Switch
                value={Boolean(prefs[item.key])}
                onValueChange={v => togglePref(item.key, v)}
                trackColor={{ false: '#27272a', true: colors.accentSoft }}
                thumbColor={prefs[item.key] ? colors.accent : '#71717a'}
              />
            </View>
          ))}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Connection & Storage</Text>
          <Text style={styles.metaText}>
            Status: {isOnline ? 'Connected' : 'Offline'}
          </Text>
          <Text style={styles.metaText}>Endpoint: {apiBaseUrl}</Text>
          <Text style={styles.metaText}>
            Tokens: Hardware-backed SecureStore
          </Text>
          <Pressable style={styles.secondaryBtn} onPress={handleClearCache}>
            <Trash2 size={15} color={colors.textSecondary} />
            <Text style={styles.secondaryBtnText}>Clear Offline Cache</Text>
          </Pressable>
        </View>

        <Pressable style={styles.logoutBtn} onPress={handleLogout}>
          <LogOut size={17} color={colors.danger} />
          <Text style={styles.logoutText}>Sign Out</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: spacing.lg, gap: spacing.lg, paddingBottom: 32 },
  title: { color: colors.text, fontSize: 22, fontWeight: '700' },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.accentSoft,
    borderWidth: 1,
    borderColor: colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: colors.accent, fontSize: 22, fontWeight: '800' },
  name: { color: colors.text, fontSize: 18, fontWeight: '700' },
  email: { color: colors.textSecondary, fontSize: 13, marginTop: 2 },
  roleBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 6,
  },
  roleText: { color: colors.accent, fontSize: 12, fontWeight: '700' },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardTitle: { color: colors.text, fontSize: 15, fontWeight: '700' },
  prefRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  prefLabel: { color: colors.textSecondary, fontSize: 13 },
  metaText: { color: colors.textSecondary, fontSize: 12 },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 40,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
  },
  secondaryBtnText: { color: colors.textSecondary, fontSize: 13, fontWeight: '600' },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 48,
    borderRadius: radii.md,
    backgroundColor: colors.dangerSoft,
  },
  logoutText: { color: colors.danger, fontSize: 15, fontWeight: '700' },
});
