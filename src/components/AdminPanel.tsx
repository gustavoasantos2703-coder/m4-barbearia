'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import type { Barber, Block, Booking, Service, Settings } from '@/lib/types';
import { formatBRL, formatDateBR, formatTime, todayISO } from '@/lib/slots';

type Tab = 'dashboard' | 'bookings' | 'barbers' | 'services' | 'blocks' | 'settings';

const STATUS_LABEL: Record<string, string> = { pending: 'Pendente', confirmed: 'Confirmado', cancelled: 'Cancelado' };

const NAV: [Tab, string, string][] = [
  ['dashboard', '📊', 'Visão geral'],
  ['bookings', '📅', 'Agendamentos'],
  ['barbers', '💈', 'Barbeiros'],
  ['services', '✂️', 'Serviços'],
  ['blocks', '🚫', 'Bloqueios'],
  ['settings', '⚙️', 'Ajustes'],
];

function addDays(iso: string, days: number) {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export default function AdminPanel({ token, onLogout, onExpired }: { token: string; onLogout: () => void; onExpired: () => void }) {
  const [tab, setTab] = useState<Tab>('dashboard');
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [barbers, setBarbers] = useState<Barber[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [settings, setSettings] = useState<Settings>({ whatsapp_number: '', sunday_open: false, hero_image_url: '', instagram_handle: 'gs.sites079', address: '' });
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // Filtros de agendamentos
  const [filterDate, setFilterDate] = useState(todayISO());
  const [filterQ, setFilterQ] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [openReschedule, setOpenReschedule] = useState<string | null>(null);

  // Formulários
  const [newBarber, setNewBarber] = useState({ name: '', specialty: '' });
  const [newService, setNewService] = useState({ name: '', description: '', price: '', duration: '45' });
  const [blockForm, setBlockForm] = useState({ barber_id: '', block_date: todayISO(), whole_day: true, start_time: '08:00', reason: '' });
  const [reschedule, setReschedule] = useState<Record<string, { date: string; time: string; barber: string }>>({});

  const headers = useMemo(() => ({ Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }), [token]);

  const api = useCallback(
    async (path: string, init?: RequestInit) => {
      const r = await fetch(path, { ...init, headers: { ...headers, ...(init?.headers || {}) } });
      if (r.status === 401) { onExpired(); throw new Error('Sessão expirada. Entre novamente.'); }
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'Erro na operação.');
      return j;
    },
    [headers, onExpired],
  );

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [b, bb, s, bl, st] = await Promise.all([
        api('/api/bookings?limit=500'),
        api('/api/admin/barbers'),
        api('/api/admin/services'),
        api('/api/admin/blocks'),
        api('/api/admin/settings'),
      ]);
      setBookings((b.bookings || []) as Booking[]);
      setBarbers((bb.barbers || []) as Barber[]);
      setServices((s.services || []) as Service[]);
      setBlocks((bl.blocks || []) as Block[]);
      setSettings(st as Settings);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao carregar o painel.');
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => { loadAll(); }, [loadAll]);

  const refreshBookings = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (filterDate) params.set('date', filterDate);
      if (filterQ) params.set('q', filterQ);
      if (filterStatus) params.set('status', filterStatus);
      const j = await api(`/api/bookings?${params.toString()}`);
      setBookings((j.bookings || []) as Booking[]);
    } catch (e) { setError(e instanceof Error ? e.message : 'Erro.'); }
  }, [api, filterDate, filterQ, filterStatus]);

  useEffect(() => { if (tab === 'bookings') refreshBookings(); }, [tab, filterDate, filterStatus]); // eslint-disable-line react-hooks/exhaustive-deps

  const today = todayISO();
  const priceOf = useCallback(
    (b: Booking) => services.find((s) => s.id === b.service_id)?.price ?? services.find((s) => s.name === b.service_name)?.price ?? null,
    [services],
  );

  const stats = useMemo(() => {
    const active = bookings.filter((b) => b.status !== 'cancelled');
    const todayList = active.filter((b) => b.booking_date === today).sort((a, b) => a.start_time.localeCompare(b.start_time));
    const weekEnd = addDays(today, 7);
    const upcoming = active.filter((b) => b.booking_date >= today).sort((a, b) => `${a.booking_date}${a.start_time}`.localeCompare(`${b.booking_date}${b.start_time}`));
    const revenue = (list: Booking[]) => list.reduce((sum, b) => sum + (priceOf(b) || 0), 0);
    return {
      todayList,
      todayCount: todayList.length,
      todayRevenue: revenue(todayList),
      weekCount: active.filter((b) => b.booking_date >= today && b.booking_date <= weekEnd).length,
      weekRevenue: revenue(active.filter((b) => b.booking_date >= today && b.booking_date <= weekEnd)),
      pending: bookings.filter((b) => b.status === 'pending' && b.booking_date >= today).length,
      clients: new Set(bookings.map((b) => b.client_id || b.client_name)).size,
      upcomingList: upcoming.filter((b) => b.booking_date > today).slice(0, 8),
    };
  }, [bookings, today, priceOf]);

  async function patchBooking(id: string, patch: Record<string, unknown>) {
    try {
      await api(`/api/admin/bookings/${id}`, { method: 'PATCH', body: JSON.stringify(patch) });
      setNotice('Agendamento atualizado.');
      setOpenReschedule(null);
      refreshBookings(); loadAll();
    } catch (e) { setError(e instanceof Error ? e.message : 'Erro.'); }
  }

  async function deleteBooking(id: string, label: string) {
    if (!confirm(`Excluir o agendamento de ${label}? Essa ação não pode ser desfeita.`)) return;
    try {
      await api(`/api/admin/bookings/${id}`, { method: 'DELETE' });
      setNotice('Agendamento excluído.');
      refreshBookings(); loadAll();
    } catch (e) { setError(e instanceof Error ? e.message : 'Erro.'); }
  }

  async function uploadPhoto(kind: 'barber' | 'hero', barberId: string, file: File) {
    const form = new FormData();
    form.append('file', file);
    form.append('kind', kind);
    form.append('barberId', barberId);
    const r = await fetch('/api/admin/upload', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'Falha no upload.');
    return j.url as string;
  }

  async function saveSettings(patch: Partial<Settings>) {
    try {
      const j = await api('/api/admin/settings', { method: 'POST', body: JSON.stringify(patch) });
      setSettings(j as Settings);
      setNotice('Ajustes salvos.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Erro.'); }
  }

  const barberName = (id: string | null) => barbers.find((b) => b.id === id)?.name || '—';
  const tabTitle = NAV.find(([t]) => t === tab)?.[2] || '';

  function bookingCard(b: Booking, showDate: boolean) {
    const rs = reschedule[b.id] || { date: b.booking_date, time: formatTime(b.start_time), barber: b.barber_id || '' };
    const price = priceOf(b);
    return (
      <div className={`adm-booking ${b.status === 'cancelled' ? 'is-cancelled' : ''}`} key={b.id}>
        <div className="adm-time">
          <b>{formatTime(b.start_time)}</b>
          {showDate && <span>{formatDateBR(b.booking_date)}</span>}
        </div>
        <div className="adm-booking-main">
          <div className="adm-booking-top">
            <b>{b.client_name || 'Cliente'}</b>
            <span className={`status ${b.status}`}>{STATUS_LABEL[b.status] || b.status}</span>
          </div>
          <p>{b.service_name || 'Serviço'} · com {barberName(b.barber_id)}{price != null ? ` · ${formatBRL(price)}` : ''}</p>
          <div className="rowbtns">
            {b.status !== 'confirmed' && <button className="btn small" onClick={() => patchBooking(b.id, { status: 'confirmed' })}>Confirmar</button>}
            {b.status !== 'cancelled' && <button className="btn ghost small" onClick={() => patchBooking(b.id, { status: 'cancelled' })}>Cancelar</button>}
            <button className="btn ghost small" onClick={() => setOpenReschedule(openReschedule === b.id ? null : b.id)}>Remarcar</button>
            <button className="btn danger small" onClick={() => deleteBooking(b.id, `${b.client_name} — ${formatDateBR(b.booking_date)} ${formatTime(b.start_time)}`)}>Excluir</button>
          </div>
          {openReschedule === b.id && (
            <div className="adm-reschedule">
              <label>Barbeiro
                <select value={rs.barber} onChange={(e) => setReschedule({ ...reschedule, [b.id]: { ...rs, barber: e.target.value } })}>
                  {barbers.map((bb) => (<option key={bb.id} value={bb.id}>{bb.name}</option>))}
                </select>
              </label>
              <label>Data
                <input type="date" value={rs.date} onChange={(e) => setReschedule({ ...reschedule, [b.id]: { ...rs, date: e.target.value } })} />
              </label>
              <label>Hora
                <input type="time" value={rs.time} step={2700} onChange={(e) => setReschedule({ ...reschedule, [b.id]: { ...rs, time: e.target.value } })} />
              </label>
              <button className="btn small" onClick={() => patchBooking(b.id, { booking_date: rs.date, start_time: rs.time, barber_id: rs.barber })}>Salvar remarcação</button>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="adm-shell">
      <aside className="adm-side">
        <div className="adm-brand">
          <Image src="/logo.png" alt="Sua Barbearia" width={46} height={46} />
          <div>
            <b>Sua Barbearia</b>
            <span>Painel do administrador</span>
          </div>
        </div>
        <nav className="adm-nav">
          {NAV.map(([t, icon, label]) => (
            <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>
              <span aria-hidden>{icon}</span> {label}
              {t === 'bookings' && stats.todayCount > 0 && <em>{stats.todayCount}</em>}
            </button>
          ))}
        </nav>
        <div className="adm-side-foot">
          <a className="btn ghost small" href="/">Ver site</a>
          <button className="btn ghost small" onClick={onLogout}>Sair</button>
        </div>
      </aside>

      <main className="adm-main">
        <h1 className="adm-title">{tabTitle}</h1>
        {error && <div className="msg err">{error} <button className="btn ghost small" onClick={() => setError(null)}>Fechar</button></div>}
        {notice && <div className="msg ok">{notice} <button className="btn ghost small" onClick={() => setNotice(null)}>Fechar</button></div>}
        {loading && <p className="sub">Carregando dados…</p>}

        {tab === 'dashboard' && !loading && (
          <>
            <p className="adm-date">Hoje é {formatDateBR(today)} · {stats.todayCount} atendimento(s) na agenda</p>
            <div className="kpis">
              <div className="kpi"><span>📅 Atendimentos hoje</span><b>{stats.todayCount}</b></div>
              <div className="kpi"><span>💰 Faturamento de hoje*</span><b>{formatBRL(stats.todayRevenue)}</b></div>
              <div className="kpi"><span>🗓️ Próximos 7 dias</span><b>{stats.weekCount}</b><small>{formatBRL(stats.weekRevenue)} estimados</small></div>
              <div className="kpi"><span>⏳ Aguardando confirmação</span><b>{stats.pending}</b></div>
              <div className="kpi"><span>👥 Clientes cadastrados</span><b>{stats.clients}</b></div>
            </div>

            <section className="adm-section">
              <h2>Agenda de hoje</h2>
              {stats.todayList.length === 0 && <p className="sub">Nenhum atendimento hoje. Dia livre — ou bora divulgar o link de agendamento? 💈</p>}
              <div className="adm-list">{stats.todayList.map((b) => bookingCard(b, false))}</div>
            </section>

            <section className="adm-section">
              <h2>Próximos atendimentos</h2>
              {stats.upcomingList.length === 0 && <p className="sub">Nenhum atendimento futuro agendado.</p>}
              <div className="adm-list">{stats.upcomingList.map((b) => bookingCard(b, true))}</div>
            </section>
            <p className="sub">* Faturamento estimado pelos preços dos serviços agendados.</p>
          </>
        )}

        {tab === 'bookings' && (
          <>
            <div className="adm-filters">
              <div className="chips">
                <button className={`chip ${filterDate === today ? 'sel' : ''}`} onClick={() => setFilterDate(today)}>Hoje</button>
                <button className={`chip ${filterDate === addDays(today, 1) ? 'sel' : ''}`} onClick={() => setFilterDate(addDays(today, 1))}>Amanhã</button>
                <button className={`chip ${filterDate === '' ? 'sel' : ''}`} onClick={() => setFilterDate('')}>Todos os dias</button>
              </div>
              <div className="toolbar" style={{ marginBottom: 0 }}>
                <input type="date" value={filterDate} onChange={(e) => setFilterDate(e.target.value)} />
                <input placeholder="Pesquisar cliente…" value={filterQ} onChange={(e) => setFilterQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') refreshBookings(); }} />
                <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
                  <option value="">Todos os status</option>
                  <option value="pending">Pendente</option>
                  <option value="confirmed">Confirmado</option>
                  <option value="cancelled">Cancelado</option>
                </select>
                <button className="btn small" onClick={refreshBookings}>Buscar</button>
              </div>
            </div>
            <div className="adm-list">
              {bookings.map((b) => bookingCard(b, true))}
              {bookings.length === 0 && <p className="sub">Nenhum agendamento encontrado para esse filtro.</p>}
            </div>
          </>
        )}

        {tab === 'barbers' && (
          <>
            <p className="sub">Edite nome e especialidade direto nos campos — salva sozinho ao sair do campo.</p>
            <div className="grid">
              {barbers.map((b) => (
                <div className={`card adm-card ${b.active ? '' : 'is-off'}`} key={b.id}>
                  <div className="adm-card-head">
                    {b.photo_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img className="barber-photo" src={b.photo_url} alt={b.name} />
                    ) : (
                      <div className="barber-initials">{b.name.slice(0, 1)}</div>
                    )}
                    <span className={`status ${b.active ? 'confirmed' : 'cancelled'}`}>{b.active ? 'Ativo no site' : 'Oculto do site'}</span>
                  </div>
                  <label className="adm-label">Nome
                    <input defaultValue={b.name} onBlur={(e) => { if (e.target.value.trim() && e.target.value !== b.name) api(`/api/admin/barbers/${b.id}`, { method: 'PATCH', body: JSON.stringify({ name: e.target.value.trim() }) }).then(() => { setNotice('Barbeiro atualizado.'); loadAll(); }); }} />
                  </label>
                  <label className="adm-label">Especialidade
                    <input defaultValue={b.specialty || ''} placeholder="Ex.: degradê e navalhado" onBlur={(e) => { if (e.target.value !== (b.specialty || '')) api(`/api/admin/barbers/${b.id}`, { method: 'PATCH', body: JSON.stringify({ specialty: e.target.value }) }).then(() => { setNotice('Barbeiro atualizado.'); loadAll(); }); }} />
                  </label>
                  <label className="adm-label">Foto do profissional (JPG/PNG/WebP, até 5 MB)
                    <input type="file" accept="image/jpeg,image/png,image/webp" onChange={async (e) => {
                      const f = e.target.files?.[0]; if (!f) return;
                      try { await uploadPhoto('barber', b.id, f); setNotice('Foto atualizada.'); loadAll(); } catch (err) { setError(err instanceof Error ? err.message : 'Erro no upload.'); }
                    }} />
                  </label>
                  <div className="rowbtns">
                    <button className="btn ghost small" onClick={async () => { await api(`/api/admin/barbers/${b.id}`, { method: 'PATCH', body: JSON.stringify({ active: !b.active }) }); loadAll(); }}>
                      {b.active ? 'Ocultar do site' : 'Mostrar no site'}
                    </button>
                    {b.photo_url && <button className="btn ghost small" onClick={async () => { await api(`/api/admin/barbers/${b.id}`, { method: 'PATCH', body: JSON.stringify({ photo_url: '' }) }); loadAll(); }}>Voltar à foto padrão</button>}
                  </div>
                </div>
              ))}
            </div>
            <section className="adm-section">
              <h2>Cadastrar barbeiro</h2>
              <div className="toolbar">
                <input placeholder="Nome" value={newBarber.name} onChange={(e) => setNewBarber({ ...newBarber, name: e.target.value })} />
                <input placeholder="Especialidade" value={newBarber.specialty} onChange={(e) => setNewBarber({ ...newBarber, specialty: e.target.value })} />
                <button className="btn small" onClick={async () => {
                  try { await api('/api/admin/barbers', { method: 'POST', body: JSON.stringify(newBarber) }); setNewBarber({ name: '', specialty: '' }); setNotice('Barbeiro cadastrado.'); loadAll(); } catch (e) { setError(e instanceof Error ? e.message : 'Erro.'); }
                }}>Cadastrar</button>
              </div>
            </section>
          </>
        )}

        {tab === 'services' && (
          <>
            <p className="sub">Edite direto nos campos — salva sozinho ao sair do campo. Preço em branco aparece como “A definir” no site.</p>
            <div className="adm-list">
              {services.map((s) => (
                <div className={`adm-service ${s.active ? '' : 'is-off'}`} key={`${s.id}-${s.price}-${s.duration_min}-${s.active}-${s.name}`}>
                  <div className="adm-service-main">
                    <label className="adm-label">Serviço
                      <input defaultValue={s.name} onBlur={(e) => { if (e.target.value.trim() !== s.name) api(`/api/admin/services/${s.id}`, { method: 'PATCH', body: JSON.stringify({ name: e.target.value.trim() }) }).then(() => { setNotice('Serviço atualizado.'); loadAll(); }).catch((err) => setError(err instanceof Error ? err.message : 'Erro ao salvar.')); }} />
                    </label>
                    <label className="adm-label">Descrição
                      <input defaultValue={s.description || ''} placeholder="Ex.: corte na tesoura e máquina, com acabamento" onBlur={(e) => { if (e.target.value !== (s.description || '')) api(`/api/admin/services/${s.id}`, { method: 'PATCH', body: JSON.stringify({ description: e.target.value }) }).then(() => { setNotice('Serviço atualizado.'); loadAll(); }).catch((err) => setError(err instanceof Error ? err.message : 'Erro ao salvar.')); }} />
                    </label>
                  </div>
                  <div className="adm-service-nums">
                    <label className="adm-label">Preço (R$)
                      <input type="text" inputMode="decimal" defaultValue={s.price ?? ''} placeholder="A definir" onBlur={(e) => { const raw = e.target.value.replace(',', '.').trim(); const v = raw === '' ? null : Number(raw); if (v !== null && !Number.isFinite(v)) { setError('Preço inválido. Use só números, ex.: 35 ou 35,50.'); loadAll(); return; } if (v !== s.price) api(`/api/admin/services/${s.id}`, { method: 'PATCH', body: JSON.stringify({ price: v }) }).then(() => { setNotice('Preço salvo.'); loadAll(); }).catch((err) => { setError(err instanceof Error ? err.message : 'Erro ao salvar o preço.'); loadAll(); }); }} />
                    </label>
                    <label className="adm-label">Duração (min)
                      <input type="number" min={1} step={1} defaultValue={s.duration_min || 45} onBlur={(e) => { const v = Number(e.target.value); if (Number.isFinite(v) && v > 0 && v !== (s.duration_min || 45)) api(`/api/admin/services/${s.id}`, { method: 'PATCH', body: JSON.stringify({ duration_min: v }) }).then(() => { setNotice('Duração salva.'); loadAll(); }).catch((err) => setError(err instanceof Error ? err.message : 'Erro ao salvar.')); }} />
                    </label>
                  </div>
                  <div className="rowbtns adm-service-actions">
                    <button className="btn ghost small" onClick={async () => { await api(`/api/admin/services/${s.id}`, { method: 'PATCH', body: JSON.stringify({ active: !s.active }) }); loadAll(); }}>{s.active ? 'Ativo no site' : 'Oculto do site'}</button>
                    <button className="btn danger small" onClick={async () => { if (confirm(`Excluir o serviço ${s.name}?`)) { await api(`/api/admin/services/${s.id}`, { method: 'DELETE' }); loadAll(); } }}>Excluir</button>
                  </div>
                </div>
              ))}
            </div>
            <section className="adm-section">
              <h2>Cadastrar serviço</h2>
              <div className="toolbar">
                <input placeholder="Nome" value={newService.name} onChange={(e) => setNewService({ ...newService, name: e.target.value })} />
                <input placeholder="Descrição" value={newService.description} onChange={(e) => setNewService({ ...newService, description: e.target.value })} />
                <input type="text" inputMode="decimal" placeholder="Preço (R$)" value={newService.price} onChange={(e) => setNewService({ ...newService, price: e.target.value })} style={{ width: 120 }} />
                <input type="number" min={1} placeholder="Min" value={newService.duration} onChange={(e) => setNewService({ ...newService, duration: e.target.value })} style={{ width: 80 }} />
                <button className="btn small" onClick={async () => {
                  try {
                    const price = newService.price.trim() === '' ? null : Number(newService.price.replace(',', '.'));
                    await api('/api/admin/services', { method: 'POST', body: JSON.stringify({ name: newService.name, description: newService.description, price, duration_min: Number(newService.duration) || 45 }) });
                    setNewService({ name: '', description: '', price: '', duration: '45' }); setNotice('Serviço cadastrado.'); loadAll();
                  } catch (e) { setError(e instanceof Error ? e.message : 'Erro.'); }
                }}>Cadastrar</button>
              </div>
            </section>
          </>
        )}

        {tab === 'blocks' && (
          <>
            <p className="sub">Feche um dia inteiro (folga, feriado) ou bloqueie um horário específico, para um barbeiro ou para todos. O que estiver bloqueado some da agenda do site.</p>
            <section className="adm-section">
              <h2>Novo bloqueio</h2>
              <div className="toolbar">
                <select value={blockForm.barber_id} onChange={(e) => setBlockForm({ ...blockForm, barber_id: e.target.value })}>
                  <option value="">Todos os barbeiros</option>
                  {barbers.map((b) => (<option key={b.id} value={b.id}>{b.name}</option>))}
                </select>
                <input type="date" value={blockForm.block_date} onChange={(e) => setBlockForm({ ...blockForm, block_date: e.target.value })} />
                <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 14 }}>
                  <input type="checkbox" checked={blockForm.whole_day} onChange={(e) => setBlockForm({ ...blockForm, whole_day: e.target.checked })} /> Fechar o dia inteiro
                </label>
                {!blockForm.whole_day && <input type="time" value={blockForm.start_time} step={2700} onChange={(e) => setBlockForm({ ...blockForm, start_time: e.target.value })} />}
                <input placeholder="Motivo (opcional)" value={blockForm.reason} onChange={(e) => setBlockForm({ ...blockForm, reason: e.target.value })} />
                <button className="btn small" onClick={async () => {
                  try { await api('/api/admin/blocks', { method: 'POST', body: JSON.stringify(blockForm) }); setNotice(blockForm.whole_day ? 'Dia fechado.' : 'Horário bloqueado.'); loadAll(); } catch (e) { setError(e instanceof Error ? e.message : 'Erro.'); }
                }}>{blockForm.whole_day ? 'Fechar dia' : 'Bloquear horário'}</button>
              </div>
            </section>
            <section className="adm-section">
              <h2>Bloqueios ativos</h2>
              <div className="adm-list">
                {blocks.map((bl) => (
                  <div className="adm-booking" key={bl.id}>
                    <div className="adm-time"><b>{bl.start_time ? formatTime(bl.start_time) : 'Dia inteiro'}</b><span>{formatDateBR(bl.block_date)}</span></div>
                    <div className="adm-booking-main">
                      <b>{bl.barber_id ? barberName(bl.barber_id) : 'Todos os barbeiros'}</b>
                      <p>{bl.reason || 'Sem motivo informado'}</p>
                      <div className="rowbtns">
                        <button className="btn ghost small" onClick={async () => { await api(`/api/admin/blocks?id=${bl.id}`, { method: 'DELETE' }); setNotice('Bloqueio removido.'); loadAll(); }}>Desbloquear</button>
                      </div>
                    </div>
                  </div>
                ))}
                {blocks.length === 0 && <p className="sub">Nenhum bloqueio ativo.</p>}
              </div>
            </section>
          </>
        )}

        {tab === 'settings' && (
          <div className="adm-settings">
            <section className="adm-section">
              <h2>📱 WhatsApp</h2>
              <p className="sub">Número do botão de contato do site (só números, com DDD e código do país, ex.: 5579999999999).</p>
              <div className="toolbar">
                <input placeholder="5579999999999" value={settings.whatsapp_number} onChange={(e) => setSettings({ ...settings, whatsapp_number: e.target.value })} style={{ width: 260 }} />
                <button className="btn small" onClick={() => saveSettings({ whatsapp_number: settings.whatsapp_number })}>Salvar WhatsApp</button>
              </div>
            </section>

            <section className="adm-section">
              <h2>📸 Instagram</h2>
              <p className="sub">Perfil do botão do Instagram no site (só o nome, sem @, ex.: gs.sites079).</p>
              <div className="toolbar">
                <input placeholder="gs.sites079" value={settings.instagram_handle} onChange={(e) => setSettings({ ...settings, instagram_handle: e.target.value.replace(/^@/, '') })} style={{ width: 260 }} />
                <button className="btn small" onClick={() => saveSettings({ instagram_handle: settings.instagram_handle })}>Salvar Instagram</button>
              </div>
            </section>

            <section className="adm-section">
              <h2>📍 Endereço</h2>
              <p className="sub">Aparece na seção Contato, com mapa e botão “como chegar”. Deixe vazio para esconder o mapa.</p>
              <div className="toolbar">
                <input placeholder="Rua Exemplo, 123 - Bairro, Cidade - UF" value={settings.address} onChange={(e) => setSettings({ ...settings, address: e.target.value })} style={{ width: 420, maxWidth: '100%' }} />
                <button className="btn small" onClick={() => saveSettings({ address: settings.address })}>Salvar endereço</button>
              </div>
            </section>

            <section className="adm-section">
              <h2>🗓️ Funcionamento aos domingos</h2>
              <label className="adm-switch">
                <input type="checkbox" checked={settings.sunday_open} onChange={(e) => { const v = e.target.checked; setSettings({ ...settings, sunday_open: v }); saveSettings({ sunday_open: v }); }} />
                Liberar agendamento aos domingos (08h às 22h)
              </label>
              <p className="sub">Desligado, o domingo fica fechado. Ligado, o site mostra domingo aberto e aceita agendamentos.</p>
            </section>

            <section className="adm-section">
              <h2>🖼️ Foto de fundo do site</h2>
              <p className="sub">Foto atrás do logotipo no topo da página (JPG/PNG/WebP, até 5 MB).</p>
              {settings.hero_image_url && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={settings.hero_image_url} alt="Foto de fundo atual" style={{ maxWidth: 480, width: '100%', borderRadius: 12, marginBottom: 10 }} />
              )}
              <div className="toolbar">
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={async (e) => {
                  const f = e.target.files?.[0]; if (!f) return;
                  try { const url = await uploadPhoto('hero', '', f); setSettings({ ...settings, hero_image_url: url }); setNotice('Foto de fundo atualizada.'); } catch (err) { setError(err instanceof Error ? err.message : 'Erro no upload.'); }
                }} />
                {settings.hero_image_url && <button className="btn ghost small" onClick={() => { setSettings({ ...settings, hero_image_url: '' }); saveSettings({ hero_image_url: '' }); }}>Remover (voltar ao padrão)</button>}
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
