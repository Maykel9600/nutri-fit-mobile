import { Redirect } from 'expo-router';
import { useEffect } from 'react';

import { useProfileStore } from '@/features/profile/useProfileStore';
import { useI18n } from '@/i18n/useI18n';
import { StateView } from '@/ui/components/StateView';

/** Puerta de entrada: sin perfil → onboarding; con perfil → pestañas. */
export default function Index() {
  const { t } = useI18n();
  const profile = useProfileStore((s) => s.profile);
  const status = useProfileStore((s) => s.status);
  const error = useProfileStore((s) => s.error);
  const load = useProfileStore((s) => s.load);

  useEffect(() => {
    if (status === 'idle') void load();
  }, [status, load]);

  if (status === 'idle' || status === 'loading') return <StateView kind="loading" />;
  if (status === 'error') return <StateView kind="error" message={error ? t('profile.loadError') : undefined} onRetry={load} />;
  return <Redirect href={profile ? '/today' : '/onboarding'} />;
}
