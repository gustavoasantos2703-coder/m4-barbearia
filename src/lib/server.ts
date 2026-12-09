import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { DEFAULT_SETTINGS, type Settings } from './types';
import { isSundayISO, slotsForDay } from './slots';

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
  };
}

export type Availability = {
  date: string;
  closed: boolean; // domingo fechado (quando sunday_open = false)
  closedReason: string | null;
  slots: { time: string; available: boolean; barberId: string | null }[];
  sundayOpen: boolean;
};

/** Calcula os horários livres de um dia. barberId 'any' = qualquer barbeiro:
 *  o horário aparece livre se pelo menos um barbeiro ativo estiver livre. */
export async function getAvailability(
  client: SupabaseClient,
  date: string,
  barberId: string | 'any',
): Promise<Availability> {
  const settings = await readSettings(client);
  const sunday = isSundayISO(date);
  if (sunday && !settings.sunday_open) {
    return { date, closed: true, closedReason: 'A barbearia não abre aos domingos.', slots: [], sundayOpen: false };
  }
  const { data: barbers } = await client
    .from('barbers')
    .select('id')
    .eq('active', true)
    .order('sort_order', { ascending: true });
  const activeIds = (barbers || []).map((b: { id: string }) => b.id);
  const targetIds = barberId === 'any' ? activeIds : activeIds.filter((id) => id === barberId);
  if (targetIds.length === 0) {
    return { date, closed: true, closedReason: 'Nenhum barbeiro disponível.', slots: [], sundayOpen: settings.sunday_open };
  }
  const { data: bookings } = await client
    .from('bookings')
    .select('barber_id, start_time')
    .eq('booking_date', date)
    .neq('status', 'cancelled');
  const { data: blocks } = await client
    .from('blocks')
    .select('barber_id, start_time')
    .eq('block_date', date);
  const booked = new Set(
    (bookings || []).map((b: { barber_id: string; start_time: string }) => `${b.barber_id}|${b.start_time.slice(0, 5)}`),
  );
  // Bloqueio de dia inteiro: start_time null. Bloqueio de horário: start_time específico.
  const blockedAllDay = new Set<string>();
  const blockedSlot = new Set<string>();
  for (const bl of blocks || []) {
    const bid = (bl as { barber_id: string | null }).barber_id;
    const st = (bl as { start_time: string | null }).start_time;
    const ids = bid ? [bid] : targetIds;
    for (const id of ids) {
      if (!st) blockedAllDay.add(id);
      else blockedSlot.add(`${id}|${st.slice(0, 5)}`);
    }
  }
  const slots = slotsForDay().map((time) => {
    let freeBarber: string | null = null;
    for (const id of targetIds) {
      if (blockedAllDay.has(id)) continue;
      if (blockedSlot.has(`${id}|${time}`)) continue;
      if (booked.has(`${id}|${time}`)) continue;
      freeBarber = id;
      break;
    }
    return { time, available: freeBarber !== null, barberId: freeBarber };
  });
  return { date, closed: false, closedReason: null, slots, sundayOpen: settings.sunday_open };
}
