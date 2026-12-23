import { useKeepAwake } from 'expo-keep-awake';
import { useEffect } from 'react';
import { Pressable, Text, Vibration, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatClock } from '@/domain/workouts/routines';
import { useI18n } from '@/i18n/useI18n';
import { useNow } from '@/lib/useNow';
import { ProgressBar } from '@/ui/components/ProgressBar';
import { toastEnter, toastExit } from '@/ui/motion';
import { createStyles, radius, spacing, useTheme } from '@/ui/theme';

import { useRestTimer } from './useRestTimer';

/** Si la app estuvo en segundo plano y el descanso ya pasó hace rato, no tiene sentido vibrar. */
const LATE_MS = 3000;

/** Cuenta atrás entre series, sobre la pantalla del entreno. */
export function RestBar() {
  const endsAt = useRestTimer((s) => s.endsAt);
  return endsAt ? <Running endsAt={endsAt} /> : null;
}

function Running({ endsAt }: { endsAt: number }) {
  useKeepAwake('rest');
  const styles = useStyles();
  const { colors } = useTheme();
  const { t } = useI18n();
  const { bottom } = useSafeAreaInsets();
  const { totalSec, adjust, stop } = useRestTimer();
  const now = useNow(250).getTime();
  const left = Math.max(0, Math.ceil((endsAt - now) / 1000));
  const over = now >= endsAt;

  useEffect(() => {
    if (!over) return;
    if (Date.now() - endsAt < LATE_MS) Vibration.vibrate([0, 300, 150, 300]);
    stop();
  }, [over, endsAt, stop]);

  return (
    <Animated.View entering={toastEnter} exiting={toastExit} style={[styles.bar, { paddingBottom: spacing(3) + bottom }]}>
      <View style={styles.row}>
        <View style={styles.flex} accessible accessibilityRole="timer" accessibilityLabel={`${t('rest.label')}: ${formatClock(left)}`}>
          <Text style={styles.label}>{t('rest.label')}</Text>
          <Text style={styles.time}>{formatClock(left)}</Text>
        </View>
        <Pill label="−15" a11y={t('rest.less')} onPress={() => adjust(-15)} />
        <Pill label="+15" a11y={t('rest.more')} onPress={() => adjust(15)} />
        <Pill label={t('rest.skip')} onPress={stop} />
      </View>
      <ProgressBar ratio={left / totalSec} color={colors.primary} height={6} />
    </Animated.View>
  );
}

function Pill({ label, a11y, onPress }: { label: string; a11y?: string; onPress: () => void }) {
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.pill, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={a11y ?? label}
    >
      <Text style={styles.pillText}>{label}</Text>
    </Pressable>
  );
}

const useStyles = createStyles((colors) => ({
  bar: {
    backgroundColor: colors.card,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingHorizontal: spacing(4),
    paddingTop: spacing(3),
    gap: spacing(2),
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing(2) },
  flex: { flex: 1 },
  label: { color: colors.muted, fontSize: 12 },
  time: { color: colors.text, fontSize: 26, fontWeight: '700', fontVariant: ['tabular-nums'] },
  pill: {
    minHeight: 44,
    minWidth: 52,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing(3),
  },
  pillText: { color: colors.primary, fontWeight: '700' },
  pressed: { opacity: 0.7 },
}));
