import { create } from 'zustand';

interface RestTimerState {
  /** Instante en que acaba (ms); guardar la hora y no los segundos hace que nunca se desfase. */
  endsAt?: number;
  totalSec: number;
  start: (seconds: number) => void;
  adjust: (seconds: number) => void;
  stop: () => void;
}

export const useRestTimer = create<RestTimerState>((set) => ({
  totalSec: 0,
  start: (seconds) => set(seconds > 0 ? { endsAt: Date.now() + seconds * 1000, totalSec: seconds } : { endsAt: undefined }),
  adjust: (seconds) =>
    set((s) => {
      if (!s.endsAt) return s;
      const endsAt = s.endsAt + seconds * 1000;
      const left = Math.ceil((endsAt - Date.now()) / 1000);
      return left <= 0 ? { endsAt: undefined } : { endsAt, totalSec: Math.max(s.totalSec, left) };
    }),
  stop: () => set({ endsAt: undefined }),
}));
