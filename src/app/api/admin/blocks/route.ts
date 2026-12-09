import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/server';

export async function GET(req: Request) {
  const admin = await requireAdmin(req);
  if (!admin) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  const { data, error } = await admin
    .from('blocks')
    .select('*')
    .order('block_date', { ascending: true })
    .order('start_time', { ascending: true })
    .limit(500);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ blocks: data });
}

export async function POST(req: Request) {
  const admin = await requireAdmin(req);
  if (!admin) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const date = String(body.block_date || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return NextResponse.json({ error: 'Data inválida.' }, { status: 400 });
  const wholeDay = body.whole_day === true;
  const start = wholeDay ? null : String(body.start_time || '').slice(0, 5);
  if (!wholeDay && !/^\d{2}:\d{2}$/.test(start || '')) {
    return NextResponse.json({ error: 'Informe o horário ou marque "dia inteiro".' }, { status: 400 });
  }
  const { data, error } = await admin
    .from('blocks')
    .insert({
      barber_id: body.barber_id ? String(body.barber_id) : null,
      block_date: date,
      start_time: start ? `${start}:00` : null,
      reason: String(body.reason || '') || null,
    })
    .select('*')
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ block: data }, { status: 201 });
}

export async function DELETE(req: Request) {
  const admin = await requireAdmin(req);
  if (!admin) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  const { searchParams } = new URL(req.url);
  const id = searchParams.get('id') || '';
  if (!id) return NextResponse.json({ error: 'Informe o bloqueio.' }, { status: 400 });
  const { error } = await admin.from('blocks').delete().eq('id', id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
