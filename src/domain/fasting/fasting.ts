/** Ayuno nocturno. Solo cuenta el tiempo: no promete beneficios ni premia alargarlo. */

/** Hasta 16 h: más allá no hay ventajas claras y sí más riesgos sin supervisión. */
export const FAST_HOURS = [12, 14, 16] as const;
export type FastHours = (typeof FAST_HOURS)[number];

/** A partir de aquí la app deja de animar y pide parar. */
export const FAST_MAX_HOURS = 24;

export const canFast = (age: number) => age >= 18;

export interface Fast {
  id: string;
  startedAt: string;
  endedAt?: string;
  targetHours: number;
}

export interface FastProgress {
  minutes: number;
  /** 0–1. */
  ratio: number;
  reached: boolean;
  /** Demasiado largo: probablemente se olvidó cerrar, o hay que parar. */
  tooLong: boolean;
  /** Hora a la que se cumple. */
  endsAt: Date;
}

export function fastProgress(fast: Fast, now: Date): FastProgress {
  const start = Date.parse(fast.startedAt);
  const end = fast.endedAt ? Date.parse(fast.endedAt) : now.getTime();
  const minutes = Math.max(0, Math.floor((end - start) / 60_000));
  const target = fast.targetHours * 60;
  return {
    minutes,
    ratio: Math.min(1, minutes / target),
    reached: minutes >= target,
    tooLong: minutes >= FAST_MAX_HOURS * 60,
    endsAt: new Date(start + target * 60_000),
  };
}

/** `754` → `12 h 34 min`. */
export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h === 0 ? `${m} min` : m === 0 ? `${h} h` : `${h} h ${m} min`;
}
