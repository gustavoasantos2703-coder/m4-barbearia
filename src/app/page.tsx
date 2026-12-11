import Image from 'next/image';
import { createClient } from '@supabase/supabase-js';
import Booking from '@/components/Booking';
import { DEFAULT_SETTINGS, type Barber, type Service } from '@/lib/types';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

// A página inicial precisa ser montada a cada visita, não congelada no
// deploy: senão preço novo, serviço novo e barbeiro novo só aparecem no
// site depois de um novo deploy. Com force-dynamic, cada acesso lê os
// dados atuais do Supabase.
export const dynamic = 'force-dynamic';
export const revalidate = 0;

async function loadCatalog() {
  // fetch com cache: 'no-store': nenhuma camada (Next, Vercel, Supabase)
  // pode devolver uma cópia antiga dos serviços/barbeiros.
  const client = createClient(url, anonKey, {
    global: { fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }) },
  });
  const [{ data: barbers }, { data: services }, { data: settingsRows }] = await Promise.all([
    client.from('barbers').select('*').eq('active', true).order('sort_order', { ascending: true }),
    client.from('services').select('*').eq('active', true).order('sort_order', { ascending: true }),
    client.from('settings').select('key, value'),
  ]);
  const settings = { ...DEFAULT_SETTINGS };
  if (settingsRows) {
    for (const r of settingsRows as { key: string; value: string }[]) {
      if (r.key === 'whatsapp_number') settings.whatsapp_number = r.value;
      if (r.key === 'sunday_open') settings.sunday_open = r.value === 'true';
      if (r.key === 'hero_image_url') settings.hero_image_url = r.value;
      if (r.key === 'instagram_handle') settings.instagram_handle = r.value;
      if (r.key === 'address') settings.address = r.value;
    }
  }
  return {
    barbers: (barbers || []) as Barber[],
    services: (services || []) as Service[],
    settings,
  };
}

