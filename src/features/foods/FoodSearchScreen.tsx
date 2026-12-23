import Ionicons from '@expo/vector-icons/Ionicons';
import { useNetInfo } from '@react-native-community/netinfo';
import { router } from 'expo-router';
import { type ReactElement, useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { foodRepository } from '@/data/repositories/foodRepository';
import { toDateKey } from '@/domain/diary/dates';
import { foldText } from '@/domain/foods/customFood';
import { MIN_QUERY_LENGTH, normalizeQuery } from '@/domain/foods/query';
import type { StoredFood } from '@/domain/foods/types';
import { buildRecipeEntry, buildSnapshot, type Recipe } from '@/domain/recipes/recipes';
import { backToDiary } from '@/features/diary/backToDiary';
import { useDiaryTarget } from '@/features/diary/diaryParams';
import { useRecentFoods, useSaveMealEntry } from '@/features/diary/diaryQueries';
import { RecipeRow } from '@/features/recipes/RecipeRow';
import { useRecipes } from '@/features/recipes/recipeQueries';
import { useRecipeDraft } from '@/features/recipes/useRecipeDraft';
import { useI18n } from '@/i18n/useI18n';
import { createId } from '@/lib/id';
import { Button } from '@/ui/components/Button';
import { StateView } from '@/ui/components/StateView';
import { createStyles, radius, spacing, useTheme } from '@/ui/theme';

import { foodErrorMessage } from './errorMessage';
import { FoodRow } from './FoodRow';
import { FoodRowsSkeleton } from './FoodRowSkeleton';
import { useCustomFoods, useFavoriteFoods, useFoodSearch, useRecentQueries, useToggleFavorite } from './foodQueries';

const SOURCE_NAME = foodRepository.source === 'off' ? 'Open Food Facts' : 'USDA FoodData Central';

type Search = ReturnType<typeof useFoodSearch>;

interface RowHandlers {
  onSelect: (f: StoredFood) => void;
  onToggleFavorite: (f: StoredFood) => void;
  /** Recetas que se pueden añadir; vacío al elegir un ingrediente (una receta no contiene recetas). */
  recipes: readonly Recipe[];
  renderRecipe: (r: Recipe) => ReactElement;
  onNewFood: () => void;
}

export function FoodSearchScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const [text, setText] = useState('');
  const search = useFoodSearch(text);
  const { mutate: toggleFavorite } = useToggleFavorite();
  const netInfo = useNetInfo();
  const { t, dayInline } = useI18n();

  const target = useDiaryTarget();

  const onToggleFavorite = useCallback(
    (food: StoredFood) => toggleFavorite({ id: food.id, favorite: !food.isFavorite }),
    [toggleFavorite],
  );
  const onSelect = useCallback(
    (food: StoredFood) => router.push({ pathname: '/add-food', params: { foodId: food.id, ...target } }),
    [target],
  );

  const forRecipe = target.pick === 'recipe';
  const allRecipes = useRecipes(!forRecipe).data;
  const saveEntry = useSaveMealEntry();
  const quickAdd = (recipe: Recipe) =>
    saveEntry.mutate(
      buildRecipeEntry({
        id: createId('m_'),
        recipeId: recipe.id,
        snapshot: buildSnapshot(recipe, 1),
        meal: target.meal,
        date: target.date,
        createdAt: new Date().toISOString(),
      }),
      { onSuccess: backToDiary },
    );
  const renderRecipe = (recipe: Recipe) => (
    <RecipeRow
      key={recipe.id}
      recipe={recipe}
      busy={saveEntry.isPending}
      onQuickAdd={quickAdd}
      onPress={(r) =>
        router.push({ pathname: '/log-recipe', params: { recipeId: r.id, meal: target.meal, date: target.date } })
      }
    />
  );
  const words = foldText(text).split(/\s+/).filter(Boolean);
  const recipes = (forRecipe ? [] : (allRecipes ?? [])).filter((r) => {
    const name = foldText(r.name);
    return words.every((w) => name.includes(w));
  });
  const onNewFood = () =>
    router.push({ pathname: '/custom-food', params: { ...target, name: search.isBarcode ? '' : text.trim() } });
  const handlers: RowHandlers = { onSelect, onToggleFavorite, recipes, renderRecipe, onNewFood };

  const onScan = () => router.push({ pathname: '/scan', params: { ...target } });

  const deviceOffline = netInfo.isConnected === false;
  const showOfflineBanner = deviceOffline || (search.enabled && search.origin === 'offline');

  return (
    <View style={styles.container}>
      <SearchBar
        value={text}
        onChange={setText}
        onScan={onScan}
        busy={search.isFetching && !search.isFetchingNextPage}
      />
      <Text style={styles.target}>
        {forRecipe
          ? t('search.addingToRecipe')
          : t('search.addingTo', {
              meal: t(`meal.${target.meal}`).toLowerCase(),
              day: dayInline(target.date, toDateKey(new Date())),
            })}
      </Text>

      {showOfflineBanner ? (
        <View style={styles.banner} accessibilityLiveRegion="polite">
          <Ionicons name="cloud-offline-outline" size={18} color={colors.warning} />
          <Text style={styles.bannerText}>{t('search.offline')}</Text>
        </View>
      ) : null}

      {saveEntry.isError ? <Text style={styles.saveError}>{t('diary.saveError')}</Text> : null}

      {search.enabled ? (
        <Results search={search} {...handlers} />
      ) : (
        <IdleView text={text} onPickQuery={setText} canAddRecipe={!forRecipe} {...handlers} />
      )}
    </View>
  );
}

