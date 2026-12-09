import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/server';

export async function GET(req: Request) {
  const admin = await requireAdmin(req);
  if (!admin) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  const { data, error } = await admin.from('barbers').select('*').order('sort_order', { ascending: true });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ barbers: data });
}

export async function POST(req: Request) {
  const admin = await requireAdmin(req);
  if (!admin) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const name = String(body.name || '').trim();
  if (!name) return NextResponse.json({ error: 'Informe o nome do barbeiro.' }, { status: 400 });
  const { data, error } = await admin
    .from('barbers')
    .insert({
      name,
      specialty: String(body.specialty || '') || null,
      photo_url: String(body.photo_url || '') || null,
      active: body.active !== false,
      sort_order: Number(body.sort_order) || 99,
    })
    .select('*')
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ barber: data }, { status: 201 });
}
