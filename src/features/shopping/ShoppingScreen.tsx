import Ionicons from '@expo/vector-icons/Ionicons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';

import { shoppingRepository } from '@/data/repositories/shoppingRepository';
import {
  buildShoppingList,
  shoppingAmount,
  SHOPPING_DAYS,
  SHOPPING_GROUPS,
  type ShoppingItem,
} from '@/domain/shopping/shopping';
import { useDietState } from '@/features/diet/dietQueries';
import type { I18n } from '@/i18n/i18n';
import { useI18n } from '@/i18n/useI18n';
import { haptics } from '@/lib/haptics';
import { createId } from '@/lib/id';
import { Button } from '@/ui/components/Button';
import { Notice } from '@/ui/components/Notice';
import { Segmented } from '@/ui/components/Segmented';
import { StateView } from '@/ui/components/StateView';
import { createStyles, radius, spacing, useTheme } from '@/ui/theme';

const KEY = ['shopping'] as const;
const newId = () => createId('sh-');

const labelOf = (i: ShoppingItem, { foodName }: I18n) => foodName({ id: i.foodId ?? '', name: i.name });

function amountOf(i: ShoppingItem, { amount, num }: I18n): string | undefined {
  const a = shoppingAmount(i);
  if (!a) return undefined;
  return a.unit === 'kg' || a.unit === 'l' ? `${num(a.amount)} ${a.unit}` : amount(a.amount, a.unit);
}