interface SearchBarProps {
  value: string;
  onChange: (v: string) => void;
  onScan: () => void;
  busy: boolean;
}

function SearchBar({ value, onChange, onScan, busy }: SearchBarProps) {
  const { t } = useI18n();
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={styles.searchBar}>
      <Ionicons name="search" size={20} color={colors.muted} />
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={t('search.placeholder')}
        placeholderTextColor={colors.muted}
        style={styles.searchInput}
        autoFocus
        autoCorrect={false}
        returnKeyType="search"
        accessibilityLabel={t('search.label')}
      />
      {busy ? <ActivityIndicator size="small" color={colors.primary} /> : null}
      {value ? (
        <Pressable onPress={() => onChange('')} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('search.clear')}>
          <Ionicons name="close-circle" size={20} color={colors.muted} />
        </Pressable>
      ) : null}
      <View style={styles.divider} />
      <Pressable onPress={onScan} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('search.scan')}>
        <Ionicons name="barcode-outline" size={24} color={colors.primary} />
      </Pressable>
    </View>
  );
}

function Results({
  search,
  onSelect,
  onToggleFavorite,
  recipes,
  renderRecipe,
  onNewFood,
}: { search: Search } & RowHandlers) {
  const { t } = useI18n();
  const styles = useStyles();
  const recipeRows = recipes.length > 0 ? <View style={styles.matches}>{recipes.slice(0, 5).map(renderRecipe)}</View> : null;

  if (search.isPending) {
    return (
      <>
        {recipeRows}
        <FoodRowsSkeleton label={t('search.searching', { source: SOURCE_NAME })} />
      </>
    );
  }

  if (search.isError && !search.isFetchNextPageError) {
    return (
      <>
        {recipeRows}
        <StateView
          kind="error"
          align="top"
          message={foodErrorMessage(search.error, t)}
          onRetry={() => void search.refetch()}
        />
      </>
    );
  }

  if (search.items.length === 0) {
    const message = search.isBarcode
      ? t('search.noBarcode', { code: search.query })
      : t('search.noResults', { query: search.query });
    const hint = t(search.origin === 'offline' ? 'search.offlineHint' : 'search.tryOther');
    return (
      <ScrollView keyboardShouldPersistTaps="handled">
        {recipeRows}
        <StateView kind="empty" compact message={`${message} ${hint}`} />
        <View style={styles.matches}>
          <Button variant="secondary" icon="add" label={t('search.newFood')} onPress={onNewFood} />
        </View>
      </ScrollView>
    );
  }

  return (
    <FlatList
      data={search.items}
      keyExtractor={(f) => f.id}
      renderItem={({ item }) => <FoodRow food={item} onPress={onSelect} onToggleFavorite={onToggleFavorite} />}
      ItemSeparatorComponent={Separator}
      contentContainerStyle={styles.list}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      onEndReachedThreshold={0.5}
      onEndReached={() => {
        if (search.hasNextPage && !search.isFetchingNextPage && !search.isFetchNextPageError) {
          void search.fetchNextPage();
        }
      }}
      ListHeaderComponent={
        <>
          {recipes.length > 0 ? <View style={styles.recipeList}>{recipes.slice(0, 5).map(renderRecipe)}</View> : null}
          <Text style={styles.listHeader}>
            {t('search.header', {
              source:
                search.origin === 'cache'
                  ? t('search.cached')
                  : search.origin === 'offline'
                    ? t('search.offlineShort')
                    : SOURCE_NAME,
            })}
          </Text>
        </>
      }
      ListFooterComponent={<ListFooter search={search} onNewFood={onNewFood} />}
    />
  );
}

