import Ionicons from '@expo/vector-icons/Ionicons';
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { bodyRepository } from '@/data/repositories/bodyRepository';
import { toDateKey } from '@/domain/diary/dates';
import { buildNutritionPlan } from '@/domain/nutrition/calculations';
import type { ActivityLevel, Goal, NutritionPlan, Sex } from '@/domain/nutrition/types';
import { getSupplementGuide } from '@/domain/supplements/supplements';
import { DemoDataCard } from '@/features/demo/DemoDataCard';
import { bodyKeys } from '@/features/progress/progressQueries';
import { SupplementGuideCard } from '@/features/supplements/SupplementGuideCard';
import { useI18n } from '@/i18n/useI18n';
import { FormField } from '@/ui/components/FormField';
import { Model3D } from '@/ui/components/Model3D';
import { Segmented } from '@/ui/components/Segmented';
import { StateView } from '@/ui/components/StateView';
import { createStyles, radius, spacing, useTheme } from '@/ui/theme';

import {
  EMPTY_FORM,
  type FormErrors,
  type ProfileFormValues,
  profileToFormValues,
  keepMeasured,
  sameProfile,
  validateProfileForm,
} from './profileSchema';
import { useProfileStore } from './useProfileStore';

const SEX: readonly Sex[] = ['male', 'female'];
const ACTIVITY: readonly ActivityLevel[] = ['sedentary', 'light', 'moderate', 'active', 'very_active'];
const GOALS: readonly Goal[] = ['cut', 'maintain', 'bulk'];

interface Props {
  /** Se llama tras guardar con éxito (p. ej. para salir del onboarding). */
  onSaved?: () => void;
}

/** Carga el perfil guardado y, cuando está listo, monta el formulario ya relleno. */
export function ProfileCalculatorScreen({ onSaved }: Props) {
  const { t } = useI18n();
  const status = useProfileStore((s) => s.status);
  const loadError = useProfileStore((s) => s.error);
  const load = useProfileStore((s) => s.load);

  useEffect(() => {
    if (status === 'idle') void load();
  }, [status, load]);

  if (status === 'idle' || status === 'loading') return <StateView kind="loading" />;
  if (status === 'error') return <StateView kind="error" message={loadError ? t('profile.loadError') : undefined} onRetry={load} />;
  return <ProfileForm onSaved={onSaved} />;
}