export function ShoppingScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const i18n = useI18n();
  const { t } = i18n;
  const queryClient = useQueryClient();
  const list = useQuery({ queryKey: KEY, queryFn: () => shoppingRepository.list(), staleTime: Infinity });
  const plan = useDietState().data?.plan;
  const [days, setDays] = useState<string>('7');
  const [text, setText] = useState('');

  const action = useMutation({
    mutationFn: (run: (repo: typeof shoppingRepository) => Promise<void>) => run(shoppingRepository),
    onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });

  if (list.isPending) return <StateView kind="loading" />;
  if (list.isError) return <StateView kind="error" onRetry={() => void list.refetch()} />;

  const items = list.data;
  const left = items.filter((i) => !i.checked).length;
  const groups = SHOPPING_GROUPS.map((group) => ({ group, items: items.filter((i) => i.group === group) })).filter(
    (g) => g.items.length > 0,
  );

  const add = () => {
    const name = text.trim().replace(/\s+/g, ' ');
    if (!name) return;
    setText('');
    action.mutate((r) => r.add({ id: newId(), name, group: 'other', checked: false, fromPlan: false }));
  };

  const toggle = (i: ShoppingItem) => {
    haptics.tick();
    // La marca se ve al tocar, sin esperar a que se guarde.
    queryClient.setQueryData<ShoppingItem[]>(KEY, (old) => old?.map((x) => (x.id === i.id ? { ...x, checked: !i.checked } : x)));
    action.mutate((r) => r.setChecked(i.id, !i.checked));
  };

  const share = () => {
    const lines = groups.flatMap((g) => {
      const pending = g.items.filter((i) => !i.checked);
      if (pending.length === 0) return [];
      return [
        '',
        t(`shopping.group.${g.group}`),
        ...pending.map((i) => `- ${[labelOf(i, i18n), amountOf(i, i18n)].filter(Boolean).join(': ')}`),
      ];
    });
    void Share.share({ message: [t('nav.shopping'), ...lines].join('\n') }).catch(() => undefined);
  };

  const clear = () =>
    Alert.alert(t('shopping.clearTitle'), t('shopping.clearBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('shopping.clear'), style: 'destructive', onPress: () => action.mutate((r) => r.clear()) },
    ]);

  const fromPlan = items.some((i) => i.fromPlan);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.card}>
        <Text style={styles.text}>{t(plan ? 'shopping.intro' : 'shopping.noPlan')}</Text>
        {plan ? (
          <>
            <Segmented
              options={SHOPPING_DAYS.map((d) => ({ value: String(d), label: t('common.nDays', { n: d }) }))}
              value={days}
              onChange={setDays}
              accessibilityLabel={t('shopping.days')}
            />
            <Button
              variant={fromPlan ? 'secondary' : 'primary'}
              icon="cart-outline"
              label={t(fromPlan ? 'shopping.update' : 'shopping.create')}
              busy={action.isPending}
              onPress={() => action.mutate((r) => r.replacePlanItems(buildShoppingList(plan, Number(days), newId)))}
            />
          </>
        ) : null}
      </View>

      <View style={styles.addRow}>
        <TextInput
          value={text}
          onChangeText={setText}
          onSubmitEditing={add}
          placeholder={t('shopping.placeholder')}
          placeholderTextColor={colors.muted}
          style={styles.input}
          maxLength={60}
          returnKeyType="done"
          submitBehavior="submit"
          accessibilityLabel={t('shopping.add')}
        />
        <Button variant="secondary" label={t('shopping.addButton')} onPress={add} disabled={!text.trim()} />
      </View>

      {action.isError ? <Text style={styles.error}>{t('shopping.error')}</Text> : null}
      {items.length > 0 ? (
        <Text style={styles.status} accessibilityLiveRegion="polite">
          {left === 0 ? t('shopping.done') : t('shopping.left', { n: left, total: items.length })}
        </Text>
      ) : null}

      {groups.map((g) => (
        <View key={g.group} style={styles.card}>
          <Text style={styles.groupTitle} accessibilityRole="header">
            {t(`shopping.group.${g.group}`)}
          </Text>
          {g.items.map((i) => {
            const name = labelOf(i, i18n);
            const amount = amountOf(i, i18n);
            return (
              <View key={i.id} style={styles.row}>
                <Pressable
                  onPress={() => toggle(i)}
                  style={styles.check}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: i.checked }}
                  accessibilityLabel={[name, amount].filter(Boolean).join(', ')}
                >
                  <Ionicons
                    name={i.checked ? 'checkbox' : 'square-outline'}
                    size={24}
                    color={i.checked ? colors.primary : colors.muted}
                  />
                  <Text style={[styles.name, i.checked && styles.checked]}>{name}</Text>
                  {amount ? <Text style={styles.amount}>{amount}</Text> : null}
                </Pressable>
                {!i.fromPlan ? (
                  <Pressable
                    onPress={() => action.mutate((r) => r.remove(i.id))}
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel={t('common.removeName', { name })}
                  >
                    <Ionicons name="close" size={20} color={colors.muted} />
                  </Pressable>
                ) : null}
              </View>
            );
          })}
        </View>
      ))}

      {items.length > 0 ? (
        <>
          {fromPlan ? <Notice text={t('shopping.note')} /> : null}
          <Button variant="secondary" icon="share-outline" label={t('shopping.share')} onPress={share} disabled={left === 0} />
          <Button variant="danger" label={t('shopping.clear')} onPress={clear} />
        </>
      ) : null}
    </ScrollView>
  );
}

const useStyles = createStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing(4), gap: spacing(4), paddingBottom: spacing(12) },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing(4),
    gap: spacing(3),
  },
  text: { color: colors.text, fontSize: 15, lineHeight: 21 },
  addRow: { flexDirection: 'row', gap: spacing(3) },
  input: {
    flex: 1,
    color: colors.text,
    fontSize: 16,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius,
    paddingHorizontal: spacing(3),
    paddingVertical: spacing(3),
  },
  status: { color: colors.muted, fontWeight: '600' },
  groupTitle: { color: colors.text, fontWeight: '600', fontSize: 16 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing(3),
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  check: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing(3), minHeight: 48 },
  name: { flex: 1, color: colors.text, fontSize: 15 },
  checked: { color: colors.muted, textDecorationLine: 'line-through' },
  amount: { color: colors.muted, fontVariant: ['tabular-nums'] },
  error: { color: colors.danger, textAlign: 'center' },
}));
