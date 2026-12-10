// Horários de funcionamento: 08:00 às 22:00, sessões de 45 minutos.
// Último horário de início: 21:15 (termina às 22:00).
export const OPEN_HOUR = 8;
export const CLOSE_HOUR = 22;
export const SLOT_MINUTES = 45;

export function slotsForDay(): string[] {
  const slots: string[] = [];
  let minutes = OPEN_HOUR * 60;
  const end = CLOSE_HOUR * 60;
  while (minutes + SLOT_MINUTES <= end) {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    slots.push(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
    minutes += SLOT_MINUTES;
  }
  return slots;
}

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function minutesToTime(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

/** Soma minutos a um horário "HH:MM" e devolve "HH:MM" (ex.: 08:00 + 90 = 09:30). */
export function addMinutesToTime(hhmm: string, minutes: number): string {
  return minutesToTime(timeToMinutes(hhmm) + minutes);
}

export function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

// Horário de Fortaleza (UTC-3, sem horário de verão). O servidor da Vercel
// roda em UTC, então "hoje" e "agora" precisam ser calculados em -03:00,
// senão perto da meia-noite o site erra o dia e os horários já passados
// continuam aparecendo como livres.
export function nowInFortaleza(): Date {
  return new Date(Date.now() - 3 * 60 * 60 * 1000);
}

/** Minutos desde 00:00 de hoje, no horário de Fortaleza. */
export function nowMinutesFortaleza(): number {
  const n = nowInFortaleza();
  return n.getUTCHours() * 60 + n.getUTCMinutes();
}

export function addDaysISO(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d + days);
  return toISODate(dt);
}

export function isSundayISO(iso: string): boolean {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).getDay() === 0;
}

export function formatDateBR(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('pt-BR', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function formatTime(hhmmss: string): string {
  return hhmmss.slice(0, 5);
}

export function formatBRL(value: number | null): string {
  if (value === null || value === undefined) return 'A definir';
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function todayISO(): string {
  // Data de hoje em Fortaleza (UTC-3), não a data do servidor (UTC).
  const n = nowInFortaleza();
  const y = n.getUTCFullYear();
  const m = String(n.getUTCMonth() + 1).padStart(2, '0');
  const day = String(n.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
