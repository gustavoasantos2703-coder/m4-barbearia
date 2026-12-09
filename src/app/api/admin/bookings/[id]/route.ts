import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/server';

// PATCH: confirmar/cancelar, remarcar (data/hora) ou trocar o barbeiro.
export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const admin = await requireAdmin(req);
  if (!admin) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const patch: Record<string, unknown> = {};
  if (typeof body.status === 'string' && ['pending', 'confirmed', 'cancelled'].includes(body.status)) patch.status = body.status;
  if (typeof body.barber_id === 'string' && body.barber_id) patch.barber_id = body.barber_id;
  if (typeof body.booking_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.booking_date)) patch.booking_date = body.booking_date;
  if (typeof body.start_time === 'string' && /^\d{2}:\d{2}/.test(body.start_time)) {
    patch.start_time = body.start_time.length === 5 ? `${body.start_time}:00` : body.start_time;
  }
  if (Object.keys(patch).length === 0) return NextResponse.json({ error: 'Nada para alterar.' }, { status: 400 });
  // Se mudou data/hora/barbeiro, verifica conflito (exceto cancelados e ele mesmo).
  if (patch.booking_date || patch.start_time || patch.barber_id) {
    const { data: cur } = await admin.from('bookings').select('*').eq('id', params.id).single();
    if (!cur) return NextResponse.json({ error: 'Agendamento não encontrado.' }, { status: 404 });
    const c = cur as { barber_id: string; booking_date: string; start_time: string };
    const barberId = String(patch.barber_id ?? c.barber_id);
    const date = String(patch.booking_date ?? c.booking_date);
    const time = String(patch.start_time ?? c.start_time).slice(0, 5);
    const { data: clash } = await admin
      .from('bookings')
      .select('id')
      .eq('barber_id', barberId)
      .eq('booking_date', date)
      .eq('start_time', `${time}:00`)
      .neq('status', 'cancelled')
      .neq('id', params.id)
      .limit(1);
    if (clash && clash.length > 0) {
      return NextResponse.json({ error: 'Conflito: esse barbeiro já tem um agendamento nesse dia e horário.' }, { status: 409 });
    }
  }
  const { error } = await admin.from('bookings').update(patch).eq('id', params.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

// DELETE: exclui o agendamento (ex.: o teste do Gustavo).
export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  const admin = await requireAdmin(req);
  if (!admin) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  const { error } = await admin.from('bookings').delete().eq('id', params.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