function ProfileForm({ onSaved }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { t, m, input, decimal } = useI18n();
  const queryClient = useQueryClient();
  const profile = useProfileStore((s) => s.profile);
  const save = useProfileStore((s) => s.save);

  const [values, setValues] = useState<ProfileFormValues>(() =>
    profile ? profileToFormValues(profile, input) : EMPTY_FORM,
  );
  const [errors, setErrors] = useState<FormErrors>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);

  // Vista previa en vivo: si el formulario es válido, recalculamos mientras se escribe.
  const draft = useMemo(() => {
    const r = validateProfileForm(values, decimal);
    return r.ok ? keepMeasured(r.data, profile) : null;
  }, [values, decimal, profile]);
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
    const result = validateProfileForm(values, decimal);
    if (!result.ok) {
      setErrors(result.errors);
      // Los únicos campos que pueden fallar están en "Datos básicos": llevamos al usuario hasta ellos.
      scrollRef.current?.scrollTo({ y: Math.max(0, basicsY.current - spacing(4)), animated: true });
      AccessibilityInfo.announceForAccessibility(t('profile.checkFields'));
      return;
    }
    setSaving(true);
    setSaveError(false);
    try {
      await save(keepMeasured(result.data, profile));
      // El peso del perfil también es un registro: así la tendencia empieza sola.
      if (result.data.weightKg !== profile?.weightKg) {
        await bodyRepository.saveWeight(toDateKey(new Date()), result.data.weightKg);
        await queryClient.invalidateQueries({ queryKey: bodyKeys.all });
      }
      onSaved?.();
    } catch {
      setSaveError(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView ref={scrollRef} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.header}>
            {/* Solo en la bienvenida: la primera impresión de la app. */}
            {onSaved && !profile ? (
              <View style={styles.hero}>
                <Model3D name="apple" size={150} />
              </View>
            ) : null}
            <View style={styles.titleRow}>
              <Text style={styles.title} accessibilityRole="header">
                {t(profile ? 'profile.title' : 'profile.start')}
              </Text>
              <Pressable
                onPress={() => router.push('/settings')}
                hitSlop={12}
                accessibilityRole="button"
                accessibilityLabel={t('nav.settings')}
              >
                <Ionicons name="settings-outline" size={24} color={colors.primary} />
              </Pressable>
            </View>
            <Text style={styles.subtitle}>
              {t('profile.subtitle')}
            </Text>
          </View>

          <Section title={t('profile.basics')} onLayoutY={(y) => (basicsY.current = y)}>
            <Segmented
              options={SEX.map((v) => ({ value: v, label: t(`sex.${v}`) }))}
              value={values.sex}
              onChange={(v) => setField('sex', v)}
              accessibilityLabel={t('profile.sex')}
            />
            <View style={styles.row}>
              <View style={styles.flex}>
                <FormField
                  label={t('profile.age')}
                  unit={t('profile.years')}
                  keyboardType="number-pad"
                  maxLength={3}
                  placeholder="30"
                  value={values.age}
                  onChangeText={(v) => setField('age', v)}
                  error={errors.age && m(errors.age)}
                />
              </View>
              <View style={styles.flex}>
                <FormField
                  label={t('profile.height')}
                  unit="cm"
                  maxLength={5}
                  placeholder="175"
                  value={values.heightCm}
                  onChangeText={(v) => setField('heightCm', v)}
                  error={errors.heightCm && m(errors.heightCm)}
                />
              </View>
            </View>
            <FormField
              label={t('profile.weight')}
              unit="kg"
              maxLength={5}
              placeholder={input(75.5)}
              value={values.weightKg}
              onChangeText={(v) => setField('weightKg', v)}
              error={errors.weightKg && m(errors.weightKg)}
            />
          </Section>

          <Section title={t('profile.activity')}>
            <Segmented
              vertical
              options={ACTIVITY.map((v) => ({ value: v, label: t(`activity.${v}`), hint: t(`activity.${v}.hint`) }))}
              value={values.activityLevel}
              onChange={(v) => setField('activityLevel', v)}
              accessibilityLabel={t('profile.activity')}
            />
          </Section>

          <Section title={t('profile.goal')}>
            <Segmented
              options={GOALS.map((v) => ({ value: v, label: t(`goal.${v}`) }))}
              value={values.goal}
              onChange={(v) => setField('goal', v)}
              accessibilityLabel={t('profile.goal')}
            />
          </Section>

          {plan ? (
            <ResultsCard
              plan={plan}
              isPreview={!!profile && isDirty}
              measured={!!draft?.measuredTdee}
              onUseFormula={
                profile?.measuredTdee ? () => void save({ ...profile, measuredTdee: undefined }).catch(() => setSaveError(true)) : undefined
              }
            />
          ) : (
            <StateView kind="empty" compact message={t('profile.fillIn')} />
          )}
          {guide ? <SupplementGuideCard guide={guide} /> : null}

          {hasErrors ? <Text style={styles.error}>{t('profile.checkFields')}</Text> : null}
          {saveError ? <Text style={styles.error}>{t('profile.saveError')}</Text> : null}
          <Pressable
            onPress={onSubmit}
            disabled={saving || isSavedAndClean}
            style={({ pressed }) => [styles.button, (pressed || saving || isSavedAndClean) && styles.buttonDim]}
            accessibilityRole="button"
            accessibilityState={{ disabled: saving || isSavedAndClean, busy: saving }}
          >
            {saving ? (
              <ActivityIndicator color={colors.onPrimary} />
            ) : (
              <Text style={styles.buttonText}>
                {t(!profile ? 'profile.saveContinue' : isDirty ? 'common.saveChanges' : 'profile.saved')}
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
  const styles = useStyles();
  return (
    <View style={styles.section} onLayout={onLayoutY ? (e) => onLayoutY(e.nativeEvent.layout.y) : undefined}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

interface ResultsProps {
  plan: NutritionPlan;
  isPreview: boolean;
  /** El gasto viene del peso y el diario, no de la fórmula. */
  measured: boolean;
  onUseFormula?: () => void;
}

function ResultsCard({ plan, isPreview, measured, onUseFormula }: ResultsProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { t, m, num, int } = useI18n();
  const { targets, split } = plan;
  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <Text style={styles.cardTitle}>{t('profile.dailyTarget')}</Text>
        {isPreview ? <Text style={styles.badge}>{t('profile.preview')}</Text> : null}
      </View>
      <Text style={styles.kcal}>
        {int(targets.kcal)} <Text style={styles.kcalUnit}>kcal</Text>
      </Text>

      <View style={styles.metaRow}>
        <Meta label={t('profile.bmr')} value={`${int(plan.bmr)} kcal`} />
        <Meta label={measured ? t('profile.tdeeMeasured') : 'TDEE'} value={`${int(plan.tdee)} kcal`} />
        <Meta label={t('profile.bmi')} value={num(plan.bmi)} />
      </View>

      {measured && onUseFormula ? (
        <Pressable onPress={onUseFormula} hitSlop={10} accessibilityRole="button">
          <Text style={styles.link}>{t('profile.useFormula')}</Text>
        </Pressable>
      ) : null}

      <View
        style={styles.splitBar}
        accessible
        accessibilityLabel={t('profile.a11y.split', { p: split.proteinPct, c: split.carbsPct, f: split.fatPct })}
      >
        <View style={{ flex: split.proteinPct, backgroundColor: colors.protein }} />
        <View style={{ flex: split.carbsPct, backgroundColor: colors.carbs }} />
        <View style={{ flex: split.fatPct, backgroundColor: colors.fat }} />
      </View>

      <MacroRow label={t('macro.protein')} grams={targets.proteinG} pct={split.proteinPct} color={colors.protein} />
      <MacroRow label={t('macro.carbs')} grams={targets.carbsG} pct={split.carbsPct} color={colors.carbs} />
      <MacroRow label={t('macro.fat')} grams={targets.fatG} pct={split.fatPct} color={colors.fat} />

      {plan.warnings.map((w) => (
        <Text key={w.key} style={styles.warning}>
          ⚠️ {m(w)}
        </Text>
      ))}
    </View>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  const styles = useStyles();
  return (
    <View style={styles.meta}>
      <Text style={styles.metaLabel}>{label}</Text>
      <Text style={styles.metaValue}>{value}</Text>
    </View>
  );
}

function MacroRow({ label, grams, pct, color }: { label: string; grams: number; pct: number; color: string }) {
  const styles = useStyles();
  const { t } = useI18n();
  return (
    <View style={styles.macroRow}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <Text style={styles.macroLabel}>{label}</Text>
      <Text style={styles.macroValue}>{grams} g</Text>
      <Text style={styles.macroPct}>{t('common.pct', { n: pct })}</Text>
    </View>
  );
}

const useStyles = createStyles((colors) => ({
  safe: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  content: { padding: spacing(5), gap: spacing(6), paddingBottom: spacing(12) },
  hero: { alignItems: 'center' },
  header: { gap: spacing(2) },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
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
  link: { color: colors.primary, fontWeight: '600' },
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
  buttonText: { color: colors.onPrimary, fontWeight: '700', fontSize: 16 },
}));
