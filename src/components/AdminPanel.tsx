'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import type { Barber, Block, Booking, Service, Settings } from '@/lib/types';
import { formatBRL, formatDateBR, formatTime, todayISO } from '@/lib/slots';

type Tab = 'dashboard' | 'bookings' | 'barbers' | 'services' | 'blocks' | 'settings';

const STATUS_LABEL: Record<string, string> = { pending: 'Pendente', confirmed: 'Confirmado', cancelled: 'Cancelado' };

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

  // Formulários
  const [newBarber, setNewBarber] = useState({ name: '', specialty: '' });
  const [newService, setNewService] = useState({ name: '', description: '', price: '' });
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

  async function refreshBookings() {
    try {
      const params = new URLSearchParams();
      if (filterDate) params.set('date', filterDate);
      if (filterQ) params.set('q', filterQ);
      if (filterStatus) params.set('status', filterStatus);
      const j = await api(`/api/bookings?${params.toString()}`);
      setBookings((j.bookings || []) as Booking[]);
    } catch (e) { setError(e instanceof Error ? e.message : 'Erro.'); }
  }

  useEffect(() => { if (tab === 'bookings') refreshBookings(); }, [tab, filterDate, filterStatus]); // eslint-disable-line react-hooks/exhaustive-deps

  const today = todayISO();
  const kpis = useMemo(() => {
    const upcoming = bookings.filter((b) => b.booking_date >= today && b.status !== 'cancelled');
    const clients = new Set(bookings.map((b) => b.client_id || b.client_name));
    return {
      total: bookings.length,
      today: bookings.filter((b) => b.booking_date === today && b.status !== 'cancelled').length,
      upcoming: upcoming.length,
      cancelled: bookings.filter((b) => b.status === 'cancelled').length,
      clients: clients.size,
      upcomingList: upcoming.slice(0, 10),
    };
  }, [bookings, today]);

  async function patchBooking(id: string, patch: Record<string, unknown>) {
    try {
      await api(`/api/admin/bookings/${id}`, { method: 'PATCH', body: JSON.stringify(patch) });
      setNotice('Agendamento atualizado.');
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

  return (
    <div className="admin">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <h1 style={{ display: 'flex', alignItems: 'center', gap: 12, margin: 0 }}>
          <Image src="/logo.png" alt="Sua Barbearia" width={48} height={48} style={{ borderRadius: '50%' }} />
          Painel do administrador
        </h1>
        <span style={{ display: 'flex', gap: 8 }}>
          <a className="btn ghost small" href="/">Ver site</a>
          <button className="btn ghost small" onClick={onLogout}>Sair</button>
        </span>
      </div>

      {error && <div className="msg err">{error} <button className="btn ghost small" onClick={() => setError(null)}>Fechar</button></div>}
      {notice && <div className="msg ok">{notice} <button className="btn ghost small" onClick={() => setNotice(null)}>Fechar</button></div>}

      <div className="tabs">
        {([['dashboard', 'Dashboard'], ['bookings', 'Agendamentos'], ['barbers', 'Barbeiros'], ['services', 'Serviços'], ['blocks', 'Bloqueios'], ['settings', 'Ajustes']] as [Tab, string][]).map(([t, label]) => (
          <button key={t} className={`tab ${tab === t ? 'on' : ''}`} onClick={() => setTab(t)}>{label}</button>
        ))}
      </div>

      {loading && <p className="sub">Carregando dados…</p>}

      {tab === 'dashboard' && !loading && (
        <>
          <div className="kpis">
            <div className="kpi"><b>{kpis.total}</b><span>Total de agendamentos</span></div>
            <div className="kpi"><b>{kpis.today}</b><span>Agendamentos de hoje</span></div>
            <div className="kpi"><b>{kpis.upcoming}</b><span>Próximos atendimentos</span></div>
            <div className="kpi"><b>{kpis.cancelled}</b><span>Cancelamentos</span></div>
            <div className="kpi"><b>{kpis.clients}</b><span>Clientes</span></div>
          </div>
          <h3>Próximos atendimentos</h3>
          {kpis.upcomingList.length === 0 && <p className="sub">Nenhum atendimento próximo.</p>}
          <table className="tbl">
            <thead><tr><th>Cliente</th><th>Serviço</th><th>Barbeiro</th><th>Data</th><th>Hora</th><th>Status</th></tr></thead>
            <tbody>
              {kpis.upcomingList.map((b) => (
                <tr key={b.id}>
                  <td>{b.client_name}</td><td>{b.service_name}</td><td>{barberName(b.barber_id)}</td>
                  <td>{formatDateBR(b.booking_date)}</td><td>{formatTime(b.start_time)}</td>
                  <td><span className={`status ${b.status}`}>{STATUS_LABEL[b.status] || b.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {tab === 'bookings' && (
        <>
          <div className="toolbar">
            <input type="date" value={filterDate} onChange={(e) => setFilterDate(e.target.value)} />
            <input placeholder="Pesquisar cliente…" value={filterQ} onChange={(e) => setFilterQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') refreshBookings(); }} />
            <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
              <option value="">Todos os status</option>
              <option value="pending">Pendente</option>
              <option value="confirmed">Confirmado</option>
              <option value="cancelled">Cancelado</option>
            </select>
            <button className="btn small" onClick={refreshBookings}>Buscar</button>
            <button className="btn ghost small" onClick={() => { setFilterDate(''); setFilterQ(''); setFilterStatus(''); }}>Limpar</button>
          </div>
          <table className="tbl">
            <thead><tr><th>Cliente</th><th>Serviço</th><th>Barbeiro</th><th>Data / Hora</th><th>Status</th><th>Ações</th></tr></thead>
            <tbody>
              {bookings.map((b) => {
                const rs = reschedule[b.id] || { date: b.booking_date, time: formatTime(b.start_time), barber: b.barber_id || '' };
                return (
                  <tr key={b.id}>
                    <td>{b.client_name}</td>
                    <td>{b.service_name}</td>
                    <td>
                      <select value={rs.barber} onChange={(e) => setReschedule({ ...reschedule, [b.id]: { ...rs, barber: e.target.value } })}>
                        {barbers.map((bb) => (<option key={bb.id} value={bb.id}>{bb.name}</option>))}
                      </select>
                    </td>
                    <td>
                      <input type="date" value={rs.date} onChange={(e) => setReschedule({ ...reschedule, [b.id]: { ...rs, date: e.target.value } })} style={{ width: 140 }} />
                      <input type="time" value={rs.time} step={2700} onChange={(e) => setReschedule({ ...reschedule, [b.id]: { ...rs, time: e.target.value } })} style={{ width: 100 }} />
                    </td>
                    <td><span className={`status ${b.status}`}>{STATUS_LABEL[b.status] || b.status}</span></td>
                    <td>
                      <div className="rowbtns">
                        {b.status !== 'confirmed' && <button className="btn small" onClick={() => patchBooking(b.id, { status: 'confirmed' })}>Confirmar</button>}
                        {b.status !== 'cancelled' && <button className="btn ghost small" onClick={() => patchBooking(b.id, { status: 'cancelled' })}>Cancelar</button>}
                        <button className="btn ghost small" onClick={() => patchBooking(b.id, { booking_date: rs.date, start_time: rs.time, barber_id: rs.barber })}>Remarcar</button>
                        <button className="btn danger small" onClick={() => deleteBooking(b.id, `${b.client_name} — ${formatDateBR(b.booking_date)} ${formatTime(b.start_time)}`)}>Excluir</button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {bookings.length === 0 && <tr><td colSpan={6} className="sub">Nenhum agendamento encontrado para esse filtro.</td></tr>}
            </tbody>
          </table>
        </>
      )}

      {tab === 'barbers' && (
        <>
          <div className="grid">
            {barbers.map((b) => (
              <div className="card" key={b.id}>
                {b.photo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img className="barber-photo" src={b.photo_url} alt={b.name} />
                ) : (
                  <div className="barber-initials">{b.name.slice(0, 1)}</div>
                )}
                <input defaultValue={b.name} onBlur={(e) => { if (e.target.value.trim() && e.target.value !== b.name) api(`/api/admin/barbers/${b.id}`, { method: 'PATCH', body: JSON.stringify({ name: e.target.value.trim() }) }).then(loadAll); }} style={{ width: '100%', marginBottom: 8 }} />
                <input defaultValue={b.specialty || ''} placeholder="Especialidade" onBlur={(e) => { if (e.target.value !== (b.specialty || '')) api(`/api/admin/barbers/${b.id}`, { method: 'PATCH', body: JSON.stringify({ specialty: e.target.value }) }).then(loadAll); }} style={{ width: '100%', marginBottom: 8 }} />
                <label style={{ display: 'block', fontSize: 13, color: '#b3b3b3', marginBottom: 6 }}>
                  Foto do profissional (JPG/PNG/WebP, até 5 MB)
                  <input type="file" accept="image/jpeg,image/png,image/webp" style={{ display: 'block', marginTop: 6 }} onChange={async (e) => {
                    const f = e.target.files?.[0]; if (!f) return;
                    try { await uploadPhoto('barber', b.id, f); setNotice('Foto atualizada.'); loadAll(); } catch (err) { setError(err instanceof Error ? err.message : 'Erro no upload.'); }
                  }} />
                </label>
                <div className="rowbtns">
                  <button className="btn ghost small" onClick={async () => { await api(`/api/admin/barbers/${b.id}`, { method: 'PATCH', body: JSON.stringify({ active: !b.active }) }); loadAll(); }}>
                    {b.active ? 'Desativar' : 'Ativar'}
                  </button>
                  {b.photo_url && <button className="btn ghost small" onClick={async () => { await api(`/api/admin/barbers/${b.id}`, { method: 'PATCH', body: JSON.stringify({ photo_url: '' }) }); loadAll(); }}>Voltar à foto padrão</button>}
                </div>
              </div>
            ))}
          </div>
          <h3 style={{ marginTop: 28 }}>Cadastrar barbeiro</h3>
          <div className="toolbar">
            <input placeholder="Nome" value={newBarber.name} onChange={(e) => setNewBarber({ ...newBarber, name: e.target.value })} />
            <input placeholder="Especialidade" value={newBarber.specialty} onChange={(e) => setNewBarber({ ...newBarber, specialty: e.target.value })} />
            <button className="btn small" onClick={async () => {
              try { await api('/api/admin/barbers', { method: 'POST', body: JSON.stringify(newBarber) }); setNewBarber({ name: '', specialty: '' }); setNotice('Barbeiro cadastrado.'); loadAll(); } catch (e) { setError(e instanceof Error ? e.message : 'Erro.'); }
            }}>Cadastrar</button>
          </div>
        </>
      )}

      {tab === 'services' && (
        <>
          <table className="tbl">
            <thead><tr><th>Serviço</th><th>Descrição</th><th>Preço (R$)</th><th>Duração</th><th>Ativo</th><th></th></tr></thead>
            <tbody>
              {services.map((s) => (
                <tr key={`${s.id}-${s.price}-${s.duration_min}-${s.active}-${s.name}`}>
                  <td><input defaultValue={s.name} onBlur={(e) => { if (e.target.value.trim() !== s.name) api(`/api/admin/services/${s.id}`, { method: 'PATCH', body: JSON.stringify({ name: e.target.value.trim() }) }).then(() => { setNotice('Serviço atualizado.'); loadAll(); }).catch((err) => setError(err instanceof Error ? err.message : 'Erro ao salvar.')); }} /></td>
                  <td><input defaultValue={s.description || ''} placeholder="Descrição" onBlur={(e) => { if (e.target.value !== (s.description || '')) api(`/api/admin/services/${s.id}`, { method: 'PATCH', body: JSON.stringify({ description: e.target.value }) }).then(() => { setNotice('Serviço atualizado.'); loadAll(); }).catch((err) => setError(err instanceof Error ? err.message : 'Erro ao salvar.')); }} /></td>
                  <td><input type="text" inputMode="decimal" defaultValue={s.price ?? ''} placeholder="A definir" style={{ width: 100 }} onBlur={(e) => { const raw = e.target.value.replace(',', '.').trim(); const v = raw === '' ? null : Number(raw); if (v !== null && !Number.isFinite(v)) { setError('Preço inválido. Use só números, ex.: 35 ou 35,50.'); loadAll(); return; } if (v !== s.price) api(`/api/admin/services/${s.id}`, { method: 'PATCH', body: JSON.stringify({ price: v }) }).then(() => { setNotice('Preço salvo.'); loadAll(); }).catch((err) => { setError(err instanceof Error ? err.message : 'Erro ao salvar o preço.'); loadAll(); }); }} /></td>
                  <td><input type="number" min={1} step={1} defaultValue={s.duration_min || 45} style={{ width: 70 }} onBlur={(e) => { const v = Number(e.target.value); if (Number.isFinite(v) && v > 0 && v !== (s.duration_min || 45)) api(`/api/admin/services/${s.id}`, { method: 'PATCH', body: JSON.stringify({ duration_min: v }) }).then(() => { setNotice('Duração salva.'); loadAll(); }).catch((err) => setError(err instanceof Error ? err.message : 'Erro ao salvar.')); }} /> min</td>
                  <td><button className="btn ghost small" onClick={async () => { await api(`/api/admin/services/${s.id}`, { method: 'PATCH', body: JSON.stringify({ active: !s.active }) }); loadAll(); }}>{s.active ? 'Ativo' : 'Inativo'}</button></td>
                  <td><button className="btn danger small" onClick={async () => { if (confirm(`Excluir o serviço ${s.name}?`)) { await api(`/api/admin/services/${s.id}`, { method: 'DELETE' }); loadAll(); } }}>Excluir</button></td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="sub">Preços em branco aparecem como “A definir” no site — é o caso atual de Corte + Barba, Pezinho e Sobrancelha.</p>
          <h3>Cadastrar serviço</h3>
          <div className="toolbar">
            <input placeholder="Nome" value={newService.name} onChange={(e) => setNewService({ ...newService, name: e.target.value })} />
            <input placeholder="Descrição" value={newService.description} onChange={(e) => setNewService({ ...newService, description: e.target.value })} />
            <input type="number" min={0} step="0.01" placeholder="Preço (R$)" value={newService.price} onChange={(e) => setNewService({ ...newService, price: e.target.value })} style={{ width: 120 }} />
            <button className="btn small" onClick={async () => {
              try { await api('/api/admin/services', { method: 'POST', body: JSON.stringify({ ...newService, price: newService.price === '' ? null : Number(newService.price) }) }); setNewService({ name: '', description: '', price: '' }); setNotice('Serviço cadastrado.'); loadAll(); } catch (e) { setError(e instanceof Error ? e.message : 'Erro.'); }
            }}>Cadastrar</button>
          </div>
        </>
      )}

      {tab === 'blocks' && (
        <>
          <p className="sub">Bloqueie um horário específico ou o dia inteiro, para um barbeiro ou para todos. Dias bloqueados somem da agenda.</p>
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
          <table className="tbl">
            <thead><tr><th>Data</th><th>Barbeiro</th><th>Horário</th><th>Motivo</th><th></th></tr></thead>
            <tbody>
              {blocks.map((bl) => (
                <tr key={bl.id}>
                  <td>{formatDateBR(bl.block_date)}</td>
                  <td>{bl.barber_id ? barberName(bl.barber_id) : 'Todos'}</td>
                  <td>{bl.start_time ? formatTime(bl.start_time) : 'Dia inteiro'}</td>
                  <td>{bl.reason || '—'}</td>
                  <td><button className="btn ghost small" onClick={async () => { await api(`/api/admin/blocks?id=${bl.id}`, { method: 'DELETE' }); loadAll(); }}>Desbloquear</button></td>
                </tr>
              ))}
              {blocks.length === 0 && <tr><td colSpan={5} className="sub">Nenhum bloqueio ativo.</td></tr>}
            </tbody>
          </table>
        </>
      )}

      {tab === 'settings' && (
        <>
          <h3>WhatsApp</h3>
          <p className="sub">Número que aparece no botão de contato do site (só números, com DDD e código do país, ex.: 5579999999999).</p>
          <div className="toolbar">
            <input placeholder="5579999999999" value={settings.whatsapp_number} onChange={(e) => setSettings({ ...settings, whatsapp_number: e.target.value })} style={{ width: 260 }} />
            <button className="btn small" onClick={() => saveSettings({ whatsapp_number: settings.whatsapp_number })}>Salvar WhatsApp</button>
          </div>

          <h3>Instagram</h3>
          <p className="sub">Perfil que aparece no botão do Instagram do site (só o nome, sem @, ex.: gs.sites079).</p>
          <div className="toolbar">
            <input placeholder="gs.sites079" value={settings.instagram_handle} onChange={(e) => setSettings({ ...settings, instagram_handle: e.target.value.replace(/^@/, '') })} style={{ width: 260 }} />
            <button className="btn small" onClick={() => saveSettings({ instagram_handle: settings.instagram_handle })}>Salvar Instagram</button>
          </div>

          <h3>Endereço</h3>
          <p className="sub">Endereço que aparece na seção Contato do site, com mapa e botão “como chegar” (rua, número, bairro e cidade). Deixe vazio enquanto não tiver o endereço — o mapa fica escondido.</p>
          <div className="toolbar">
            <input placeholder="Rua Exemplo, 123 - Bairro, Cidade - UF" value={settings.address} onChange={(e) => setSettings({ ...settings, address: e.target.value })} style={{ width: 420, maxWidth: '100%' }} />
            <button className="btn small" onClick={() => saveSettings({ address: settings.address })}>Salvar endereço</button>
          </div>

          <h3>Funcionamento aos domingos</h3>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input type="checkbox" checked={settings.sunday_open} onChange={(e) => { const v = e.target.checked; setSettings({ ...settings, sunday_open: v }); saveSettings({ sunday_open: v }); }} />
            Liberar agendamento aos domingos (08h às 22h)
          </label>
          <p className="sub">Desligado, o domingo continua fechado como hoje. Ligado, o site passa a mostrar domingo aberto e aceita agendamentos.</p>

          <h3>Foto de fundo do site</h3>
          <p className="sub">Foto que fica atrás do logotipo no topo da página (JPG/PNG/WebP, até 5 MB). Fica guardada no Supabase Storage.</p>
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
        </>
      )}
    </div>
  );
}
