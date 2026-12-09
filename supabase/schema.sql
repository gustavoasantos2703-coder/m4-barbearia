-- ============================================================================
-- M4 BARBEARIA — SQL do Supabase
-- Como usar: abra o painel do Supabase > SQL Editor > New query, cole este
-- arquivo inteiro e clique em RUN. Pode rodar mais de uma vez: ele só cria
-- o que ainda não existe e NÃO apaga nenhum dado (barbeiros, serviços e
-- agendamentos atuais continuam lá).
--
-- O que este SQL faz:
--   1. Adiciona a coluna de foto aos barbeiros (photo_url).
--   2. Cria a tabela de bloqueios (blocks) e de configurações (settings).
--   3. Cria um índice que IMPEDE dois agendamentos do mesmo barbeiro no
--      mesmo dia e horário (mesmo que dois clientes cliquem ao mesmo tempo).
--   4. Cria o armazenamento de fotos (bucket "m4-photos", público p/ leitura).
--   5. Libera a LEITURA das configurações para o site (WhatsApp, domingo,
--      foto de fundo). Agendamentos e clientes continuam PROTEGIDOS: só o
--      servidor do site (com a chave service_role) lê e grava neles.
-- ============================================================================

-- 1) Foto do barbeiro (a tabela barbers já existe; só falta essa coluna)
alter table public.barbers
  add column if not exists photo_url text;

-- 2) Tabela de bloqueios de horários / dias
create table if not exists public.blocks (
  id uuid primary key default gen_random_uuid(),
  barber_id uuid references public.barbers(id) on delete cascade,
  block_date date not null,
  start_time time,               -- null = dia inteiro fechado
  reason text,
  created_at timestamptz not null default now()
);
comment on column public.blocks.barber_id is 'null = bloqueio para todos os barbeiros';

-- 3) Tabela de configurações do site (chave/valor)
create table if not exists public.settings (
  key text primary key,
  value text not null default ''
);
insert into public.settings (key, value) values
  ('whatsapp_number', ''),
  ('sunday_open', 'false'),
  ('hero_image_url', '')
on conflict (key) do nothing;

-- 4) Impede agendamento duplicado no banco (barbeiro + data + horário)
create unique index if not exists bookings_no_double
  on public.bookings (barber_id, booking_date, start_time)
  where status <> 'cancelled';

-- 5) Permissões de leitura das configurações (o site precisa ler WhatsApp,
--    domingo aberto/fechado e foto de fundo sem login)
alter table public.settings enable row level security;
do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'settings' and policyname = 'settings_public_read') then
    create policy settings_public_read on public.settings
      for select to anon, authenticated using (true);
  end if;
end $$;

-- Bloqueios: sem acesso anônimo (só o servidor/admin gerencia)
alter table public.blocks enable row level security;

-- 6) Armazenamento de fotos (bucket público para leitura)
insert into storage.buckets (id, name, public)
values ('m4-photos', 'm4-photos', true)
on conflict (id) do nothing;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'm4_photos_public_read') then
    create policy m4_photos_public_read on storage.objects
      for select to anon, authenticated using (bucket_id = 'm4-photos');
  end if;
end $$;

-- ============================================================================
-- AGENDAMENTO DE TESTE DO GUSTAVO (03/12/2026, 20h45, barbeiro Marcos)
-- Não é apagado automaticamente por este arquivo. Depois que o site novo
-- estiver no ar, apague pelo painel: /admin > Agendamentos > pesquise
-- "Gustavo" > Excluir somente aquele agendamento.
-- Se preferir apagar por SQL, rode APENAS estas linhas (uma vez):
--
-- delete from public.bookings
--  where client_name = 'Gustavo'
--    and booking_date = '2026-12-03'
--    and start_time = '20:45:00'
--    and barber_id = 'f1503d4a-5da6-4210-83bd-eefd75be90f7';
-- ============================================================================