function price(v: number | null) {
  if (v === null || v === undefined) return 'A definir';
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export default async function Home() {
  const { barbers, services, settings } = await loadCatalog();
  const wa = settings.whatsapp_number.replace(/\D/g, '');
  const waLink = wa ? `https://wa.me/${wa}?text=${encodeURIComponent('Olá! Quero agendar um horário na Sua Barbearia.')}` : null;
  // Instagram (padrão @gs.sites079; o admin pode trocar em Ajustes).
  const ig = (settings.instagram_handle || 'gs.sites079').replace(/^@/, '').trim();
  const igLink = ig ? `https://www.instagram.com/${ig}` : null;
  // Endereço da barbearia (editável em Ajustes no painel). Enquanto estiver
  // vazio, o mapa não aparece no site.
  const address = (settings.address || '').trim();
  const mapsEmbed = address ? `https://maps.google.com/maps?q=${encodeURIComponent(address)}&output=embed` : null;
  const mapsLink = address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}` : null;
  // Foto de fundo padrão da capa (barbearia escura). Se o admin subir outra
  // foto em Ajustes, ela passa a valer no lugar desta.
  const heroImage = settings.hero_image_url || '/hero.jpg';
  const heroStyle = { backgroundImage: `url(${heroImage})` };

  return (
    <>
      <header className="top">
        <div className="container inner">
          <a className="brand" href="#top">
            <Image src="/logo.png" alt="Sua Barbearia" width={42} height={42} />
            SUA BARBEARIA
          </a>
          <nav className="main">
            <a href="#servicos">Serviços</a>
            <a href="#barbeiros">Barbeiros</a>
            <a href="#horarios">Horários</a>
            <a href="#contato">Contato</a>
          </nav>
          <a className="btn small" href="#agendar">Agendar</a>
        </div>
      </header>

      <section className="hero has-photo" style={heroStyle} id="top">
        <Image className="logo" src="/logo.png" alt="Logotipo Sua Barbearia" width={150} height={150} />
        <h1>SUA BARBEARIA</h1>
        <p>Corte, barba e acabamento com precisão. Três barbeiros, um padrão. Reserve seu horário em menos de um minuto.</p>
        <div className="actions">
          <a className="btn" href="#agendar">Agendar horário</a>
          <a className="btn ghost" href="#servicos">Ver serviços</a>
        </div>
      </section>

      <section className="block" id="servicos">
        <div className="container">
          <h2>Serviços</h2>
          <p className="sub">Preço e duração de cada serviço.</p>
          <div className="grid">
            {services.map((s) => (
              <div className="card" key={s.id}>
                <h3>{s.name}</h3>
                <p>{s.description || ''}</p>
                <div className="price">{price(s.price)}</div>
                <p style={{ marginTop: 6 }}>{s.duration_min || 45} minutos</p>
              </div>
            ))}
            {services.length === 0 && <p className="sub">Nenhum serviço cadastrado ainda.</p>}
          </div>
        </div>
      </section>

      <section className="block" id="barbeiros" style={{ background: 'rgba(13,13,13,.72)' }}>
        <div className="container">
          <h2>Barbeiros</h2>
          <p className="sub">Escolha seu barbeiro na hora de agendar — ou deixe com qualquer profissional disponível.</p>
          <div className="grid">
            {barbers.map((b) => (
              <div className="card" key={b.id}>
                {b.photo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img className="barber-photo" src={b.photo_url} alt={`Foto de ${b.name}`} />
                ) : (
                  <div className="barber-initials">{b.name.slice(0, 1)}</div>
                )}
                <h3>{b.name}</h3>
                <p>{b.specialty || ''}</p>
              </div>
            ))}
            {barbers.length === 0 && <p className="sub">Nenhum barbeiro ativo no momento.</p>}
          </div>
        </div>
      </section>

      <section className="block" id="agendar">
        <div className="container">
          <Booking services={services} barbers={barbers} />
        </div>
      </section>

      <section className="block" id="horarios" style={{ background: 'rgba(13,13,13,.72)' }}>
        <div className="container">
          <h2>Horários de funcionamento</h2>
          <p className="sub">Sessões de 45 minutos.</p>
          <div className="hours">
            <div className="row"><span>Segunda a sábado</span><b>08h às 22h</b></div>
            <div className="row">
              <span>Domingo</span>
              <b>{settings.sunday_open ? '08h às 22h' : 'Fechado'}</b>
            </div>
          </div>
        </div>
      </section>

      <section className="block" id="contato">
        <div className="container">
          <h2>Contato</h2>
          <p className="sub">Fale com a barbearia pelo WhatsApp, veja os cortes no Instagram ou agende direto pelo site.</p>
          <div className="toolbar">
            {waLink ? (
              <a className="btn" href={waLink} target="_blank" rel="noreferrer">Chamar no WhatsApp</a>
            ) : (
              <p className="sub">WhatsApp ainda não configurado — o administrador pode configurar em Ajustes no painel.</p>
            )}
            {igLink && (
              <a className="ig-row" href={igLink} target="_blank" rel="noreferrer">
                <span className="ig-badge" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="2" width="20" height="20" rx="5" ry="5" /><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" /><line x1="17.5" y1="6.5" x2="17.51" y2="6.5" /></svg>
                </span>
                <span className="ig-text">
                  <b>Siga a GS Sites no Instagram</b>
                  <span className="sub">@{ig} — cortes, bastidores e novidades</span>
                </span>
              </a>
            )}
          </div>
          {address && mapsEmbed && mapsLink && (
            <div className="address-block">
              <h3>Onde fica</h3>
              <p className="sub">{address}</p>
              <iframe
                className="map-frame"
                src={mapsEmbed}
                title="Mapa da Sua Barbearia"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
              <div className="toolbar" style={{ marginTop: 12 }}>
                <a className="btn" href={mapsLink} target="_blank" rel="noreferrer">Como chegar</a>
              </div>
            </div>
          )}
        </div>
      </section>

      <footer className="site">
        <div className="container inner">
          <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Image src="/logo.png" alt="Sua Barbearia" width={44} height={44} />
            Sua Barbearia — Corte, barba e acabamento com precisão. Site de exemplo da GS Sites.
          </span>
          <span style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
            {igLink && (
              <a href={igLink} target="_blank" rel="noreferrer" style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}>
                <span className="ig-badge small" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="2" width="20" height="20" rx="5" ry="5" /><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" /><line x1="17.5" y1="6.5" x2="17.51" y2="6.5" /></svg>
                </span>
                @{ig}
              </a>
            )}
            <a href="/admin">Área restrita</a>
          </span>
        </div>
      </footer>
    </>
  );
}
