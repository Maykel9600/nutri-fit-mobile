import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { type DietPrefs, EXCLUSIONS, MEALS_PER_DAY } from '@/domain/diet/types';
import type { Goal } from '@/domain/nutrition/types';
import type { Recipe } from '@/domain/recipes/recipes';
import { useI18n } from '@/i18n/useI18n';
import { Chip } from '@/ui/components/Chip';
import { Segmented } from '@/ui/components/Segmented';
import { createStyles, radius, spacing, useTheme } from '@/ui/theme';

const GOALS: readonly Goal[] = ['cut', 'maintain', 'bulk'];

interface Props {
  prefs: DietPrefs;
  /** Fase efectiva: la elegida o la del perfil. */
  goal: Goal;
  profileGoal: Goal;
  minor: boolean;
  recipes: readonly Recipe[];
  pinned: readonly string[];
  initiallyOpen: boolean;
  onChange: (patch: Partial<DietPrefs>) => void;
  onTogglePreset: (id: string, pinned: boolean) => void;
}

export function DietPreferences(props: Props) {
  const { prefs, goal, profileGoal, minor, recipes, pinned, initiallyOpen, onChange, onTogglePreset } = props;
  const styles = useStyles();
  const { colors } = useTheme();
  const { t } = useI18n();
  const [open, setOpen] = useState(initiallyOpen);
  const summary = [
    t(`diet.goal.${goal}`),
    t('diet.mealsN', { n: prefs.mealsPerDay }),
    ...prefs.exclusions.map((e) => t(`diet.exclusion.${e}`)),
  ].join(' · ');

  return (
    <View style={styles.card}>
      <Pressable
        onPress={() => setOpen((v) => !v)}
        style={styles.header}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
      >
        <View style={styles.flex}>
          <Text style={styles.title}>{t('diet.preferences')}</Text>
          <Text style={styles.muted}>{summary}</Text>
        </View>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={20} color={colors.muted} />
      </Pressable>

      {open ? (
        <View style={styles.body}>
          {minor ? (
            <Text style={styles.muted}>{t('diet.minorNotice')}</Text>
          ) : (
            <View style={styles.group}>
              <Text style={styles.label}>{t('diet.goal')}</Text>
              <Segmented
                options={GOALS.map((g) => ({ value: g, label: t(`diet.goal.${g}`) }))}
                value={goal}
                onChange={(g) => onChange({ goal: g === profileGoal ? null : g })}
                accessibilityLabel={t('diet.goal')}
              />
              <Text style={styles.muted}>
                {t(`diet.goal.${goal}.hint`)}
                {goal !== profileGoal ? ` ${t('diet.goalOther')}` : ''}
              </Text>
            </View>
          )}

          <View style={styles.group}>
            <Text style={styles.label}>{t('diet.meals')}</Text>
            <Segmented
              options={MEALS_PER_DAY.map((n) => ({ value: String(n), label: String(n) }))}
              value={String(prefs.mealsPerDay)}
              onChange={(v) => onChange({ mealsPerDay: MEALS_PER_DAY.find((n) => String(n) === v) ?? 4 })}
              accessibilityLabel={t('diet.meals')}
            />
          </View>

          <View style={styles.group}>
            <Text style={styles.label}>{t('diet.exclusions')}</Text>
            <View style={styles.chips}>
              {EXCLUSIONS.map((e) => {
                const selected = prefs.exclusions.includes(e);
                return (
                  <Chip
                    key={e}
                    label={t(`diet.exclusion.${e}`)}
                    selected={selected}
                    onPress={() =>
                      onChange({
                        exclusions: EXCLUSIONS.filter((x) => (x === e ? !selected : prefs.exclusions.includes(x))),
                      })
                    }
                  />
                );
              })}
            </View>
            <Text style={styles.muted}>{t('diet.exclusionsHint')}</Text>
          </View>

          {recipes.length > 0 ? (
            <View style={styles.group}>
              <Text style={styles.label}>{t('diet.presets')}</Text>
              <View style={styles.chips}>
                {recipes.map((r) => {
                  const selected = pinned.includes(r.id);
                  return <Chip key={r.id} label={r.name} selected={selected} onPress={() => onTogglePreset(r.id, !selected)} />;
                })}
              </View>
              <Text style={styles.muted}>{t('diet.presetsHint')}</Text>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const useStyles = createStyles((colors) => ({
  card: { backgroundColor: colors.card, borderRadius: radius, borderWidth: 1, borderColor: colors.border },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing(3), padding: spacing(4) },
  flex: { flex: 1, gap: 2 },
  title: { color: colors.text, fontWeight: '600', fontSize: 16 },
  body: { padding: spacing(4), paddingTop: 0, gap: spacing(5) },
  group: { gap: spacing(2) },
  label: { color: colors.text, fontWeight: '600' },
  muted: { color: colors.muted, fontSize: 13 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing(2) },
}));
