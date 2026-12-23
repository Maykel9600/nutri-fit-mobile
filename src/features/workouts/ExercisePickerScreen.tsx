import Ionicons from "@expo/vector-icons/Ionicons";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import {
  FlatList,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";

import {
  MUSCLE_GROUPS,
  normalizeExerciseName,
  validateExerciseName,
  type Exercise,
  type MuscleGroup,
} from "@/domain/workouts/workouts";
import { foldText as fold } from "@/domain/foods/customFood";
import { useI18n } from '@/i18n/useI18n';
import { StateView } from "@/ui/components/StateView";
import { createStyles, radius, spacing, useTheme } from "@/ui/theme";

import { useRoutineDraft } from "./useRoutineDraft";
import { usePendingExercises, useWorkoutDraft } from "./useWorkoutDraft";
import {
  useCreateExercise,
  useExercises,
  useWorkoutSession,
} from "./workoutQueries";

export function ExercisePickerScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { t, m, exerciseName } = useI18n();
  const { sessionId = '', target } = useLocalSearchParams<{ sessionId?: string; target?: 'routine' }>();
  const forRoutine = target === 'routine';
  const catalog = useExercises();
  // Nombres del catálogo en el idioma actual: se busca, ordena y comparan duplicados sobre lo que se ve.
  const exercises = useMemo(
    () =>
      (catalog.data ?? [])
        .map((e) => ({ ...e, name: exerciseName(e.id, e.name) }))
        .sort((a, b) => fold(a.name).localeCompare(fold(b.name))),
    [catalog.data, exerciseName],
  );
  const session = useWorkoutSession(sessionId || undefined);
  const pending = usePendingExercises(sessionId);
  const addPending = useWorkoutDraft((s) => s.add);
  const routineExercises = useRoutineDraft((s) => s.exercises);
  const addToRoutine = useRoutineDraft((s) => s.add);
  const create = useCreateExercise();

  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<MuscleGroup | "all">("all");
  const [newGroup, setNewGroup] = useState<MuscleGroup>();
  const [createError, setCreateError] = useState<string>();

  const inSession = useMemo(
    () =>
      new Set(
        forRoutine
          ? routineExercises.map((e) => e.exerciseId)
          : [...(session.data?.sets.map((s) => s.exerciseId) ?? []), ...pending],
      ),
    [forRoutine, routineExercises, session.data, pending],
  );

  const filtered = useMemo(() => {
    const q = fold(query.trim());
    return exercises.filter(
      (e) =>
        (group === "all" || e.muscleGroup === group) &&
        (!q || fold(e.name).includes(q)),
    );
  }, [exercises, query, group]);

  const pick = (exercise: Exercise) => {
    if (forRoutine) addToRoutine(exercise.id, exercise.muscleGroup);
    else addPending(sessionId, exercise.id);
    router.back();
  };

  const trimmed = normalizeExerciseName(query);
  const exactMatch = exercises.some(
    (e) => fold(e.name) === fold(trimmed),
  );
  const canOfferCreate = trimmed.length >= 3 && !exactMatch;

  const onCreate = () => {
    const error = validateExerciseName(query, [...exercises, ...(catalog.data ?? [])]);
    if (error) return setCreateError(m(error));
    const muscleGroup = newGroup ?? (group === "all" ? undefined : group);
    if (!muscleGroup) return setCreateError(t('workout.error.group'));
    setCreateError(undefined);
    create.mutate(
      { name: trimmed, muscleGroup },
      {
        onSuccess: pick,
        onError: () => setCreateError(t('workout.error.create')),
      },
    );
  };

  if (catalog.isPending) return <StateView kind="loading" />;
  if (catalog.isError) {
    return (
      <StateView
        kind="error"
        message={t('workout.error.catalog')}
        onRetry={catalog.refetch}
      />
    );
  }

  const createBox = canOfferCreate ? (
    <View style={styles.createCard}>
      <Text style={styles.createTitle}>{t('workout.createName', { name: trimmed })}</Text>
      <Text style={styles.muted}>{t('workout.muscleGroup')}</Text>
      <View style={styles.chipsWrap}>
        {MUSCLE_GROUPS.map((g) => {
          const selected =
            (newGroup ?? (group === "all" ? undefined : group)) === g;
          return (
            <Chip
              key={g}
              label={t(`muscle.${g}`)}
              selected={selected}
              onPress={() => {
                setNewGroup(g);
                setCreateError(undefined);
              }}
            />
          );
        })}
      </View>
      {createError ? (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {createError}
        </Text>
      ) : null}
      <Pressable
        onPress={onCreate}
        disabled={create.isPending}
        style={({ pressed }) => [
          styles.createButton,
          (pressed || create.isPending) && styles.pressed,
        ]}
        accessibilityRole="button"
      >
        <Text style={styles.createButtonText}>{t('workout.createAdd')}</Text>
      </Pressable>
    </View>
  ) : undefined;

  return (
    <View style={styles.screen}>
      <View style={styles.top}>
        <View style={styles.search}>
          <Ionicons name="search" size={18} color={colors.muted} />
          <TextInput
            value={query}
            onChangeText={(text) => {
              setQuery(text);
              setCreateError(undefined);
            }}
            placeholder={t('workout.searchPlaceholder')}
            placeholderTextColor={colors.muted}
            style={styles.searchInput}
            autoFocus
            autoCorrect={false}
            accessibilityLabel={t('workout.search')}
          />
          {query ? (
            <Pressable
              onPress={() => setQuery("")}
              hitSlop={10}
              accessibilityLabel={t('search.clear')}
            >
              <Ionicons name="close-circle" size={18} color={colors.muted} />
            </Pressable>
          ) : null}
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}
          keyboardShouldPersistTaps="handled"
        >
          <Chip
            label={t('common.all')}
            selected={group === "all"}
            onPress={() => setGroup("all")}
          />
          {MUSCLE_GROUPS.map((g) => (
            <Chip
              key={g}
              label={t(`muscle.${g}`)}
              selected={group === g}
              onPress={() => setGroup(g)}
            />
          ))}
        </ScrollView>
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(e) => e.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.list}
        ListFooterComponent={createBox}
        ListEmptyComponent={
          canOfferCreate ? undefined : (
            <StateView
              kind="empty"
              compact
              message={t('workout.noMatch')}
            />
          )
        }
        renderItem={({ item }) => {
          const added = inSession.has(item.id);
          return (
            <Pressable
              onPress={() => (added ? router.back() : pick(item))}
              style={({ pressed }) => [styles.row, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityState={{ selected: added }}
              accessibilityHint={
                t(added ? 'workout.alreadyIn' : 'workout.addToWorkout')
              }
            >
              <View style={styles.flex}>
                <Text style={styles.rowTitle}>{item.name}</Text>
                <Text style={styles.muted}>
                  {t(`muscle.${item.muscleGroup}`)}
                  {item.isCustom ? ` · ${t('workout.custom')}` : ""}
                </Text>
              </View>
              <Ionicons
                name={added ? "checkmark-circle" : "add-circle-outline"}
                size={24}
                color={added ? colors.primary : colors.muted}
              />
            </Pressable>
          );
        }}
      />
    </View>
  );
}

