import { create } from 'zustand';

import { profileRepository } from '@/data/repositories/profileRepository';
import type { UserProfile } from '@/domain/nutrition/types';

type Status = 'idle' | 'loading' | 'ready' | 'error';

interface ProfileState {
  profile: UserProfile | null;
  status: Status;
  error?: string;
  load: () => Promise<void>;
  save: (profile: UserProfile) => Promise<void>;
}

export const useProfileStore = create<ProfileState>((set) => ({
  profile: null,
  status: 'idle',
  load: async () => {
    set({ status: 'loading', error: undefined });
    try {
      set({ profile: await profileRepository.get(), status: 'ready' });
    } catch {
      set({ status: 'error', error: 'No se pudo leer tu perfil del dispositivo.' });
    }
  },
  save: async (profile) => {
    await profileRepository.save(profile); // si falla, la pantalla muestra el error
    set({ profile, status: 'ready' });
  },
}));
