import Ionicons from "@expo/vector-icons/Ionicons";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import {
  MUSCLE_GROUPS,
  muscleLabel,
  normalizeExerciseName,
  validateExerciseName,
  type Exercise,
  type MuscleGroup,
} from "@/domain/workouts/workouts";
import { StateView } from "@/ui/components/StateView";
import { colors, radius, spacing } from "@/ui/theme";

import { usePendingExercises, useWorkoutDraft } from "./useWorkoutDraft";
import {
  useCreateExercise,
  useExercises,
  useWorkoutSession,
} from "./workoutQueries";

/** Quita tildes para que "biceps" encuentre "Curl de bíceps". */
const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

export function ExercisePickerScreen() {
  const { sessionId } = useLocalSearchParams<{ sessionId: string }>();
  const exercises = useExercises();
  const session = useWorkoutSession(sessionId);
  const pending = usePendingExercises(sessionId);
  const addPending = useWorkoutDraft((s) => s.add);
  const create = useCreateExercise();

  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<MuscleGroup | "all">("all");
  const [newGroup, setNewGroup] = useState<MuscleGroup>();
  const [createError, setCreateError] = useState<string>();

  const inSession = useMemo(
    () =>
      new Set([
        ...(session.data?.sets.map((s) => s.exerciseId) ?? []),
        ...pending,
      ]),
    [session.data, pending],
  );

  const filtered = useMemo(() => {
    const q = fold(query.trim());
    return (exercises.data ?? []).filter(
      (e) =>
        (group === "all" || e.muscleGroup === group) &&
        (!q || fold(e.name).includes(q)),
    );
  }, [exercises.data, query, group]);

  const pick = (exercise: Exercise) => {
    addPending(sessionId, exercise.id);
    router.back();
  };

  const trimmed = normalizeExerciseName(query);
  const exactMatch = (exercises.data ?? []).some(
    (e) => fold(e.name) === fold(trimmed),
  );
  const canOfferCreate = trimmed.length >= 3 && !exactMatch;

  const onCreate = () => {
    const error = validateExerciseName(query, exercises.data ?? []);
    if (error) return setCreateError(error);
    const muscleGroup = newGroup ?? (group === "all" ? undefined : group);
    if (!muscleGroup) return setCreateError("Elige el grupo muscular");
    setCreateError(undefined);
    create.mutate(
      { name: trimmed, muscleGroup },
      {
        onSuccess: pick,
        onError: () => setCreateError("No se pudo crear el ejercicio"),
      },
    );
  };

  if (exercises.isPending) return <StateView kind="loading" />;
  if (exercises.isError) {
    return (
      <StateView
        kind="error"
        message="No se pudo cargar el catálogo."
        onRetry={exercises.refetch}
      />
    );
  }

  const createBox = canOfferCreate ? (
    <View style={styles.createCard}>
      <Text style={styles.createTitle}>Crear «{trimmed}»</Text>
      <Text style={styles.muted}>Grupo muscular</Text>
      <View style={styles.chipsWrap}>
        {MUSCLE_GROUPS.map((g) => {
          const selected =
            (newGroup ?? (group === "all" ? undefined : group)) === g.value;
          return (
            <Chip
              key={g.value}
              label={g.label}
              selected={selected}
              onPress={() => {
                setNewGroup(g.value);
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
        <Text style={styles.createButtonText}>Crear y añadir</Text>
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
            onChangeText={(t) => {
              setQuery(t);
              setCreateError(undefined);
            }}
            placeholder="Buscar o crear ejercicio"
            placeholderTextColor={colors.muted}
            style={styles.searchInput}
            autoFocus
            autoCorrect={false}
            accessibilityLabel="Buscar ejercicio"
          />
          {query ? (
            <Pressable
              onPress={() => setQuery("")}
              hitSlop={10}
              accessibilityLabel="Borrar búsqueda"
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
            label="Todos"
            selected={group === "all"}
            onPress={() => setGroup("all")}
          />
          {MUSCLE_GROUPS.map((g) => (
            <Chip
              key={g.value}
              label={g.label}
              selected={group === g.value}
              onPress={() => setGroup(g.value)}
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
              message="Ningún ejercicio coincide."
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
                added ? "Ya está en el entreno" : "Añadir al entreno"
              }
            >
              <View style={styles.flex}>
                <Text style={styles.rowTitle}>{item.name}</Text>
                <Text style={styles.muted}>
                  {muscleLabel(item.muscleGroup)}
                  {item.isCustom ? " · personalizado" : ""}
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

const styles = StyleSheet.create({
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
  createButtonText: { color: colors.bg, fontWeight: "700" },
  error: { color: colors.danger, fontSize: 12 },
});
