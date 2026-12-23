import { Text, View } from 'react-native';

import { type Routine, TEMPLATE_EXERCISES, TEMPLATES } from '@/domain/workouts/routines';
import { useI18n } from '@/i18n/useI18n';
import { Chip } from '@/ui/components/Chip';
import { createStyles, spacing } from '@/ui/theme';

/** Plantillas de partida para una rutina nueva. */
export function TemplateChips({ onPick }: { onPick: (routine: Omit<Routine, 'id'>) => void }) {
  const styles = useStyles();
  const { t } = useI18n();
  return (
    <View style={styles.box}>
      <Text style={styles.muted}>{t('routine.templates')}</Text>
      <View style={styles.chips}>
        {TEMPLATES.map((k) => (
          <Chip
            key={k}
            label={t(`routine.template.${k}`)}
            onPress={() => onPick({ name: t(`routine.template.${k}`), exercises: TEMPLATE_EXERCISES[k] })}
          />
        ))}
      </View>
    </View>
  );
}

const useStyles = createStyles((colors) => ({
  box: { gap: spacing(3) },
  muted: { color: colors.muted, fontSize: 13 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing(2) },
}));
