import { create } from 'zustand';

import { profileRepository } from '@/data/repositories/profileRepository';
import type { UserProfile } from '@/domain/nutrition/types';

type Status = 'idle' | 'loading' | 'ready' | 'error';

interface ProfileState {
  profile: UserProfile | null;
  status: Status;
  /** Falló la lectura; la pantalla muestra el texto en el idioma actual. */
  error: boolean;
  load: () => Promise<void>;
  save: (profile: UserProfile) => Promise<void>;
}

export const useProfileStore = create<ProfileState>((set) => ({
  profile: null,
  status: 'idle',
  error: false,
  load: async () => {
    set({ status: 'loading', error: false });
    try {
      set({ profile: await profileRepository.get(), status: 'ready' });
    } catch {
      set({ status: 'error', error: true });
    }
  },
  save: async (profile) => {
    await profileRepository.save(profile); // si falla, la pantalla muestra el error
    set({ profile, status: 'ready' });
  },
}));
