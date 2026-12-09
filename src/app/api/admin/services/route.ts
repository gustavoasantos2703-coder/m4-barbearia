import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/server';

export async function GET(req: Request) {
  const admin = await requireAdmin(req);
  if (!admin) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  const { data, error } = await admin.from('services').select('*').order('sort_order', { ascending: true });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ services: data });
}

export async function POST(req: Request) {
  const admin = await requireAdmin(req);
  if (!admin) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const name = String(body.name || '').trim();
  if (!name) return NextResponse.json({ error: 'Informe o nome do serviço.' }, { status: 400 });
  const price = body.price === null || body.price === '' || body.price === undefined ? null : Number(body.price);
  const { data, error } = await admin
    .from('services')
    .insert({
      name,
      description: String(body.description || '') || null,
      price: Number.isFinite(price) ? price : null,
      duration_min: Number(body.duration_min) || 45,
      active: body.active !== false,
      sort_order: Number(body.sort_order) || 99,
    })
    .select('*')
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ service: data }, { status: 201 });
}
