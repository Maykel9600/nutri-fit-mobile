import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { explainItem, itemAmount, itemId, itemNutrients, mealTotals } from '@/domain/diet/plan';
import type { PlanItem, PlanMeal } from '@/domain/diet/types';
import type { Goal } from '@/domain/nutrition/types';
import { useI18n } from '@/i18n/useI18n';
import { Button } from '@/ui/components/Button';
import { createStyles, radius, spacing, useTheme } from '@/ui/theme';

interface Props {
  meal: PlanMeal;
  goal: Goal;
  onTogglePin: () => void;
  busy: boolean;
}

export function PlanMealCard({ meal, goal, onTogglePin, busy }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { t, int, num } = useI18n();
  const name = t(`diet.slot.${meal.slot}`);
  const totals = mealTotals(meal);

  return (
    <View style={[styles.card, meal.pinned && styles.cardPinned]}>
      <View style={styles.header}>
        <View style={styles.flex}>
          <Text style={styles.title} accessibilityRole="header">
            {name}
          </Text>
          <Text style={styles.muted}>
            {int(totals.kcal)} kcal · {t('macro.p', { n: num(totals.proteinG, 0) })} ·{' '}
            {t('macro.c', { n: num(totals.carbsG, 0) })} · {t('macro.f', { n: num(totals.fatG, 0) })}
          </Text>
          {meal.pinned ? <Text style={styles.pinned}>{t('diet.pinned')}</Text> : null}
        </View>
        <Pressable
          onPress={onTogglePin}
          disabled={busy || meal.items.length === 0}
          hitSlop={10}
          style={[styles.iconButton, meal.pinned && styles.iconButtonOn]}
          accessibilityRole="button"
          accessibilityState={{ selected: meal.pinned }}
          accessibilityLabel={t(meal.pinned ? 'diet.unpin' : 'diet.pin', { meal: name.toLowerCase() })}
        >
          <Ionicons name={meal.pinned ? 'lock-closed' : 'lock-open-outline'} size={18} color={colors.primary} />
        </Pressable>
      </View>

      {meal.items.length === 0 ? <Text style={styles.empty}>{t('diet.emptyMeal')}</Text> : null}
      {meal.items.map((i) => (
        <ItemRow key={itemId(i)} item={i} meal={meal} goal={goal} />
      ))}

      {meal.items.length > 0 ? (
        <View style={styles.footer}>
          <Button
            variant="secondary"
            icon="add"
            label={t('diet.logMeal')}
            accessibilityLabel={`${t('diet.logMeal')}: ${name}`}
            onPress={() => router.push({ pathname: '/diet-log', params: { slot: meal.slot } })}
          />
        </View>
      ) : null}
    </View>
  );
}

function ItemRow({ item, meal, goal }: { item: PlanItem; meal: PlanMeal; goal: Goal }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { t, m, int, num, amount, foodName } = useI18n();
  const name = item.kind === 'food' ? foodName(item.food) : item.recipe.name;
  const n = itemNutrients(item);
  const qty = itemAmount(item);
  const grams = item.kind === 'food' && qty.unit !== 'g' && qty.unit !== 'ml' ? ` (${num(item.grams)} g)` : '';

  return (
    <View style={styles.item}>
      <View style={styles.flex}>
        <Text style={styles.name}>{name}</Text>
        <Text style={styles.amount}>
          {amount(qty.amount, qty.unit)}
          {grams}
        </Text>
        <Text style={styles.macros}>
          {int(n.kcal)} kcal{'  '}
          <Text style={{ color: colors.protein }}>{t('macro.p', { n: num(n.proteinG) })}</Text>
          {'  '}
          <Text style={{ color: colors.carbs }}>{t('macro.c', { n: num(n.carbsG) })}</Text>
          {'  '}
          <Text style={{ color: colors.fat }}>{t('macro.f', { n: num(n.fatG) })}</Text>
        </Text>
        <Text style={styles.muted}>{explainItem(item, goal).map(m).join(' · ')}</Text>
      </View>
      <Pressable
        onPress={() => router.push({ pathname: '/diet-swap', params: { slot: meal.slot, id: itemId(item) } })}
        hitSlop={10}
        style={styles.iconButton}
        accessibilityRole="button"
        accessibilityLabel={t('diet.swap', { name })}
      >
        <Ionicons name="swap-horizontal" size={18} color={colors.primary} />
      </Pressable>
    </View>
  );
}

const useStyles = createStyles((colors) => ({
  card: { backgroundColor: colors.card, borderRadius: radius, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  cardPinned: { borderColor: colors.primary },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing(3), padding: spacing(4) },
  flex: { flex: 1, gap: 2 },
  title: { color: colors.text, fontSize: 17, fontWeight: '700' },
  muted: { color: colors.muted, fontSize: 13 },
  pinned: { color: colors.primary, fontSize: 12, fontWeight: '600' },
  empty: { color: colors.muted, padding: spacing(4), paddingTop: 0 },
  iconButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconButtonOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing(3),
    paddingVertical: spacing(3),
    paddingHorizontal: spacing(4),
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  name: { color: colors.text, fontWeight: '600', fontSize: 15 },
  amount: { color: colors.text },
  macros: { color: colors.text, fontSize: 13 },
  footer: { padding: spacing(4), borderTopWidth: 1, borderTopColor: colors.border },
}));
