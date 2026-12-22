import { router, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';

import { findSwaps, itemAmount, itemId, type Swap } from '@/domain/diet/plan';
import { type PlanItem, SLOT_MEAL } from '@/domain/diet/types';
import { useI18n } from '@/i18n/useI18n';
import { StateView } from '@/ui/components/StateView';
import { createStyles, radius, spacing } from '@/ui/theme';

import { replaceItem, useDietCatalog, useDietState, useUpdatePlan } from './dietQueries';

/** Equivalentes de un elemento del plan (`?slot&id`). */
export function DietSwapScreen() {
  const styles = useStyles();
  const { t, amount, foodName } = useI18n();
  const { slot, id } = useLocalSearchParams<{ slot?: string; id?: string }>();
  const state = useDietState();
  const catalog = useDietCatalog();
  const update = useUpdatePlan();

  const meal = state.data?.plan?.meals.find((m) => m.slot === slot);
  const item = meal?.items.find((i) => itemId(i) === id);
  const exclusions = state.data?.prefs.exclusions;
  const swaps = useMemo(
    () =>
      meal && item && catalog.data && exclusions
        ? findSwaps(item, { ...catalog.data, exclusions, exclude: meal.items.map(itemId), meal: SLOT_MEAL[meal.slot] })
        : [],
    [meal, item, catalog.data, exclusions],
  );

  if (state.isPending || catalog.isPending) return <StateView kind="loading" />;
  if (state.isError || catalog.isError) {
    return (
      <StateView
        kind="error"
        message={t('diet.loadError')}
        onRetry={() => {
          void state.refetch();
          void catalog.refetch();
        }}
      />
    );
  }
  if (!meal || !item) return <StateView kind="empty" message={t('diet.gone')} />;

  const nameOf = (i: PlanItem) => (i.kind === 'food' ? foodName(i.food) : i.recipe.name);
  const amountOf = (i: PlanItem) => {
    const a = itemAmount(i);
    return amount(a.amount, a.unit);
  };

  return (
    <FlatList
      style={styles.screen}
      contentContainerStyle={styles.content}
      data={swaps}
      keyExtractor={(s) => itemId(s.item)}
      ListHeaderComponent={
        <View style={styles.header}>
          <Text style={styles.hint}>
            {t('diet.swapHint', {
              match: t(item.role === 'protein' ? 'diet.match.protein' : 'diet.match.kcal'),
              amount: amountOf(item),
              name: nameOf(item),
            })}
          </Text>
          {update.isError ? <Text style={styles.error}>{t('diet.saveError')}</Text> : null}
        </View>
      }
      ListEmptyComponent={<StateView kind="empty" compact message={t('diet.noSwaps')} />}
      renderItem={({ item: swap }) => (
        <SwapRow
          swap={swap}
          name={nameOf(swap.item)}
          amount={amountOf(swap.item)}
          disabled={update.isPending}
          onPress={() => update.mutate(replaceItem(meal.slot, itemId(item), swap.item), { onSuccess: () => router.back() })}
        />
      )}
    />
  );
}

interface RowProps {
  swap: Swap;
  name: string;
  amount: string;
  disabled: boolean;
  onPress: () => void;
}

function SwapRow({ swap: { nutrients: n, delta }, name, amount, disabled, onPress }: RowProps) {
  const styles = useStyles();
  const { t, num, int } = useI18n();
  const signed = (text: string, value: number) => (value > 0 && text !== '0' ? `+${text}` : text);
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      accessibilityRole="button"
    >
      <Text style={styles.name}>{name}</Text>
      <Text style={styles.amount}>
        {amount} · {int(n.kcal)} kcal · {t('macro.p', { n: num(n.proteinG) })} · {t('macro.c', { n: num(n.carbsG) })} ·{' '}
        {t('macro.f', { n: num(n.fatG) })}
      </Text>
      <Text style={styles.delta}>
        {t('diet.delta', { kcal: signed(int(delta.kcal), delta.kcal), protein: signed(num(delta.proteinG), delta.proteinG) })}
      </Text>
    </Pressable>
  );
}

const useStyles = createStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing(4), gap: spacing(3), paddingBottom: spacing(12) },
  header: { gap: spacing(2) },
  hint: { color: colors.muted },
  error: { color: colors.danger },
  row: {
    backgroundColor: colors.card,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing(4),
    gap: 3,
  },
  pressed: { borderColor: colors.primary },
  name: { color: colors.text, fontWeight: '600', fontSize: 15 },
  amount: { color: colors.text, fontSize: 13 },
  delta: { color: colors.muted, fontSize: 13 },
}));
