import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/server';

const BUCKET = 'm4-photos';
const MAX_MB = 5;

/** Upload de foto (barbeiro ou capa do site) para o Supabase Storage.
 *  Recebe multipart/form-data: file, kind ('barber' | 'hero'), barberId. */
export async function POST(req: Request) {
  const admin = await requireAdmin(req);
  if (!admin) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  const form = await req.formData().catch(() => null);
  const file = form?.get('file') as File | null;
  const kind = String(form?.get('kind') || 'barber');
  const barberId = String(form?.get('barberId') || '');
  if (!file || file.size === 0) return NextResponse.json({ error: 'Escolha uma imagem.' }, { status: 400 });
  if (file.size > MAX_MB * 1024 * 1024) return NextResponse.json({ error: 'A imagem deve ter no máximo 5 MB.' }, { status: 400 });
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
    return NextResponse.json({ error: 'Envie uma imagem JPG, PNG ou WebP.' }, { status: 400 });
  }
  // Cria o bucket na primeira vez, se ainda não existir.
  const { data: buckets } = await admin.storage.listBuckets();
  if (!(buckets || []).some((b) => b.name === BUCKET)) {
    const { error } = await admin.storage.createBucket(BUCKET, { public: true });
    if (error) return NextResponse.json({ error: `Não consegui criar o armazenamento de fotos: ${error.message}` }, { status: 500 });
  }
  const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
  const path = kind === 'hero' ? `hero/hero-${Date.now()}.${ext}` : `barbers/${barberId || 'novo'}-${Date.now()}.${ext}`;
  const { error: upErr } = await admin.storage.from(BUCKET).upload(path, file, { upsert: true, contentType: file.type });
  if (upErr) return NextResponse.json({ error: `Falha no upload: ${upErr.message}` }, { status: 500 });
  const { data } = admin.storage.from(BUCKET).getPublicUrl(path);
  const publicUrl = data.publicUrl;
  if (kind === 'hero') {
    await admin.from('settings').upsert({ key: 'hero_image_url', value: publicUrl }, { onConflict: 'key' });
  } else if (barberId) {
    await admin.from('barbers').update({ photo_url: publicUrl }).eq('id', barberId);
  }
  return NextResponse.json({ ok: true, url: publicUrl });
}
