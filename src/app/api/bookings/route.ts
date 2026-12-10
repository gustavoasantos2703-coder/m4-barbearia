import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getAvailability, getServiceClient, readSettings, requireAdmin } from '@/lib/server';
import { addMinutesToTime, isSundayISO, SLOT_MINUTES, slotsForDay, timeToMinutes, todayISO, nowMinutesFortaleza } from '@/lib/slots';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

function cleanPhone(p: string): string {
  return p.replace(/\D/g, '');
}

/** POST público: cria um agendamento. */
export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Dados inválidos.' }, { status: 400 });
  }
  // Serviços: aceita serviceIds: string[] (novo, multi-serviço) ou o
  // serviceId único de antes (compatibilidade). Sem duplicatas.
  const rawIds = Array.isArray(body.serviceIds)
    ? (body.serviceIds as unknown[]).map(String)
    : [String(body.serviceId || '')];
  const serviceIds = [...new Set(rawIds.filter(Boolean))];
  const barberChoice = String(body.barberId || '');
  const date = String(body.date || '');
  const time = String(body.time || '');
  const name = String(body.name || '').trim();
  const phone = cleanPhone(String(body.phone || ''));
  if (serviceIds.length === 0 || !date || !time || !name || phone.length < 10) {
    return NextResponse.json({ error: 'Preencha serviço, data, horário, nome e telefone válido.' }, { status: 400 });
  }
  const allSlots = slotsForDay();
  const startIndex = allSlots.indexOf(time);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < todayISO() || startIndex < 0) {
    return NextResponse.json({ error: 'Data ou horário inválido.' }, { status: 400 });
  }
  // Hoje, horário que já passou não pode ser agendado (hora de Fortaleza).
  if (date === todayISO() && timeToMinutes(time) <= nowMinutesFortaleza()) {
    return NextResponse.json({ error: 'Esse horário já passou. Escolha um horário mais tarde.' }, { status: 400 });
  }

  const serviceClient = getServiceClient();
  if (!serviceClient) {
    // Sem a chave service_role não há como gravar: o acesso anônimo a
    // bookings/clients está bloqueado no Supabase atual. Tentativa direta
    // com a chave anon só para devolver uma mensagem clara.
    const anon = createClient(url, anonKey);
    const { error } = await anon.from('bookings').select('id').limit(1);
    void error;
    return NextResponse.json(
      { error: 'Agendamento indisponível no momento: falta configurar a chave SUPABASE_SERVICE_ROLE_KEY no servidor (Vercel). Veja o README.' },
      { status: 503 },
    );
  }

  // Serviços existem e estão ativos? Mantém a ordem pedida pelo cliente.
  const { data: foundServices } = await serviceClient
    .from('services')
    .select('id, name, active, duration_min')
    .in('id', serviceIds)
    .eq('active', true);
  const byId = new Map(
    ((foundServices || []) as { id: string; name: string; duration_min: number | null }[]).map((s) => [s.id, s]),
  );
  const services = serviceIds.map((id) => byId.get(id)).filter((s): s is { id: string; name: string; duration_min: number | null } => Boolean(s));
  if (services.length !== serviceIds.length) {
    return NextResponse.json({ error: 'Serviço indisponível.' }, { status: 400 });
  }
  // Duração total = soma das durações (cada serviço dura 45 min por padrão).
  const totalDuration = services.reduce((sum, s) => sum + (s.duration_min || SLOT_MINUTES), 0);
  const endTime = addMinutesToTime(time, totalDuration);
  // O atendimento precisa terminar até as 22:00.
  if (timeToMinutes(endTime) > 22 * 60) {
    return NextResponse.json({ error: 'Esse horário não comporta todos os serviços escolhidos. Escolha um horário mais cedo.' }, { status: 400 });
  }

  const settings = await readSettings(serviceClient);
  if (isSundayISO(date) && !settings.sunday_open) {
    return NextResponse.json({ error: 'A barbearia não abre aos domingos.' }, { status: 400 });
  }

  // Escolhe o barbeiro (ou o primeiro livre no intervalo inteiro, quando "qualquer").
  // getAvailability já só marca o horário como livre se o MESMO barbeiro
  // estiver livre durante todo o intervalo da duração total.
  const avail = await getAvailability(serviceClient, date, barberChoice || 'any', totalDuration);
  const slot = avail.slots.find((s) => s.time === time);
  if (!slot || !slot.available) {
    return NextResponse.json({ error: 'Esse horário já foi reservado. Escolha outro horário.' }, { status: 409 });
  }
  const barberId = barberChoice && barberChoice !== 'any' ? barberChoice : slot.barberId;
  if (!barberId) return NextResponse.json({ error: 'Nenhum barbeiro disponível nesse horário.' }, { status: 409 });

  // Cliente: reaproveita pelo telefone, senão cadastra.
  let clientId: string | null = null;
  const { data: existing } = await serviceClient.from('clients').select('id').eq('phone', phone).limit(1);
  if (existing && existing.length > 0) {
    clientId = (existing[0] as { id: string }).id;
    await serviceClient.from('clients').update({ name }).eq('id', clientId);
  } else {
    const { data: created, error: cErr } = await serviceClient
      .from('clients')
      .insert({ name, phone })
      .select('id')
      .single();
    if (cErr || !created) return NextResponse.json({ error: 'Não foi possível salvar seus dados. Tente novamente.' }, { status: 500 });
    clientId = (created as { id: string }).id;
  }

  // Um agendamento por serviço, em horários sequenciais cumulativos (o 1º
  // no horário escolhido, cada seguinte começa quando o anterior termina),
  // mesmo cliente, barbeiro e data. Ex.: corte 25 min às 08:00 e
  // sobrancelha 10 min às 08:25. Os start_time não precisam cair na grade
  // de 45 min.
  const insertedIds: string[] = [];
  let offsetMin = 0;
  for (let i = 0; i < services.length; i++) {
    const svc = services[i];
    const start = addMinutesToTime(time, offsetMin);
    offsetMin += svc.duration_min || SLOT_MINUTES;
    const { data: booking, error: bErr } = await serviceClient
      .from('bookings')
      .insert({
        client_id: clientId,
        client_name: name,
        client_phone: phone,
        service_id: svc.id,
        service_name: svc.name,
        barber_id: barberId,
        booking_date: date,
        start_time: `${start}:00`,
        status: 'pending',
      })
      .select('id')
      .single();
    if (bErr || !booking) {
      // Desfaz as linhas já inseridas nesta mesma tentativa (rollback).
      if (insertedIds.length > 0) {
        await serviceClient.from('bookings').delete().in('id', insertedIds);
      }
      // Índice único (barbeiro + data + horário) impede duplicata em corrida.
      // Só devolve "já reservado" quando for de fato duplicata (23505).
      // Qualquer outro erro do banco precisa aparecer, senão o cliente acha
      // que outra pessoa reservou o horário e fica tentando todos os horários.
      if ((bErr as { code?: string } | null)?.code === '23505') {
        return NextResponse.json({ error: 'Esse horário acabou de ser reservado. Escolha outro horário.' }, { status: 409 });
      }
      return NextResponse.json(
        { error: `Não foi possível salvar o agendamento: ${(bErr as { message?: string } | null)?.message || 'erro no banco de dados'}` },
        { status: 500 },
      );
    }
    insertedIds.push((booking as { id: string }).id);
  }
  // Nome do barbeiro que vai atender (para a confirmação mostrar com quem
  // ficou o horário, em vez de só "primeiro disponível").
  const { data: barberRow } = await serviceClient.from('barbers').select('name').eq('id', barberId).single();
  return NextResponse.json(
    {
      ok: true,
      bookingId: insertedIds[0],
      bookingIds: insertedIds,
      services: services.map((s) => s.name),
      totalDuration,
      endTime,
      barberId,
      barberName: (barberRow as { name?: string } | null)?.name || null,
    },
    { status: 201 },
  );
}

/** GET do admin: lista agendamentos (com filtros). Exige login. */
export async function GET(req: Request) {
  const admin = await requireAdmin(req);
  if (!admin) return NextResponse.json({ error: 'Não autorizado. Faça login no painel admin.' }, { status: 401 });
  const { searchParams } = new URL(req.url);
  const date = searchParams.get('date') || '';
  const q = (searchParams.get('q') || '').trim();
  const status = searchParams.get('status') || '';
  let query = admin.from('bookings').select('*').order('booking_date', { ascending: true }).order('start_time', { ascending: true }).limit(500);
  if (date) query = query.eq('booking_date', date);
  if (status) query = query.eq('status', status);
  if (q) query = query.ilike('client_name', `%${q}%`);
  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const { data: barbers } = await admin.from('barbers').select('id, name');
  const names: Record<string, string> = {};
  for (const b of barbers || []) names[(b as { id: string }).id] = (b as { name: string }).name;
  const rows = (data || []).map((b: Record<string, unknown>) => ({
    ...b,
    barber_name: names[String(b.barber_id)] || '—',
  }));
  return NextResponse.json({ bookings: rows });
}