function ListFooter({ search, onNewFood }: { search: Search; onNewFood: () => void }) {
  const { t } = useI18n();
  const styles = useStyles();
  const { colors } = useTheme();
  if (search.isFetchingNextPage) return <ActivityIndicator style={styles.footer} color={colors.primary} />;
  if (search.isFetchNextPageError) {
    return (
      <Pressable onPress={() => void search.fetchNextPage()} style={styles.footer} accessibilityRole="button">
        <Text style={styles.footerError}>
          {foodErrorMessage(search.error, t)} {t('search.tapRetry')}
        </Text>
      </Pressable>
    );
  }
  if (!search.hasNextPage) {
    return (
      <View style={styles.end}>
        <Text style={styles.footerText}>{t('search.noMore')}</Text>
        <Button variant="secondary" icon="add" label={t('search.newFood')} onPress={onNewFood} />
      </View>
    );
  }
  return null;
}

function IdleView({
  text,
  onPickQuery,
  canAddRecipe,
  onSelect,
  onToggleFavorite,
  recipes,
  renderRecipe,
  onNewFood,
}: { text: string; onPickQuery: (q: string) => void; canAddRecipe: boolean } & RowHandlers) {
  const { t } = useI18n();
  const target = useDiaryTarget();
  const startRecipe = useRecipeDraft((s) => s.startNew);
  const custom = useCustomFoods();
  const styles = useStyles();
  const { colors } = useTheme();
  const favorites = useFavoriteFoods();
  const recent = useRecentQueries();
  const recentFoods = useRecentFoods();
  const typed = normalizeQuery(text).length;

  const header = (
    <View style={styles.idleHeader}>
      <Text style={styles.hint}>
        {typed > 0
          ? t('search.minChars', { min: MIN_QUERY_LENGTH })
          : t('search.hint', { source: SOURCE_NAME })}
      </Text>

      <View style={styles.actions}>
        <View style={styles.action}>
          <Button variant="secondary" icon="add" label={t('search.newFood')} onPress={onNewFood} />
        </View>
        {canAddRecipe ? (
          <View style={styles.action}>
            <Button
              variant="secondary"
              icon="restaurant-outline"
              label={t('search.newRecipe')}
              onPress={() => {
                startRecipe();
                router.push('/recipe');
              }}
            />
          </View>
        ) : null}
      </View>

      {canAddRecipe ? (
        <Button
          variant="secondary"
          icon="flash-outline"
          label={t('quick.open')}
          onPress={() => router.push({ pathname: '/quick-add', params: { meal: target.meal, date: target.date } })}
        />
      ) : null}

      {recipes.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t('search.recipes')}</Text>
          {recipes.map(renderRecipe)}
        </View>
      ) : null}

      {recent.data && recent.data.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t('search.recentQueries')}</Text>
          <View style={styles.chips}>
            {recent.data.map((q) => (
              <Pressable key={q} onPress={() => onPickQuery(q)} style={styles.chip} accessibilityRole="button">
                <Ionicons name="time-outline" size={14} color={colors.muted} />
                <Text style={styles.chipText}>{q}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}

      {recentFoods.data && recentFoods.data.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t('search.recentFoods')}</Text>
          {recentFoods.data.map((f) => (
            <FoodRow key={f.id} food={f} onPress={onSelect} onToggleFavorite={onToggleFavorite} />
          ))}
        </View>
      ) : null}

      {custom.data && custom.data.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t('search.ownFoods')}</Text>
          {custom.data.map((f) => (
            <FoodRow key={f.id} food={f} onPress={onSelect} onToggleFavorite={onToggleFavorite} />
          ))}
        </View>
      ) : null}

      <Text style={styles.sectionTitle}>{t('search.favorites')}</Text>
    </View>
  );

  return (
    <FlatList
      data={favorites.data ?? []}
      keyExtractor={(f) => f.id}
      renderItem={({ item }) => <FoodRow food={item} onPress={onSelect} onToggleFavorite={onToggleFavorite} />}
      ItemSeparatorComponent={Separator}
      contentContainerStyle={styles.list}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      ListHeaderComponent={header}
      ListEmptyComponent={
        favorites.isPending ? (
          <ActivityIndicator color={colors.primary} />
        ) : (
          <Text style={styles.emptyText}>
            {t('search.noFavorites')}
          </Text>
        )
      }
    />
  );
}