function Chip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      style={[styles.chip, selected && styles.chipSelected]}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
    >
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
        {label}
      </Text>
    </Pressable>
  );
}

const useStyles = createStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.bg },
  top: { padding: spacing(4), paddingBottom: spacing(2), gap: spacing(3) },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(2),
    backgroundColor: colors.card,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing(3),
  },
  searchInput: {
    flex: 1,
    color: colors.text,
    fontSize: 16,
    paddingVertical: spacing(3),
  },
  chips: { gap: spacing(2) },
  chipsWrap: { flexDirection: "row", flexWrap: "wrap", gap: spacing(2) },
  chip: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    borderRadius: 999,
    paddingHorizontal: spacing(3.5),
    paddingVertical: spacing(2),
  },
  chipSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  chipText: { color: colors.muted, fontWeight: "600" },
  chipTextSelected: { color: colors.text },
  list: {
    padding: spacing(4),
    paddingTop: spacing(2),
    gap: spacing(2),
    paddingBottom: spacing(12),
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    backgroundColor: colors.card,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing(3.5),
  },
  flex: { flex: 1 },
  rowTitle: { color: colors.text, fontSize: 16, fontWeight: "600" },
  muted: { color: colors.muted, fontSize: 13 },
  pressed: { opacity: 0.7 },
  createCard: {
    backgroundColor: colors.card,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.primary,
    padding: spacing(4),
    gap: spacing(2.5),
    marginTop: spacing(2),
  },
  createTitle: { color: colors.text, fontSize: 16, fontWeight: "600" },
  createButton: {
    backgroundColor: colors.primary,
    borderRadius: radius,
    paddingVertical: spacing(3),
    alignItems: "center",
  },
  createButtonText: { color: colors.onPrimary, fontWeight: "700" },
  error: { color: colors.danger, fontSize: 12 },
}));
