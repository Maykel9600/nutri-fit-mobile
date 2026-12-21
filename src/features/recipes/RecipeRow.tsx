import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, Text, View } from 'react-native';

import { type Recipe, recipePerServing } from '@/domain/recipes/recipes';
import { useI18n } from '@/i18n/useI18n';
import { createStyles, radius, spacing, useTheme } from '@/ui/theme';

interface Props {
  recipe: Recipe;
  /** Elegir cantidad o ajustar ingredientes. */
  onPress: (recipe: Recipe) => void;
  /** Añadir una ración sin más pasos. */
  onQuickAdd: (recipe: Recipe) => void;
  busy: boolean;
}

export function RecipeRow({ recipe, onPress, onQuickAdd, busy }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { t, num } = useI18n();
  const per = recipePerServing(recipe);

  return (
    <View style={styles.row}>
      <Pressable
        onPress={() => onPress(recipe)}
        style={({ pressed }) => [styles.info, pressed && styles.pressed]}
        accessibilityRole="button"
      >
        <Text style={styles.name} numberOfLines={2}>
          {recipe.name}
        </Text>
        <Text style={styles.meta}>{t('recipe.rowMeta', { kcal: per.kcal, n: recipe.ingredients.length })}</Text>
        <Text style={styles.macros}>
          <Text style={{ color: colors.protein }}>{t('macro.p', { n: num(per.proteinG) })}</Text>
          {'  '}
          <Text style={{ color: colors.carbs }}>{t('macro.c', { n: num(per.carbsG) })}</Text>
          {'  '}
          <Text style={{ color: colors.fat }}>{t('macro.f', { n: num(per.fatG) })}</Text>
        </Text>
      </Pressable>
      <Pressable
        onPress={() => onQuickAdd(recipe)}
        disabled={busy}
        hitSlop={8}
        style={({ pressed }) => [styles.add, (pressed || busy) && styles.pressed]}
        accessibilityRole="button"
        accessibilityLabel={t('recipe.quickAdd', { name: recipe.name })}
      >
        <Ionicons name="add" size={24} color={colors.onPrimary} />
      </Pressable>
    </View>
  );
}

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
  pressed: { opacity: 0.6 },
  info: { flex: 1, gap: 2 },
  name: { color: colors.text, fontWeight: '600' },
  meta: { color: colors.muted, fontSize: 13 },
  macros: { fontSize: 12, fontWeight: '600' },
  add: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
}));
