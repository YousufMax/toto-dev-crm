import React, { useCallback, useEffect, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { CheckCheck, X } from 'lucide-react-native';
import { mobileApi } from '../src/api/client';
import { colors, radii, spacing } from '../src/theme/tokens';
import { HRNotification } from '../src/types';
import { formatDateTimeDhaka } from '../src/utils/format';

export default function NotificationsScreen() {
  const router = useRouter();
  const [items, setItems] = useState<HRNotification[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await mobileApi.getNotifications();
      setItems(res.notifications || []);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const markAllRead = async () => {
    await mobileApi.markNotificationsRead().catch(() => {});
    await load();
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <Text style={styles.title}>Notifications</Text>
        <View style={styles.actions}>
          <Pressable style={styles.readBtn} onPress={markAllRead}>
            <CheckCheck size={16} color={colors.accent} />
            <Text style={styles.readBtnText}>Mark Read</Text>
          </Pressable>
          <Pressable style={styles.closeBtn} onPress={() => router.back()}>
            <X size={18} color={colors.text} />
          </Pressable>
        </View>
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
        {items.length === 0 ? (
          <Text style={styles.empty}>No notifications yet.</Text>
        ) : (
          items.map(n => (
            <View
              key={n.id}
              style={[styles.card, !n.is_read && styles.cardUnread]}
            >
              <Text style={styles.cardTitle}>{n.title}</Text>
              <Text style={styles.cardBody}>{n.body}</Text>
              <Text style={styles.cardTime}>
                {formatDateTimeDhaka(n.created_at)}
              </Text>
            </View>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing.lg,
  },
  title: { color: colors.text, fontSize: 20, fontWeight: '700' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  readBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.accentSoft,
    paddingHorizontal: 10,
    height: 34,
    borderRadius: radii.md,
  },
  readBtnText: { color: colors.accent, fontSize: 12, fontWeight: '700' },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: { padding: spacing.lg, gap: spacing.md },
  empty: { color: colors.textMuted, fontSize: 13 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: 4,
  },
  cardUnread: {
    borderColor: colors.accentBorder,
  },
  cardTitle: { color: colors.text, fontSize: 14, fontWeight: '700' },
  cardBody: { color: colors.textSecondary, fontSize: 13, lineHeight: 18 },
  cardTime: { color: colors.textMuted, fontSize: 11, marginTop: 4 },
});
