import { router } from 'expo-router';

import { ProfileCalculatorScreen } from '@/features/profile/ProfileCalculatorScreen';

export default function Onboarding() {
  return <ProfileCalculatorScreen onSaved={() => router.replace('/today')} />;
}
