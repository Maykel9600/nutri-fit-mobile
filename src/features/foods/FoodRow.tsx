import Ionicons from '@expo/vector-icons/Ionicons';
import { memo } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import type { StoredFood } from '@/domain/foods/types';
import { colors, radius, spacing } from '@/ui/theme';

interface Props {
  food: StoredFood;
  onPress: (food: StoredFood) => void;
  onToggleFavorite: (food: StoredFood) => void;
}

const fmt = (n: number) => n.toLocaleString('es-ES', { maximumFractionDigits: 1 });

function FoodRowBase({ food, onPress, onToggleFavorite }: Props) {
  const { per100g } = food;

  return (
    <Pressable
      onPress={() => onPress(food)}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityHint="Elige la cantidad y añádelo al diario"
      accessibilityLabel={`${food.name}${food.brand ? `, ${food.brand}` : ''}, ${per100g.kcal} kilocalorías por 100 gramos`}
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
          {food.name}
        </Text>
        <Text style={styles.meta} numberOfLines={1}>
          {food.brand ? `${food.brand} · ` : ''}
          <Text style={styles.kcal}>{per100g.kcal} kcal</Text> / 100 g
          {food.servingG ? ` · ración ${fmt(food.servingG)} g` : ''}
        </Text>
        <Text style={styles.macros}>
          <Text style={{ color: colors.protein }}>P {fmt(per100g.proteinG)}</Text>
          {'  '}
          <Text style={{ color: colors.carbs }}>C {fmt(per100g.carbsG)}</Text>
          {'  '}
          <Text style={{ color: colors.fat }}>G {fmt(per100g.fatG)}</Text>
        </Text>
      </View>

      <Pressable
        onPress={() => onToggleFavorite(food)}
        hitSlop={12}
        accessibilityRole="button"
        accessibilityLabel={food.isFavorite ? 'Quitar de favoritos' : 'Añadir a favoritos'}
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

const styles = StyleSheet.create({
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
});
