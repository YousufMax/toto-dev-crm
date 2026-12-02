import React from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { ChevronRight } from 'lucide-react-native';
import { colors, radius, shadows, spacing } from '../theme/colors';

export function ScreenHeader({
  eyebrow,
  title,
  right,
}: {
  eyebrow?: string;
  title: string;
  right?: React.ReactNode;
}) {
  return (
    <View style={styles.screenHeader}>
      <View style={{ flex: 1 }}>
        {eyebrow ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}
        <Text style={styles.largeTitle}>{title}</Text>
      </View>
      {right ? <View style={styles.headerRight}>{right}</View> : null}
    </View>
  );
}

export function Card({
  children,
  style,
  elevated,
  accent,
}: {
  children: React.ReactNode;
  style?: ViewStyle;
  elevated?: boolean;
  accent?: boolean;
}) {
  return (
    <View
      style={[
        styles.card,
        shadows.card,
        elevated && styles.cardElevated,
        accent && styles.cardAccent,
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function GroupedList({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: ViewStyle;
}) {
  const items = React.Children.toArray(children).filter(Boolean);
  return (
    <View style={[styles.groupedList, style]}>
      {items.map((child, idx) => (
        <View key={idx}>
          {child}
          {idx < items.length - 1 ? <View style={styles.groupedDivider} /> : null}
        </View>
      ))}
    </View>
  );
}

export function GroupedRow({
  icon,
  title,
  subtitle,
  value,
  onPress,
  chevron = false,
  danger = false,
}: {
  icon?: React.ReactNode;
  title: string;
  subtitle?: string;
  value?: string;
  onPress?: () => void;
  chevron?: boolean;
  danger?: boolean;
}) {
  const Wrapper: any = onPress ? TouchableOpacity : View;
  return (
    <Wrapper
      activeOpacity={0.65}
      onPress={onPress}
      style={styles.groupedRow}
    >
      {icon ? <View style={styles.groupedIcon}>{icon}</View> : null}
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[styles.groupedTitle, danger && { color: colors.rose }]}>{title}</Text>
        {subtitle ? <Text style={styles.groupedSub}>{subtitle}</Text> : null}
      </View>
      {value ? <Text style={styles.groupedValue}>{value}</Text> : null}
      {chevron ? <ChevronRight size={16} color={colors.textMuted} /> : null}
    </Wrapper>
  );
}

export function Badge({
  label,
  tone = 'primary',
  dot = false,
}: {
  label: string;
  tone?: 'primary' | 'success' | 'danger' | 'warning' | 'neutral' | 'sky';
  dot?: boolean;
}) {
  const palette = {
    primary: { bg: colors.primaryDim, text: colors.primaryBright, border: colors.primaryBorder },
    success: { bg: colors.emeraldDim, text: colors.emerald, border: 'rgba(48, 209, 88, 0.25)' },
    danger: { bg: colors.roseDim, text: colors.rose, border: 'rgba(255, 69, 58, 0.25)' },
    warning: { bg: colors.amberDim, text: colors.amber, border: 'rgba(255, 159, 10, 0.25)' },
    sky: { bg: colors.skyDim, text: colors.sky, border: 'rgba(100, 210, 255, 0.25)' },
    neutral: { bg: 'rgba(255,255,255,0.07)', text: colors.textSecondary, border: colors.border },
  }[tone];

  return (
    <View style={[styles.badge, { backgroundColor: palette.bg, borderColor: palette.border }]}>
      {dot ? <View style={[styles.badgeDot, { backgroundColor: palette.text }]} /> : null}
      <Text style={[styles.badgeText, { color: palette.text }]}>{label}</Text>
    </View>
  );
}

export function Button({
  title,
  onPress,
  variant = 'primary',
  loading = false,
  disabled = false,
  icon,
  style,
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'success' | 'ghost';
  loading?: boolean;
  disabled?: boolean;
  icon?: React.ReactNode;
  style?: ViewStyle;
}) {
  const bgMap = {
    primary: colors.ctaBg,
    secondary: colors.surfaceElevated,
    danger: colors.roseDim,
    success: colors.emerald,
    ghost: 'transparent',
  };
  const textMap = {
    primary: colors.ctaText,
    secondary: colors.text,
    danger: colors.rose,
    success: '#000000',
    ghost: colors.primaryBright,
  };

  return (
    <TouchableOpacity
      activeOpacity={0.76}
      disabled={disabled || loading}
      onPress={onPress}
      style={[
        styles.btn,
        { backgroundColor: bgMap[variant] },
        variant === 'secondary' && { borderWidth: 1, borderColor: colors.borderLight },
        variant === 'danger' && { borderWidth: 1, borderColor: 'rgba(255, 69, 58, 0.28)' },
        (disabled || loading) && { opacity: 0.45 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={textMap[variant]} />
      ) : (
        <View style={styles.btnContent}>
          {icon}
          <Text style={[styles.btnText, { color: textMap[variant] }]}>{title}</Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { key: T; label: string }[];
  value: T;
  onChange: (next: T) => void;
}) {
  return (
    <View style={styles.segTrack}>
      {options.map((opt) => {
        const active = opt.key === value;
        return (
          <TouchableOpacity
            key={opt.key}
            activeOpacity={0.8}
            style={[styles.segItem, active && styles.segItemActive]}
            onPress={() => onChange(opt.key)}
          >
            <Text numberOfLines={1} style={[styles.segText, active && styles.segTextActive]}>
              {opt.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

export function SectionHeader({
  title,
  actionLabel,
  onAction,
}: {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {actionLabel && onAction && (
        <TouchableOpacity activeOpacity={0.7} onPress={onAction}>
          <Text style={styles.sectionAction}>{actionLabel}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

export function ProgressRing({
  progress,
  size = 68,
  strokeWidth = 6,
  color = colors.emerald,
  label,
}: {
  progress: number;
  size?: number;
  strokeWidth?: number;
  color?: string;
  label?: string;
}) {
  const clamped = Math.min(1, Math.max(0, progress));
  const r = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * r;
  const dashOffset = circumference * (1 - clamped);

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke="rgba(255,255,255,0.08)"
          strokeWidth={strokeWidth}
          fill="none"
        />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={strokeWidth}
          fill="none"
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={dashOffset}
          strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      {label !== undefined && <Text style={styles.ringLabel}>{label}</Text>}
    </View>
  );
}

export function SparklineChart({
  values,
  height = 52,
  color = colors.emerald,
}: {
  values: number[];
  height?: number;
  color?: string;
}) {
  const safe = values.length > 1 ? values : [0, 1, 0.5, 1];
  const width = 280;
  const max = Math.max(...safe, 1);
  const min = Math.min(...safe, 0);
  const span = max - min || 1;

  const pts = safe.map((v, idx) => {
    const x = (idx / (safe.length - 1)) * width;
    const y = height - 6 - ((v - min) / span) * (height - 12);
    return { x, y };
  });

  const linePath = pts
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${width} ${height} L 0 ${height} Z`;

  return (
    <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none">
      <Defs>
        <LinearGradient id="sparkGrad" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor={color} stopOpacity="0.24" />
          <Stop offset="100%" stopColor={color} stopOpacity="0.0" />
        </LinearGradient>
      </Defs>
      <Path d={areaPath} fill="url(#sparkGrad)" />
      <Path d={linePath} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" />
    </Svg>
  );
}

export function LoadingView({ message = 'Loading...' }: { message?: string }) {
  return (
    <View style={styles.centerBox}>
      <ActivityIndicator size="large" color={colors.textSecondary} />
      <Text style={styles.mutedText}>{message}</Text>
    </View>
  );
}

export function EmptyState({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <Card style={styles.emptyCard}>
      <Text style={styles.emptyTitle}>{title}</Text>
      {subtitle ? <Text style={styles.emptySubtitle}>{subtitle}</Text> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  screenHeader: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
  },
  eyebrow: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 1.1,
    textTransform: 'uppercase',
    marginBottom: 2,
  },
  largeTitle: {
    color: colors.text,
    fontSize: 30,
    fontWeight: '700',
    letterSpacing: -0.9,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderLight,
    padding: spacing.lg,
  },
  cardElevated: {
    backgroundColor: colors.surfaceElevated,
  },
  cardAccent: {
    backgroundColor: colors.surface,
    borderColor: colors.borderLight,
  },
  groupedList: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderLight,
    overflow: 'hidden',
  },
  groupedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
    paddingHorizontal: spacing.lg,
    gap: 12,
  },
  groupedDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.divider,
    marginLeft: spacing.lg,
  },
  groupedIcon: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  groupedTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '500',
    letterSpacing: -0.2,
  },
  groupedSub: {
    color: colors.textMuted,
    fontSize: 12,
  },
  groupedValue: {
    color: colors.textSecondary,
    fontSize: 14,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 3.5,
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignSelf: 'flex-start',
  },
  badgeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.1,
  },
  btn: {
    borderRadius: radius.md,
    height: 48,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  btnText: {
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: -0.25,
  },
  segTrack: {
    flexDirection: 'row',
    backgroundColor: '#1C1C1F',
    borderRadius: 11,
    padding: 3,
    gap: 3,
  },
  segItem: {
    flex: 1,
    paddingVertical: 7.5,
    paddingHorizontal: 6,
    borderRadius: 8.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segItemActive: {
    backgroundColor: '#323238',
  },
  segText: {
    color: colors.textSecondary,
    fontSize: 12.5,
    fontWeight: '500',
  },
  segTextActive: {
    color: colors.text,
    fontWeight: '600',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.sm,
    marginBottom: spacing.xs,
  },
  sectionTitle: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.2,
    textTransform: 'uppercase',
  },
  sectionAction: {
    color: colors.primaryBright,
    fontSize: 13.5,
    fontWeight: '600',
  },
  ringLabel: {
    position: 'absolute',
    color: colors.text,
    fontSize: 12.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    padding: spacing.xxl,
  },
  mutedText: {
    color: colors.textSecondary,
    fontSize: 13.5,
    fontWeight: '500',
  },
  emptyCard: {
    alignItems: 'center',
    paddingVertical: spacing.xxl,
    gap: 4,
  },
  emptyTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  emptySubtitle: {
    color: colors.textMuted,
    fontSize: 13,
    textAlign: 'center',
  },
});
