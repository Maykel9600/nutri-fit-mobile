import Ionicons from '@expo/vector-icons/Ionicons';
import { memo } from 'react';
import { Image, Pressable, Text, View } from 'react-native';

import { isUserFood } from '@/domain/foods/customFood';
import { baseUnitOf } from '@/domain/foods/portion';
import type { StoredFood } from '@/domain/foods/types';
import { useI18n } from '@/i18n/useI18n';
import { createStyles, radius, spacing, useTheme } from '@/ui/theme';

interface Props {
  food: StoredFood;
  onPress: (food: StoredFood) => void;
  onToggleFavorite: (food: StoredFood) => void;
}

function FoodRowBase({ food, onPress, onToggleFavorite }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { t, num, unit, foodName } = useI18n();
  const { per100g } = food;
  const name = foodName(food);
  const base = baseUnitOf(food);
  const own = isUserFood(food);

  return (
    <Pressable
      onPress={() => onPress(food)}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityHint={t('food.selectHint')}
      accessibilityLabel={t('food.a11y.row', {
        name: food.brand ? `${name}, ${food.brand}` : name,
        kcal: num(per100g.kcal),
        unit: base,
      })}
    >
      {food.imageUrl ? (
        <Image source={{ uri: food.imageUrl }} style={styles.thumb} accessibilityIgnoresInvertColors />
      ) : (
        <View style={[styles.thumb, styles.thumbEmpty]}>
          <Ionicons name="nutrition-outline" size={20} color={colors.muted} />
        </View>
      )}

      <View style={styles.info}>
        <Text style={styles.name} numberOfLines={2}>
          {name}
        </Text>
        <Text style={styles.meta} numberOfLines={1}>
          {own ? `${t('food.own')} · ` : ''}
          {food.brand ? `${food.brand} · ` : ''}
          <Text style={styles.kcal}>{num(per100g.kcal)} kcal</Text> / 100 {base}
          {food.servingG
            ? ` · ${t('food.serving', { name: unit(food.servingUnit ?? 'serving'), size: num(food.servingG), unit: base })}`
            : ''}
        </Text>
        <Text style={styles.macros}>
          <Text style={{ color: colors.protein }}>{t('macro.p', { n: num(per100g.proteinG) })}</Text>
          {'  '}
          <Text style={{ color: colors.carbs }}>{t('macro.c', { n: num(per100g.carbsG) })}</Text>
          {'  '}
          <Text style={{ color: colors.fat }}>{t('macro.f', { n: num(per100g.fatG) })}</Text>
        </Text>
      </View>

      <Pressable
        onPress={() => onToggleFavorite(food)}
        hitSlop={12}
        accessibilityRole="button"
        accessibilityLabel={t(food.isFavorite ? 'food.unfavorite' : 'food.favorite')}
      >
        <Ionicons
          name={food.isFavorite ? 'star' : 'star-outline'}
          size={22}
          color={food.isFavorite ? colors.warning : colors.muted}
        />
      </Pressable>
    </Pressable>
  );
}

export const FoodRow = memo(FoodRowBase);

const useStyles = createStyles((colors) => ({
  row: {
    backgroundColor: colors.card,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing(3),
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing(3),
  },
  pressed: { opacity: 0.8 },
  thumb: { width: 48, height: 48, borderRadius: 8, backgroundColor: colors.bg },
  thumbEmpty: { alignItems: 'center', justifyContent: 'center' },
  info: { flex: 1, gap: 2 },
  name: { color: colors.text, fontWeight: '600' },
  meta: { color: colors.muted, fontSize: 13 },
  kcal: { color: colors.primary, fontWeight: '600' },
  macros: { fontSize: 12, fontWeight: '600' },
}));