function Separator() {
  const styles = useStyles();
  return <View style={styles.separator} />;
}

const useStyles = createStyles((colors) => ({
  container: { flex: 1, backgroundColor: colors.bg },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing(2),
    margin: spacing(4),
    marginBottom: spacing(2),
    paddingHorizontal: spacing(3),
    backgroundColor: colors.card,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
  },
  searchInput: { flex: 1, color: colors.text, fontSize: 16, paddingVertical: spacing(3) },
  divider: { width: 1, alignSelf: 'stretch', marginVertical: spacing(2), backgroundColor: colors.border },
  target: { color: colors.muted, fontSize: 13, marginHorizontal: spacing(4), marginBottom: spacing(2) },
  saveError: { color: colors.danger, marginHorizontal: spacing(4), marginBottom: spacing(2) },
  matches: { paddingHorizontal: spacing(4), paddingTop: spacing(2), gap: spacing(2) },
  recipeList: { gap: spacing(2), marginBottom: spacing(4) },
  end: { gap: spacing(4), paddingVertical: spacing(5) },
  actions: { flexDirection: 'row', gap: spacing(2) },
  action: { flex: 1 },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing(2),
    marginHorizontal: spacing(4),
    marginBottom: spacing(2),
    padding: spacing(3),
    borderRadius: radius,
    backgroundColor: colors.warningSoft,
  },
  bannerText: { color: colors.warning, flex: 1, fontSize: 13 },
  list: { padding: spacing(4), paddingTop: spacing(2), paddingBottom: spacing(12) },
  listHeader: { color: colors.muted, fontSize: 12, marginBottom: spacing(3) },
  separator: { height: spacing(2) },
  footer: { paddingVertical: spacing(5), alignItems: 'center' },
  footerText: { color: colors.muted, textAlign: 'center', fontSize: 13 },
  footerError: { color: colors.danger, textAlign: 'center', fontSize: 13 },
  idleHeader: { gap: spacing(4), marginBottom: spacing(3) },
  hint: { color: colors.muted },
  section: { gap: spacing(2) },
  sectionTitle: { color: colors.text, fontWeight: '600', fontSize: 16 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing(2) },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing(1),
    paddingVertical: spacing(1.5),
    paddingHorizontal: spacing(3),
    borderRadius: 999,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipText: { color: colors.text, fontSize: 13 },
  emptyText: { color: colors.muted, textAlign: 'center', paddingVertical: spacing(6) },
}));
