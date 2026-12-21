import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { formatDayLabel } from '@/domain/diary/dates';
import {
  formatSet,
  formatSetsCompact,
  muscleLabel,
  parseReps,
  parseWeight,
  suggestNextSet,
  type MuscleGroup,
  type WorkoutSet,
} from '@/domain/workouts/workouts';
import { colors, radius, spacing } from '@/ui/theme';

interface Props {
  name: string;
  muscleGroup: MuscleGroup;
  sets: readonly WorkoutSet[];
  lastTime?: { date: string; sets: readonly WorkoutSet[] };
  /** false mientras se carga el historial: el formulario espera para precargar valores. */
  previousReady: boolean;
  prSetIds: ReadonlySet<string>;
  today: string;
  onAddSet: (reps: number, weightKg: number) => Promise<unknown>;
  onDeleteSet: (id: string) => void;
  /** Solo para ejercicios añadidos sin series todavía. */
  onRemove?: () => void;
}

export function ExerciseCard(props: Props) {
  const { name, muscleGroup, sets, lastTime, prSetIds, onDeleteSet, onRemove } = props;
  const isCardio = muscleGroup === 'cardio';
  const show = (s: WorkoutSet) => (isCardio ? `${s.reps} min` : formatSet(s));

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <View style={styles.flex}>
          <Text style={styles.name}>{name}</Text>
          <Text style={styles.muted}>
            {muscleLabel(muscleGroup)}
            {lastTime && lastTime.sets.length > 0
              ? ` · ${formatDayLabel(lastTime.date, props.today).toLowerCase()}: ${
                  isCardio ? lastTime.sets.map((s) => `${s.reps} min`).join(', ') : formatSetsCompact(lastTime.sets)
                }`
              : ' · primera vez'}
          </Text>
        </View>
        {onRemove ? (
          <Pressable onPress={onRemove} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Quitar ${name}`}>
            <Ionicons name="close" size={22} color={colors.muted} />
          </Pressable>
        ) : null}
      </View>

      {sets.map((s, i) => {
        const pr = prSetIds.has(s.id);
        return (
          <View key={s.id} style={styles.setRow}>
            <Text style={styles.setIndex}>{i + 1}</Text>
            <Text style={styles.setText}>{show(s)}</Text>
            {pr ? (
              <View style={styles.prBadge} accessibilityLabel="Récord personal">
                <Ionicons name="trophy" size={12} color={colors.warning} />
                <Text style={styles.prText}>Récord</Text>
              </View>
            ) : null}
            <View style={styles.flex} />
            <Pressable
              onPress={() => onDeleteSet(s.id)}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={`Borrar serie ${i + 1}: ${show(s)}`}
            >
              <Ionicons name="trash-outline" size={18} color={colors.muted} />
            </Pressable>
          </View>
        );
      })}

      {props.previousReady ? (
        <AddSetForm
          isCardio={isCardio}
          exerciseName={name}
          initial={suggestNextSet(sets, lastTime?.sets ?? [])}
          onAdd={props.onAddSet}
        />
      ) : null}
    </View>
  );
}

const toInput = (n: number | undefined) => (n === undefined || n === 0 ? '' : String(n).replace('.', ','));

function AddSetForm({
  isCardio,
  exerciseName,
  initial,
  onAdd,
}: {
  isCardio: boolean;
  exerciseName: string;
  initial?: { reps: number; weightKg: number };
  onAdd: Props['onAddSet'];
}) {
  // Estado inicial perezoso: tras añadir una serie se conservan los valores (la siguiente suele ser igual).
  const [weight, setWeight] = useState(() => toInput(initial?.weightKg));
  const [reps, setReps] = useState(() => toInput(initial?.reps));
  const [error, setError] = useState<{ field: 'weight' | 'reps'; message: string }>();
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    const r = parseReps(reps);
    const w = isCardio ? ({ ok: true, value: 0 } as const) : parseWeight(weight);
    if (!w.ok) return setError({ field: 'weight', message: w.error });
    if (!r.ok) return setError({ field: 'reps', message: isCardio ? 'Indica los minutos (1–100)' : r.error });
    setError(undefined);
    setSaving(true);
    try {
      await onAdd(r.value, w.value);
    } catch {
      setError({ field: 'reps', message: 'No se pudo guardar la serie' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.form}>
      <View style={styles.formRow}>
        {!isCardio ? (
          <View style={[styles.inputBox, error?.field === 'weight' && styles.inputError]}>
            <TextInput
              value={weight}
              onChangeText={setWeight}
              keyboardType="decimal-pad"
              placeholder="0"
              placeholderTextColor={colors.muted}
              style={styles.input}
              accessibilityLabel={`Peso para ${exerciseName}, en kilos`}
              returnKeyType="next"
            />
            <Text style={styles.unit}>kg</Text>
          </View>
        ) : null}
        <View style={[styles.inputBox, error?.field === 'reps' && styles.inputError]}>
          <TextInput
            value={reps}
            onChangeText={setReps}
            keyboardType="number-pad"
            placeholder="0"
            placeholderTextColor={colors.muted}
            style={styles.input}
            accessibilityLabel={isCardio ? `Minutos de ${exerciseName}` : `Repeticiones de ${exerciseName}`}
            onSubmitEditing={submit}
            returnKeyType="done"
          />
          <Text style={styles.unit}>{isCardio ? 'min' : 'reps'}</Text>
        </View>
        <Pressable
          onPress={submit}
          disabled={saving}
          style={({ pressed }) => [styles.addButton, (pressed || saving) && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel={`Añadir serie de ${exerciseName}`}
        >
          <Ionicons name="add" size={22} color={colors.bg} />
          <Text style={styles.addText}>Serie</Text>
        </Pressable>
      </View>
      {error ? (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {error.message}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing(4),
    gap: spacing(2),
  },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing(3), marginBottom: spacing(1) },
  flex: { flex: 1 },
  name: { color: colors.text, fontSize: 16, fontWeight: '600' },
  muted: { color: colors.muted, fontSize: 13, marginTop: 2 },
  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing(3),
    paddingVertical: spacing(1.5),
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  setIndex: { color: colors.muted, width: 18, textAlign: 'center', fontWeight: '600' },
  setText: { color: colors.text, fontSize: 15, fontVariant: ['tabular-nums'] },
  prBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    borderRadius: 999,
    paddingHorizontal: spacing(2),
    paddingVertical: 2,
  },
  prText: { color: colors.warning, fontSize: 11, fontWeight: '700' },
  form: { gap: spacing(1.5), marginTop: spacing(1) },
  formRow: { flexDirection: 'row', gap: spacing(2) },
  inputBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.bg,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing(3),
  },
  inputError: { borderColor: colors.danger },
  input: { flex: 1, color: colors.text, fontSize: 16, paddingVertical: spacing(2.5), textAlign: 'right' },
  unit: { color: colors.muted, marginLeft: spacing(1.5) },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: colors.primary,
    borderRadius: radius,
    paddingHorizontal: spacing(3),
  },
  addText: { color: colors.bg, fontWeight: '700' },
  pressed: { opacity: 0.7 },
  error: { color: colors.danger, fontSize: 12 },
});
