import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';

import { parseAmount } from '@/domain/diary/diary';
import { amountUnits, nutrientsForGrams } from '@/domain/foods/portion';
import { type RecipeErrors, type RecipeIngredient, recipePerServing, recipeTotals, validateRecipe } from '@/domain/recipes/recipes';
import { useI18n } from '@/i18n/useI18n';
import { createId } from '@/lib/id';
import { Button } from '@/ui/components/Button';
import { FormField } from '@/ui/components/FormField';
import { NutrientTotals } from '@/ui/components/NutrientTotals';
import { createStyles, radius, spacing, useTheme } from '@/ui/theme';

import { useDeleteRecipe, useSaveRecipe } from './recipeQueries';
import { type DraftIngredient, useRecipeDraft } from './useRecipeDraft';

/** Crear o editar una receta. El borrador está en `useRecipeDraft`: el buscador añade ahí los ingredientes. */
export function RecipeScreen() {
  const styles = useStyles();
  const { t, m, decimal } = useI18n();
  const draft = useRecipeDraft();
  const save = useSaveRecipe();
  const remove = useDeleteRecipe();
  const [submitted, setSubmitted] = useState(false);
  const busy = save.isPending || remove.isPending;

  const ingredients: RecipeIngredient[] = draft.ingredients.map((i) => {
    const parsed = parseAmount(i.amount, i.food, i.unit, decimal);
    return { id: i.id, food: i.food, unit: i.unit, amount: parsed.ok ? parsed.amount : 0, grams: parsed.ok ? parsed.grams : 0 };
  });
  const result = validateRecipe({ name: draft.name, servings: draft.servings, ingredients }, decimal);
  const errors: RecipeErrors = submitted && !result.ok ? result.errors : {};
  const servings = result.ok ? result.servings : 1;

  const onSave = () => {
    setSubmitted(true);
    if (!result.ok || busy) return;
    save.mutate(
      {
        id: draft.id ?? createId('r_'),
        name: result.name,
        servings: result.servings,
        ingredients,
        updatedAt: new Date().toISOString(),
      },
      {
        onSuccess: () => {
          router.back();
          draft.reset();
        },
      },
    );
  };

  const onDelete = () => {
    const { id } = draft;
    if (!id) {
      router.back();
      draft.reset();
      return;
    }
    Alert.alert(t('recipe.deleteTitle'), t('recipe.deleteBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () =>
          remove.mutate(id, {
            onSuccess: () => {
              router.dismissTo('/food-search');
              draft.reset();
            },
          }),
      },
    ]);
  };

  const hasContent = draft.id || draft.name || draft.ingredients.length > 0;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <FormField
        label={t('recipe.name')}
        keyboardType="default"
        value={draft.name}
        onChangeText={(name) => draft.patch({ name })}
        placeholder={t('recipe.namePlaceholder')}
        error={errors.name && m(errors.name)}
      />
      <FormField
        label={t('recipe.servings')}
        value={draft.servings}
        onChangeText={(value) => draft.patch({ servings: value })}
        error={errors.servings && m(errors.servings)}
        selectTextOnFocus
      />

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t('recipe.ingredients')}</Text>
        {draft.ingredients.length === 0 ? <Text style={styles.muted}>{t('recipe.empty')}</Text> : null}
        {draft.ingredients.map((i) => (
          <IngredientEditor key={i.id} ingredient={i} />
        ))}
        {errors.ingredients ? <Text style={styles.error}>{m(errors.ingredients)}</Text> : null}
        <Button
          variant="secondary"
          icon="add"
          label={t('recipe.addIngredient')}
          onPress={() => router.push({ pathname: '/food-search', params: { pick: 'recipe' } })}
        />
      </View>

      {ingredients.length > 0 ? (
        <>
          <NutrientTotals title={t('recipe.perServing')} nutrients={recipePerServing({ ingredients, servings })} />
          {servings > 1 ? <NutrientTotals title={t('recipe.total')} nutrients={recipeTotals({ ingredients })} /> : null}
        </>
      ) : null}

      {save.error || remove.error ? <Text style={styles.error}>{t('diary.saveError')}</Text> : null}
      <Button label={t('recipe.save')} onPress={onSave} busy={busy} />
      {hasContent ? (
        <Button
          variant="danger"
          icon="trash-outline"
          label={t(draft.id ? 'common.delete' : 'recipe.discard')}
          onPress={onDelete}
          disabled={busy}
        />
      ) : null}
    </ScrollView>
  );
}

function IngredientEditor({ ingredient }: { ingredient: DraftIngredient }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { t, m, decimal, unit, foodName } = useI18n();
  const update = useRecipeDraft((s) => s.updateIngredient);
  const removeIngredient = useRecipeDraft((s) => s.removeIngredient);
  const { id, food } = ingredient;
  const name = foodName(food);
  const units = amountUnits(food);
  const parsed = parseAmount(ingredient.amount, food, ingredient.unit, decimal);
  const kcal = parsed.ok ? nutrientsForGrams(food.per100g, parsed.grams).kcal : 0;

  return (
    <View style={styles.ingredient}>
      <View style={styles.ingredientHead}>
        <Text style={styles.ingredientName} numberOfLines={2}>
          {name}
          {food.brand ? <Text style={styles.muted}> · {food.brand}</Text> : null}
        </Text>
        <Text style={styles.muted}>{kcal} kcal</Text>
        <Pressable
          onPress={() => removeIngredient(id)}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={t('common.removeName', { name })}
        >
          <Ionicons name="trash-outline" size={20} color={colors.danger} />
        </Pressable>
      </View>
      <View style={styles.amountRow}>
        <View style={styles.amount}>
          <FormField
            accessibilityLabel={t('recipe.amountOf', { name })}
            value={ingredient.amount}
            onChangeText={(amount) => update(id, { amount })}
            unit={units.length === 1 ? units[0] : undefined}
            error={parsed.ok ? undefined : m(parsed.error)}
            selectTextOnFocus
          />
        </View>
        {units.length > 1
          ? units.map((u) => (
              <Pressable
                key={u}
                onPress={() => update(id, { unit: u })}
                style={[styles.unit, u === ingredient.unit && styles.unitSelected]}
                accessibilityRole="radio"
                accessibilityState={{ selected: u === ingredient.unit }}
              >
                <Text style={u === ingredient.unit ? styles.unitTextSelected : styles.unitText}>{unit(u)}</Text>
              </Pressable>
            ))
          : null}
      </View>
    </View>
  );
}

const useStyles = createStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing(4), gap: spacing(5), paddingBottom: spacing(12) },
  section: { gap: spacing(3) },
  sectionTitle: { color: colors.text, fontWeight: '600', fontSize: 16 },
  muted: { color: colors.muted, fontSize: 13, fontWeight: '400' },
  error: { color: colors.danger },
  ingredient: {
    backgroundColor: colors.card,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing(3),
    gap: spacing(2),
  },
  ingredientHead: { flexDirection: 'row', alignItems: 'center', gap: spacing(3) },
  ingredientName: { flex: 1, color: colors.text, fontWeight: '600' },
  amountRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing(2) },
  amount: { flex: 1 },
  unit: {
    paddingVertical: spacing(3),
    paddingHorizontal: spacing(3.5),
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
  },
  unitSelected: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  unitText: { color: colors.muted, fontSize: 16 },
  unitTextSelected: { color: colors.primary, fontSize: 16, fontWeight: '600' },
}));
