import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { DEFAULT_SETTINGS, type Settings } from './types';
import { isSundayISO, SLOT_MINUTES, slotsForDay, timeToMinutes, todayISO, nowMinutesFortaleza } from './slots';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

/** Cliente com a chave service_role (só no servidor). Sem ela, o agendamento
 *  público e o painel não conseguem ler/gravar agendamentos, porque o acesso
 *  anônimo a bookings/clients está bloqueado no Supabase atual. */
export function getServiceClient(): SupabaseClient | null {
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, { auth: { persistSession: false } });
}

/** Cliente anônimo (só para validar o token do admin logado). */
export function getAnonClient(): SupabaseClient {
  return createClient(url, anonKey, { auth: { persistSession: false } });
}

/** Verifica o token Bearer do admin (login feito com Supabase Auth) e
 *  devolve o cliente service_role. Retorna null quando não autorizado. */
export async function requireAdmin(req: Request): Promise<SupabaseClient | null> {
  const auth = req.headers.get('authorization') || '';
  const token = auth.replace(/^Bearer\s+/i, '');
  if (!token) return null;
  const { data, error } = await getAnonClient().auth.getUser(token);
  if (error || !data.user) return null;
  return getServiceClient();
}

export async function readSettings(client: SupabaseClient): Promise<Settings> {
  const { data, error } = await client.from('settings').select('key, value');
  if (error || !data) return { ...DEFAULT_SETTINGS };
  const map: Record<string, string> = {};
  for (const row of data as { key: string; value: string }[]) map[row.key] = row.value;
  return {
    whatsapp_number: map.whatsapp_number ?? DEFAULT_SETTINGS.whatsapp_number,
    sunday_open: map.sunday_open === 'true',
    hero_image_url: map.hero_image_url ?? DEFAULT_SETTINGS.hero_image_url,
    instagram_handle: map.instagram_handle ?? DEFAULT_SETTINGS.instagram_handle,
    address: map.address ?? DEFAULT_SETTINGS.address,
  };
}

export type Availability = {
  date: string;
  closed: boolean; // domingo fechado (quando sunday_open = false)
  closedReason: string | null;
  slots: { time: string; available: boolean; barberId: string | null }[];
  sundayOpen: boolean;
  /** Duração total pedida, em minutos (padrão: 45 = um serviço). */
  durationMin: number;
};

/** Calcula os horários livres de um dia. barberId 'any' = qualquer barbeiro:
 *  o horário aparece livre se pelo menos um barbeiro ativo estiver livre.
 *  durationMin (padrão 45): o horário só aparece livre se o MESMO barbeiro
 *  estiver livre durante todo o intervalo [início, início + durationMin),
 *  terminando até as 22:00. As durações são por serviço e não precisam ser
 *  múltiplos de 45 min (ex.: corte 25 min + sobrancelha 10 min = 35 min).
 *  Agendamentos e bloqueios são intervalos: um agendamento ocupa
 *  [start_time, start_time + duração do serviço), e um bloqueio de horário
 *  ocupa um bloco de 45 min a partir do seu start_time. */
export async function getAvailability(
  client: SupabaseClient,
  date: string,
  barberId: string | 'any',
  durationMin: number = SLOT_MINUTES,
): Promise<Availability> {
  const duration = Math.max(1, durationMin || SLOT_MINUTES);
  const settings = await readSettings(client);
  const sunday = isSundayISO(date);
  if (sunday && !settings.sunday_open) {
    return { date, closed: true, closedReason: 'A barbearia não abre aos domingos.', slots: [], sundayOpen: false, durationMin: duration };
  }
  const { data: barbers } = await client
    .from('barbers')
    .select('id')
    .eq('active', true)
    .order('sort_order', { ascending: true });
  const activeIds = (barbers || []).map((b: { id: string }) => b.id);
  const targetIds = barberId === 'any' ? activeIds : activeIds.filter((id) => id === barberId);
  if (targetIds.length === 0) {
    return { date, closed: true, closedReason: 'Nenhum barbeiro disponível.', slots: [], sundayOpen: settings.sunday_open, durationMin: duration };
  }
  const { data: bookings } = await client
    .from('bookings')
    .select('barber_id, service_id, start_time')
    .eq('booking_date', date)
    .neq('status', 'cancelled');
  const { data: services } = await client.from('services').select('id, duration_min');
  const serviceDuration = new Map(
    ((services || []) as { id: string; duration_min: number | null }[]).map((s) => [s.id, s.duration_min || SLOT_MINUTES]),
  );
  const { data: blocks } = await client
    .from('blocks')
    .select('barber_id, start_time')
    .eq('block_date', date);
  // Intervalos ocupados por barbeiro: [início, fim) em minutos.
  const overlaps = (aStart: number, aEnd: number, bStart: number, bEnd: number) => aStart < bEnd && bStart < aEnd;
  const bookedByBarber = new Map<string, { start: number; end: number }[]>();
  for (const b of bookings || []) {
    const row = b as { barber_id: string; service_id: string | null; start_time: string };
    const start = timeToMinutes(row.start_time.slice(0, 5));
    const dur = (row.service_id && serviceDuration.get(row.service_id)) || SLOT_MINUTES;
    const list = bookedByBarber.get(row.barber_id) || [];
    list.push({ start, end: start + dur });
    bookedByBarber.set(row.barber_id, list);
  }
  // Bloqueio de dia inteiro: start_time null. Bloqueio de horário: um bloco
  // de 45 min a partir do start_time.
  const blockedAllDay = new Set<string>();
  const blockedByBarber = new Map<string, { start: number; end: number }[]>();
  for (const bl of blocks || []) {
    const bid = (bl as { barber_id: string | null }).barber_id;
    const st = (bl as { start_time: string | null }).start_time;
    const ids = bid ? [bid] : targetIds;
    for (const id of ids) {
      if (!st) {
        blockedAllDay.add(id);
      } else {
        const start = timeToMinutes(st.slice(0, 5));
        const list = blockedByBarber.get(id) || [];
        list.push({ start, end: start + SLOT_MINUTES });
        blockedByBarber.set(id, list);
      }
    }
  }
  const slots = slotsForDay().map((time) => {
    const start = timeToMinutes(time);
    const end = start + duration;
    // Hoje, horários que já passaram não podem ser agendados (hora de
    // Fortaleza). Um horário que começa agora ou depois continua livre.
    if (date === todayISO() && start <= nowMinutesFortaleza()) {
      return { time, available: false, barberId: null };
    }
    let freeBarber: string | null = null;
    // O atendimento precisa terminar até as 22:00.
    if (end <= 22 * 60) {
      for (const id of targetIds) {
        if (blockedAllDay.has(id)) continue;
        const busy =
          (bookedByBarber.get(id) || []).some((iv) => overlaps(start, end, iv.start, iv.end)) ||
          (blockedByBarber.get(id) || []).some((iv) => overlaps(start, end, iv.start, iv.end));
        if (busy) continue;
        freeBarber = id;
        break;
      }
    }
    return { time, available: freeBarber !== null, barberId: freeBarber };
  });
  return { date, closed: false, closedReason: null, slots, sundayOpen: settings.sunday_open, durationMin: duration };
}
