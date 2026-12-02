import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Rect } from 'react-native-svg';
import { colors } from '../theme/tokens';

interface ProgressRingProps {
  progress: number; // 0..1
  size?: number;
  strokeWidth?: number;
  color?: string;
  label: string;
  sublabel?: string;
}

export const ProgressRing: React.FC<ProgressRingProps> = ({
  progress,
  size = 86,
  strokeWidth = 7,
  color = colors.accent,
  label,
  sublabel,
}) => {
  const clamped = Math.max(0, Math.min(1, progress));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - clamped);

  return (
    <View style={styles.ringWrap}>
      <Svg width={size} height={size}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="rgba(255,255,255,0.08)"
          strokeWidth={strokeWidth}
          fill="none"
        />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={color}
          strokeWidth={strokeWidth}
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
          fill="none"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <View style={[styles.ringCenter, { width: size, height: size }]}>
        <Text style={styles.ringLabel}>{label}</Text>
        {sublabel ? <Text style={styles.ringSub}>{sublabel}</Text> : null}
      </View>
    </View>
  );
};

interface MiniBarChartProps {
  values: number[];
  height?: number;
  color?: string;
}

export const MiniBarChart: React.FC<MiniBarChartProps> = ({
  values,
  height = 44,
  color = colors.accent,
}) => {
  const safe = values.length > 0 ? values : [0, 0, 0, 0, 0, 0, 0];
  const max = Math.max(1, ...safe);
  const barWidth = 10;
  const gap = 8;
  const width = safe.length * (barWidth + gap) - gap;

  return (
    <Svg width={width} height={height}>
      {safe.map((v, i) => {
        const barH = Math.max(4, Math.round((v / max) * (height - 4)));
        return (
          <Rect
            key={i}
            x={i * (barWidth + gap)}
            y={height - barH}
            width={barWidth}
            height={barH}
            rx={4}
            fill={v > 0 ? color : 'rgba(255,255,255,0.08)'}
          />
        );
      })}
    </Svg>
  );
};

const styles = StyleSheet.create({
  ringWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringCenter: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringLabel: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
  },
  ringSub: {
    color: colors.textMuted,
    fontSize: 10,
    marginTop: 1,
  },
});
