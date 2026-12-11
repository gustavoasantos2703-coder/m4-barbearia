import { NextResponse } from 'next/server';
import { readSettings, requireAdmin } from '@/lib/server';

export async function GET(req: Request) {
  const admin = await requireAdmin(req);
  if (!admin) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  return NextResponse.json(await readSettings(admin));
}

export async function POST(req: Request) {
  const admin = await requireAdmin(req);
  if (!admin) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const allowed = ['whatsapp_number', 'sunday_open', 'hero_image_url', 'instagram_handle', 'address'] as const;
  for (const key of allowed) {
    if (key in body) {
      const value = key === 'sunday_open' ? String(body[key] === true || body[key] === 'true') : String(body[key] ?? '');
      const { error } = await admin.from('settings').upsert({ key, value }, { onConflict: 'key' });
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    }
  }
  return NextResponse.json(await readSettings(admin));
}
