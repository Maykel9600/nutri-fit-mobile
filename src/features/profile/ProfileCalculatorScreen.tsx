import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { buildNutritionPlan } from '@/domain/nutrition/calculations';
import type { ActivityLevel, Goal, NutritionPlan, Sex } from '@/domain/nutrition/types';
import { getSupplementGuide } from '@/domain/supplements/supplements';
import { DemoDataCard } from '@/features/demo/DemoDataCard';
import { SupplementGuideCard } from '@/features/supplements/SupplementGuideCard';
import { NumberField } from '@/ui/components/NumberField';
import { Segmented, type SegmentedOption } from '@/ui/components/Segmented';
import { StateView } from '@/ui/components/StateView';
import { colors, radius, spacing } from '@/ui/theme';

import {
  EMPTY_FORM,
  type FormErrors,
  type ProfileFormValues,
  profileToFormValues,
  sameProfile,
  validateProfileForm,
} from './profileSchema';
import { useProfileStore } from './useProfileStore';

const VALIDATION_HINT = 'Revisa los campos marcados en rojo.';

const SEX_OPTIONS: SegmentedOption<Sex>[] = [
  { value: 'male', label: 'Hombre' },
  { value: 'female', label: 'Mujer' },
];

const ACTIVITY_OPTIONS: SegmentedOption<ActivityLevel>[] = [
  { value: 'sedentary', label: 'Sedentario', hint: 'Trabajo sentado, poco o ningún ejercicio' },
  { value: 'light', label: 'Ligero', hint: 'Ejercicio 1–3 días/semana' },
  { value: 'moderate', label: 'Moderado', hint: 'Ejercicio 3–5 días/semana' },
  { value: 'active', label: 'Activo', hint: 'Ejercicio 6–7 días/semana' },
  { value: 'very_active', label: 'Muy activo', hint: 'Entreno intenso diario o trabajo físico' },
];

const GOAL_OPTIONS: SegmentedOption<Goal>[] = [
  { value: 'cut', label: 'Definición' },
  { value: 'maintain', label: 'Mantener' },
  { value: 'bulk', label: 'Volumen' },
];

interface Props {
  /** Se llama tras guardar con éxito (p. ej. para salir del onboarding). */
  onSaved?: () => void;
}

/** Carga el perfil guardado y, cuando está listo, monta el formulario ya relleno. */
export function ProfileCalculatorScreen({ onSaved }: Props) {
  const status = useProfileStore((s) => s.status);
  const loadError = useProfileStore((s) => s.error);
  const load = useProfileStore((s) => s.load);

  useEffect(() => {
    if (status === 'idle') void load();
  }, [status, load]);

  if (status === 'idle' || status === 'loading') return <StateView kind="loading" />;
  if (status === 'error') return <StateView kind="error" message={loadError} onRetry={load} />;
  return <ProfileForm onSaved={onSaved} />;
}

