'use client';
import { useEffect, useMemo, useState } from 'react';
import type { Barber, Service } from '@/lib/types';
import { addDaysISO, addMinutesToTime, formatBRL, formatDateBR, todayISO } from '@/lib/slots';

type Slot = { time: string; available: boolean; barberId: string | null };

function dateOptions(): { value: string; label: string }[] {
  const out: { value: string; label: string }[] = [];
  const today = todayISO();
  for (let i = 0; i < 60; i++) {
    const v = addDaysISO(today, i);
    out.push({ value: v, label: formatDateBR(v) });
  }
  return out;
}

export default function Booking({ services, barbers }: { services: Service[]; barbers: Barber[] }) {
  const [serviceIds, setServiceIds] = useState<string[]>([]);
  const [barberId, setBarberId] = useState('any');
  const [date, setDate] = useState('');
  const [slots, setSlots] = useState<Slot[]>([]);
  const [closedMsg, setClosedMsg] = useState<string | null>(null);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [time, setTime] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const dates = useMemo(() => dateOptions(), []);
  const selectedServices = services.filter((s) => serviceIds.includes(s.id));
  // Duração total = soma das durações dos serviços escolhidos (45 min cada).
  const totalDuration = selectedServices.reduce((sum, s) => sum + (s.duration_min || 45), 0);
  const hasUndefinedPrice = selectedServices.some((s) => s.price === null || s.price === undefined);
  const totalPrice = selectedServices.reduce((sum, s) => sum + (s.price || 0), 0);
  const barber = barbers.find((b) => b.id === barberId);

  function toggleService(id: string) {
    setServiceIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  useEffect(() => {
    if (!date) return;
    setLoadingSlots(true);
    setTime('');
    setClosedMsg(null);
    setError(null);
    // A duração total decide quais horários cabem: só aparecem livres os
    // horários com tempo consecutivo suficiente para todos os serviços.
    fetch(`/api/availability?date=${date}&barberId=${encodeURIComponent(barberId)}&durationMin=${totalDuration || 45}`)
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || 'Não foi possível carregar os horários.');
        if (j.closed) setClosedMsg(j.closedReason || 'Fechado neste dia.');
        setSlots(j.slots || []);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoadingSlots(false));
  }, [date, barberId, totalDuration]);

  async function confirm() {
    setError(null);
    if (serviceIds.length === 0 || !date || !time || !name.trim() || phone.replace(/\D/g, '').length < 10) {
      setError('Escolha pelo menos um serviço e preencha data, horário, nome e telefone com DDD.');
      return;
    }
    setSending(true);
    try {
      const r = await fetch('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ serviceIds, serviceId: serviceIds[0], barberId, date, time, name: name.trim(), phone }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Não foi possível confirmar o agendamento.');
      const names = (j.services as string[] | undefined) || selectedServices.map((s) => s.name);
      const endTime = (j.endTime as string | undefined) || addMinutesToTime(time, totalDuration);
      const duration = (j.totalDuration as number | undefined) || totalDuration;
      const bookedBarber = (j.barberName as string | undefined) || (barberId === 'any' ? 'o primeiro barbeiro disponível' : barber?.name || '');
      setDone(
        `Agendamento recebido! ${names.join(' + ')} com ${bookedBarber} — ${formatDateBR(date)} das ${time} às ${endTime} (${duration} min no total). Chegue com alguns minutos de antecedência.`,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao confirmar.');
    } finally {
      setSending(false);
    }
  }

  if (done) {
    return (
      <div className="booking">
        <h2>Agendamento recebido!</h2>
        <div className="msg ok">{done}</div>
        <button
          className="btn ghost"
          onClick={() => {
            setDone(null); setServiceIds([]); setBarberId('any'); setDate(''); setSlots([]); setTime(''); setName(''); setPhone('');
          }}
        >
          Fazer outro agendamento
        </button>
      </div>
    );
  }

  return (
    <div className="booking" id="agendar-form">
      <h2>Agendar horário</h2>
      <div className="steps">
        <span className={`step ${serviceIds.length > 0 ? 'on' : ''}`}>1. Serviço</span>
        <span className={`step ${barberId ? 'on' : ''}`}>2. Barbeiro</span>
        <span className={`step ${date ? 'on' : ''}`}>3. Data</span>
        <span className={`step ${time ? 'on' : ''}`}>4. Horário</span>
        <span className={`step ${name && phone ? 'on' : ''}`}>5. Seus dados</span>
      </div>

      <div className="field">
        <label>Serviços — escolha um ou mais</label>
        <p className="sub" style={{ margin: '0 0 8px' }}>Toque para adicionar ou remover. Os serviços são feitos em sequência, no mesmo horário.</p>
        {services.map((s) => (
          <button key={s.id} type="button" className={`opt ${serviceIds.includes(s.id) ? 'sel' : ''}`} onClick={() => toggleService(s.id)}>
            <b>{s.name} — {formatBRL(s.price)}</b>
            <span>{s.description || ''} · {s.duration_min || 45} min</span>
          </button>
        ))}
        {selectedServices.length > 0 && (
          <p className="sub" style={{ marginTop: 8 }}>
            Total: {selectedServices.length} {selectedServices.length === 1 ? 'serviço' : 'serviços'} · {totalDuration} min
            {' · '}
            {hasUndefinedPrice ? 'Preço a definir' : formatBRL(totalPrice)}
          </p>
        )}
      </div>

      <div className="field">
        <label>Barbeiro</label>
        <button type="button" className={`opt ${barberId === 'any' ? 'sel' : ''}`} onClick={() => setBarberId('any')}>
          <b>Qualquer profissional disponível</b>
          <span>O primeiro barbeiro livre naquele horário</span>
        </button>
        {barbers.map((b) => (
          <button key={b.id} type="button" className={`opt ${barberId === b.id ? 'sel' : ''}`} onClick={() => setBarberId(b.id)}>
            <b>{b.name}</b>
            <span>{b.specialty || ''}</span>
          </button>
        ))}
      </div>

      <div className="field">
        <label>Data</label>
        <select value={date} onChange={(e) => setDate(e.target.value)}>
          <option value="">Escolha a data</option>
          {dates.map((d) => (
            <option key={d.value} value={d.value}>{d.label}</option>
          ))}
        </select>
      </div>

      {date && (
        <div className="field">
          <label>Horário</label>
          {loadingSlots && <p className="sub">Carregando horários…</p>}
          {closedMsg && <div className="msg info">{closedMsg}</div>}
          {!loadingSlots && !closedMsg && slots.length > 0 && (
            <div className="chips">
              {slots.map((s) => {
                // Quando é "qualquer profissional", mostra quem está livre
                // naquele horário, para não parecer que o mesmo horário foi
                // vendido duas vezes: cada barbeiro atende um cliente.
                const freeBarber = barberId === 'any' && s.available && s.barberId
                  ? barbers.find((b) => b.id === s.barberId)?.name
                  : null;
                return (
                  <button key={s.time} type="button" className={`chip ${time === s.time ? 'sel' : ''}`} disabled={!s.available} onClick={() => setTime(s.time)}>
                    {s.time}
                    {freeBarber && <span style={{ display: 'block', fontSize: 11, opacity: 0.75 }}>{freeBarber}</span>}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      <div className="field">
        <label>Seu nome</label>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Carlos Silva" />
      </div>
      <div className="field">
        <label>Telefone / WhatsApp (com DDD)</label>
        <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Ex.: (79) 99999-9999" inputMode="tel" />
      </div>

      {error && <div className="msg err">{error}</div>}
      <button className="btn" style={{ width: '100%' }} disabled={sending} onClick={confirm}>
        {sending ? 'Confirmando…' : 'Confirmar agendamento'}
      </button>
      <p className="sub" style={{ marginTop: 12, fontSize: 13 }}>
        Ao confirmar, seu horário fica reservado e aparece no painel da barbearia.
      </p>
    </div>
  );
}
