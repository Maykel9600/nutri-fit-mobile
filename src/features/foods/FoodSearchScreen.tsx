import Ionicons from '@expo/vector-icons/Ionicons';
import { useNetInfo } from '@react-native-community/netinfo';
import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { foodRepository } from '@/data/repositories/foodRepository';
import { formatDayLabel, toDateKey } from '@/domain/diary/dates';
import { mealLabel } from '@/domain/diary/types';
import { MIN_QUERY_LENGTH, normalizeQuery } from '@/domain/foods/query';
import type { StoredFood } from '@/domain/foods/types';
import { useRecentFoods } from '@/features/diary/diaryQueries';
import { useDiaryTarget } from '@/features/diary/diaryParams';
import { StateView } from '@/ui/components/StateView';
import { colors, radius, spacing } from '@/ui/theme';

import { foodErrorMessage } from './errorMessage';
import { FoodRow } from './FoodRow';
import { useFavoriteFoods, useFoodSearch, useRecentQueries, useToggleFavorite } from './foodQueries';

const SOURCE_NAME = foodRepository.source === 'off' ? 'Open Food Facts' : 'USDA FoodData Central';

type Search = ReturnType<typeof useFoodSearch>;

interface RowHandlers {
  onSelect: (f: StoredFood) => void;
  onToggleFavorite: (f: StoredFood) => void;
}

export function FoodSearchScreen() {
  const [text, setText] = useState('');
  const search = useFoodSearch(text);
  const { mutate: toggleFavorite } = useToggleFavorite();
  const netInfo = useNetInfo();

  const target = useDiaryTarget();

  const onToggleFavorite = useCallback(
    (food: StoredFood) => toggleFavorite({ id: food.id, favorite: !food.isFavorite }),
    [toggleFavorite],
  );
  const onSelect = useCallback(
    (food: StoredFood) => router.push({ pathname: '/add-food', params: { foodId: food.id, ...target } }),
    [target],
  );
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
        Añadiendo a <Text style={styles.targetStrong}>{mealLabel(target.meal).toLowerCase()}</Text> ·{' '}
        {formatDayLabel(target.date, toDateKey(new Date())).toLowerCase()}
      </Text>

      {showOfflineBanner ? (
        <View style={styles.banner} accessibilityLiveRegion="polite">
          <Ionicons name="cloud-offline-outline" size={18} color={colors.warning} />
          <Text style={styles.bannerText}>Sin conexión: buscamos en los alimentos guardados en el dispositivo.</Text>
        </View>
      ) : null}

      {search.enabled ? (
        <Results search={search} onSelect={onSelect} onToggleFavorite={onToggleFavorite} />
      ) : (
        <IdleView text={text} onPickQuery={setText} onSelect={onSelect} onToggleFavorite={onToggleFavorite} />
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
  return (
    <View style={styles.searchBar}>
      <Ionicons name="search" size={20} color={colors.muted} />
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder="Alimento, marca o código de barras"
        placeholderTextColor={colors.muted}
        style={styles.searchInput}
        autoFocus
        autoCorrect={false}
        returnKeyType="search"
        accessibilityLabel="Buscar alimento"
      />
      {busy ? <ActivityIndicator size="small" color={colors.primary} /> : null}
      {value ? (
        <Pressable onPress={() => onChange('')} hitSlop={12} accessibilityRole="button" accessibilityLabel="Borrar búsqueda">
          <Ionicons name="close-circle" size={20} color={colors.muted} />
        </Pressable>
      ) : null}
      <View style={styles.divider} />
      <Pressable onPress={onScan} hitSlop={12} accessibilityRole="button" accessibilityLabel="Escanear código de barras">
        <Ionicons name="barcode-outline" size={24} color={colors.primary} />
      </Pressable>
    </View>
  );
}

function Results({ search, onSelect, onToggleFavorite }: { search: Search } & RowHandlers) {
  if (search.isPending) return <StateView kind="loading" align="top" message={`Buscando en ${SOURCE_NAME}…`} />;

  if (search.isError && !search.isFetchNextPageError) {
    return <StateView kind="error" align="top" message={foodErrorMessage(search.error)} onRetry={() => void search.refetch()} />;
  }

  if (search.items.length === 0) {
    const message = search.isBarcode
      ? `No hay ningún producto con el código ${search.query}.`
      : `Sin resultados para «${search.query}».`;
    const hint =
      search.origin === 'offline' ? ' Sin conexión solo buscamos en alimentos que ya hayas visto.' : ' Prueba con otro nombre.';
    return <StateView kind="empty" align="top" message={message + hint} />;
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
        <Text style={styles.listHeader}>
          {search.origin === 'cache' ? 'Resultados guardados' : search.origin === 'offline' ? 'Sin conexión' : SOURCE_NAME}
          {' · valores por 100 g · toca para añadir'}
        </Text>
      }
      ListFooterComponent={<ListFooter search={search} />}
    />
  );
}

function ListFooter({ search }: { search: Search }) {
  if (search.isFetchingNextPage) return <ActivityIndicator style={styles.footer} color={colors.primary} />;
  if (search.isFetchNextPageError) {
    return (
      <Pressable onPress={() => void search.fetchNextPage()} style={styles.footer} accessibilityRole="button">
        <Text style={styles.footerError}>{foodErrorMessage(search.error)} Toca para reintentar.</Text>
      </Pressable>
    );
  }
  if (!search.hasNextPage) return <Text style={[styles.footer, styles.footerText]}>No hay más resultados.</Text>;
  return null;
}

function IdleView({
  text,
  onPickQuery,
  onSelect,
  onToggleFavorite,
}: { text: string; onPickQuery: (q: string) => void } & RowHandlers) {
  const favorites = useFavoriteFoods();
  const recent = useRecentQueries();
  const recentFoods = useRecentFoods();
  const typed = normalizeQuery(text).length;

  const header = (
    <View style={styles.idleHeader}>
      <Text style={styles.hint}>
        {typed > 0
          ? `Escribe al menos ${MIN_QUERY_LENGTH} letras para buscar.`
          : `Busca en ${SOURCE_NAME} por nombre o marca, o escanea el código de barras con el botón de la derecha.`}
      </Text>

      {recent.data && recent.data.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Búsquedas recientes</Text>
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
          <Text style={styles.sectionTitle}>Usados recientemente</Text>
          {recentFoods.data.map((f) => (
            <FoodRow key={f.id} food={f} onPress={onSelect} onToggleFavorite={onToggleFavorite} />
          ))}
        </View>
      ) : null}

      <Text style={styles.sectionTitle}>Favoritos</Text>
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
            Marca con ★ los alimentos que más uses: aparecerán aquí, también sin conexión.
          </Text>
        )
      }
    />
  );
}

function Separator() {
  return <View style={styles.separator} />;
}

const styles = StyleSheet.create({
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
  targetStrong: { color: colors.text, fontWeight: '600' },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing(2),
    marginHorizontal: spacing(4),
    marginBottom: spacing(2),
    padding: spacing(3),
    borderRadius: radius,
    backgroundColor: '#2A2414',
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
});
