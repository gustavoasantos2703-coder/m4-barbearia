import { NextResponse } from 'next/server';
import { getAvailability, getServiceClient } from '@/lib/server';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const date = searchParams.get('date') || '';
  const barberId = searchParams.get('barberId') || 'any';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return NextResponse.json({ error: 'Data inválida.' }, { status: 400 });
  }
  // Duração total pedida, em minutos (soma dos serviços). Padrão: 45.
  // Pode ser menor que 45 (ex.: corte 25 + sobrancelha 10 = 35 min).
  const rawDuration = Number(searchParams.get('durationMin') || 45);
  const durationMin = Number.isFinite(rawDuration) ? Math.min(480, Math.max(1, rawDuration)) : 45;
  const client = getServiceClient();
  if (!client) {
    return NextResponse.json(
      { error: 'Agendamento indisponível: falta configurar a chave SUPABASE_SERVICE_ROLE_KEY no servidor (Vercel).' },
      { status: 503 },
    );
  }
  const result = await getAvailability(client, date, barberId, durationMin);
  return NextResponse.json(result);
}