function ProfileForm({ onSaved }: Props) {
  const profile = useProfileStore((s) => s.profile);
  const save = useProfileStore((s) => s.save);

  const [values, setValues] = useState<ProfileFormValues>(() =>
    profile ? profileToFormValues(profile) : EMPTY_FORM,
  );
  const [errors, setErrors] = useState<FormErrors>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Vista previa en vivo: si el formulario es válido, recalculamos mientras se escribe.
  const draft = useMemo(() => {
    const r = validateProfileForm(values);
    return r.ok ? r.data : null;
  }, [values]);
  const plan = useMemo(() => (draft ? buildNutritionPlan(draft) : null), [draft]);
  const guide = useMemo(() => (draft && plan ? getSupplementGuide(draft, plan) : null), [draft, plan]);
  const isDirty = !sameProfile(draft, profile);
  const isSavedAndClean = !!profile && !isDirty;
  const hasErrors = Object.values(errors).some(Boolean);

  const scrollRef = useRef<ScrollViewInstance>(null);
  const basicsY = useRef(0);

  function setField<K extends keyof ProfileFormValues>(key: K, value: ProfileFormValues[K]) {
    setValues((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: undefined }));
  }

  async function onSubmit() {
    const result = validateProfileForm(values);
    if (!result.ok) {
      setErrors(result.errors);
      // Los únicos campos que pueden fallar están en "Datos básicos": llevamos al usuario hasta ellos.
      scrollRef.current?.scrollTo({ y: Math.max(0, basicsY.current - spacing(4)), animated: true });
      AccessibilityInfo.announceForAccessibility(VALIDATION_HINT);
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      await save(result.data);
      onSaved?.();
    } catch {
      setSaveError('No se pudo guardar el perfil. Inténtalo de nuevo.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView ref={scrollRef} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.header}>
            <Text style={styles.title} accessibilityRole="header">
              {profile ? 'Tu perfil' : 'Empecemos'}
            </Text>
            <Text style={styles.subtitle}>
              Calculamos tu metabolismo basal (Mifflin-St Jeor), tu gasto diario y tu reparto de macros.
            </Text>
          </View>

          <Section title="Datos básicos" onLayoutY={(y) => (basicsY.current = y)}>
            <Segmented
              options={SEX_OPTIONS}
              value={values.sex}
              onChange={(v) => setField('sex', v)}
              accessibilityLabel="Sexo"
            />
            <View style={styles.row}>
              <View style={styles.flex}>
                <NumberField
                  label="Edad"
                  unit="años"
                  keyboardType="number-pad"
                  maxLength={3}
                  placeholder="30"
                  value={values.age}
                  onChangeText={(v) => setField('age', v)}
                  error={errors.age}
                />
              </View>
              <View style={styles.flex}>
                <NumberField
                  label="Altura"
                  unit="cm"
                  maxLength={5}
                  placeholder="175"
                  value={values.heightCm}
                  onChangeText={(v) => setField('heightCm', v)}
                  error={errors.heightCm}
                />
              </View>
            </View>
            <NumberField
              label="Peso"
              unit="kg"
              maxLength={5}
              placeholder="75,5"
              value={values.weightKg}
              onChangeText={(v) => setField('weightKg', v)}
              error={errors.weightKg}
            />
          </Section>

          <Section title="Nivel de actividad">
            <Segmented
              vertical
              options={ACTIVITY_OPTIONS}
              value={values.activityLevel}
              onChange={(v) => setField('activityLevel', v)}
              accessibilityLabel="Nivel de actividad"
            />
          </Section>

          <Section title="Objetivo">
            <Segmented
              options={GOAL_OPTIONS}
              value={values.goal}
              onChange={(v) => setField('goal', v)}
              accessibilityLabel="Objetivo"
            />
          </Section>

          {plan ? (
            <ResultsCard plan={plan} isPreview={!!profile && isDirty} />
          ) : (
            <StateView kind="empty" compact message="Completa tus datos para ver tu cálculo." />
          )}
          {guide ? <SupplementGuideCard guide={guide} /> : null}

          {hasErrors ? <Text style={styles.error}>{VALIDATION_HINT}</Text> : null}
          {saveError ? <Text style={styles.error}>{saveError}</Text> : null}
          <Pressable
            onPress={onSubmit}
            disabled={saving || isSavedAndClean}
            style={({ pressed }) => [styles.button, (pressed || saving || isSavedAndClean) && styles.buttonDim]}
            accessibilityRole="button"
            accessibilityState={{ disabled: saving || isSavedAndClean, busy: saving }}
          >
            {saving ? (
              <ActivityIndicator color={colors.bg} />
            ) : (
              <Text style={styles.buttonText}>
                {!profile ? 'Guardar y continuar' : isDirty ? 'Guardar cambios' : 'Perfil guardado ✓'}
              </Text>
            )}
          </Pressable>
          {profile ? <DemoDataCard /> : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Section({
  title,
  children,
  onLayoutY,
}: {
  title: string;
  children: ReactNode;
  /** Posición vertical de la sección dentro del ScrollView (para desplazarse hasta ella). */
  onLayoutY?: (y: number) => void;
}) {
  return (
    <View style={styles.section} onLayout={onLayoutY ? (e) => onLayoutY(e.nativeEvent.layout.y) : undefined}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

function ResultsCard({ plan, isPreview }: { plan: NutritionPlan; isPreview: boolean }) {
  const { targets, split } = plan;
  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <Text style={styles.cardTitle}>Tu objetivo diario</Text>
        {isPreview ? <Text style={styles.badge}>Vista previa sin guardar</Text> : null}
      </View>
      <Text style={styles.kcal}>
        {targets.kcal.toLocaleString('es-ES')} <Text style={styles.kcalUnit}>kcal</Text>
      </Text>

      <View style={styles.metaRow}>
        <Meta label="TMB" value={`${plan.bmr} kcal`} />
        <Meta label="TDEE" value={`${plan.tdee} kcal`} />
        <Meta label="IMC" value={plan.bmi.toFixed(1).replace('.', ',')} />
      </View>

      <View
        style={styles.splitBar}
        accessible
        accessibilityLabel={`Proteína ${split.proteinPct} %, carbohidratos ${split.carbsPct} %, grasas ${split.fatPct} %`}
      >
        <View style={{ flex: split.proteinPct, backgroundColor: colors.protein }} />
        <View style={{ flex: split.carbsPct, backgroundColor: colors.carbs }} />
        <View style={{ flex: split.fatPct, backgroundColor: colors.fat }} />
      </View>

      <MacroRow label="Proteína" grams={targets.proteinG} pct={split.proteinPct} color={colors.protein} />
      <MacroRow label="Carbohidratos" grams={targets.carbsG} pct={split.carbsPct} color={colors.carbs} />
      <MacroRow label="Grasas" grams={targets.fatG} pct={split.fatPct} color={colors.fat} />

      {plan.warnings.map((w) => (
        <Text key={w} style={styles.warning}>
          ⚠️ {w}
        </Text>
      ))}
    </View>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.meta}>
      <Text style={styles.metaLabel}>{label}</Text>
      <Text style={styles.metaValue}>{value}</Text>
    </View>
  );
}

function MacroRow({ label, grams, pct, color }: { label: string; grams: number; pct: number; color: string }) {
  return (
    <View style={styles.macroRow}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <Text style={styles.macroLabel}>{label}</Text>
      <Text style={styles.macroValue}>{grams} g</Text>
      <Text style={styles.macroPct}>{pct} %</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  content: { padding: spacing(5), gap: spacing(6), paddingBottom: spacing(12) },
  header: { gap: spacing(2) },
  title: { color: colors.text, fontSize: 28, fontWeight: '700' },
  subtitle: { color: colors.muted },
  section: { gap: spacing(3) },
  sectionTitle: { color: colors.text, fontSize: 16, fontWeight: '600' },
  row: { flexDirection: 'row', gap: spacing(3) },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing(4),
    gap: spacing(3),
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { color: colors.text, fontSize: 16, fontWeight: '600' },
  badge: { color: colors.warning, fontSize: 12, fontWeight: '600' },
  kcal: { color: colors.primary, fontSize: 40, fontWeight: '800' },
  kcalUnit: { fontSize: 18, color: colors.muted, fontWeight: '600' },
  metaRow: { flexDirection: 'row', gap: spacing(3) },
  meta: { flex: 1, backgroundColor: colors.bg, borderRadius: radius, padding: spacing(2.5) },
  metaLabel: { color: colors.muted, fontSize: 12 },
  metaValue: { color: colors.text, fontWeight: '600' },
  splitBar: { flexDirection: 'row', height: 10, borderRadius: 5, overflow: 'hidden' },
  macroRow: { flexDirection: 'row', alignItems: 'center', gap: spacing(2) },
  dot: { width: 10, height: 10, borderRadius: 5 },
  macroLabel: { color: colors.text, flex: 1 },
  macroValue: { color: colors.text, fontWeight: '700', width: 70, textAlign: 'right' },
  macroPct: { color: colors.muted, width: 48, textAlign: 'right' },
  warning: { color: colors.warning, fontSize: 13 },
  error: { color: colors.danger, textAlign: 'center' },
  button: { backgroundColor: colors.primary, borderRadius: radius, paddingVertical: spacing(4), alignItems: 'center' },
  buttonDim: { opacity: 0.6 },
  buttonText: { color: colors.bg, fontWeight: '700', fontSize: 16 },
});
