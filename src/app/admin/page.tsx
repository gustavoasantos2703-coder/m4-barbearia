'use client';
import { useEffect, useState } from 'react';
import Image from 'next/image';
import { supabase } from '@/lib/supabase';
import AdminPanel from '@/components/AdminPanel';

export default function AdminPage() {
  const [token, setToken] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<'login' | 'forgot'>('login');
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session?.access_token) setToken(data.session.access_token);
      setLoading(false);
    });
  }, []);

  async function login() {
    setError(null);
    setBusy(true);
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error || !data.session) {
      setError('E-mail ou senha inválidos. Verifique e tente de novo.');
      return;
    }
    setToken(data.session.access_token);
  }

  async function forgot() {
    setError(null);
    setNotice(null);
    if (!email.trim()) { setError('Digite o e-mail do painel para receber o link de redefinição.'); return; }
    setBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/admin/redefinir`,
    });
    setBusy(false);
    if (error) { setError('Não consegui enviar o e-mail agora. Tente de novo em alguns minutos.'); return; }
    setNotice('Se esse e-mail tiver acesso ao painel, o link para criar uma senha nova já foi enviado. Confira a caixa de entrada e o spam.');
  }

  async function logout() {
    await supabase.auth.signOut();
    setToken(null);
  }

  if (loading) return <div className="admin"><p className="sub">Carregando…</p></div>;

  if (!token) {
    return (
      <div className="admin">
        <div className="login">
          <Image src="/logo.png" alt="Sua Barbearia" width={96} height={96} />
          <h2 style={{ margin: '8px 0 4px' }}>Painel do administrador</h2>
          <p className="sub">{mode === 'login' ? 'Entre com o e-mail e a senha do painel.' : 'Digite o e-mail do painel e enviamos um link para você criar uma senha nova.'}</p>
          <div className="field" style={{ textAlign: 'left' }}>
            <label>E-mail</label>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="admin@suabarbearia.com" />
          </div>
          {mode === 'login' && (
            <div className="field" style={{ textAlign: 'left' }}>
              <label>Senha</label>
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Sua senha" onKeyDown={(e) => { if (e.key === 'Enter') login(); }} />
            </div>
          )}
          {error && <div className="msg err">{error}</div>}
          {notice && <div className="msg ok">{notice}</div>}
          {mode === 'login' ? (
            <>
              <button className="btn" style={{ width: '100%' }} disabled={busy} onClick={login}>
                {busy ? 'Entrando…' : 'Entrar'}
              </button>
              <p style={{ marginTop: 14 }}>
                <button type="button" onClick={() => { setMode('forgot'); setError(null); setNotice(null); }} style={{ background: 'none', border: 'none', color: 'var(--gold-2)', fontSize: 14, textDecoration: 'underline' }}>
                  Esqueci minha senha
                </button>
              </p>
            </>
          ) : (
            <>
              <button className="btn" style={{ width: '100%' }} disabled={busy} onClick={forgot}>
                {busy ? 'Enviando…' : 'Enviar link de redefinição'}
              </button>
              <p style={{ marginTop: 14 }}>
                <button type="button" onClick={() => { setMode('login'); setError(null); setNotice(null); }} style={{ background: 'none', border: 'none', color: 'var(--gold-2)', fontSize: 14, textDecoration: 'underline' }}>
                  ← Voltar para o login
                </button>
              </p>
            </>
          )}
          <p style={{ marginTop: 16 }}><a href="/">← Voltar ao site</a></p>
        </div>
      </div>
    );
  }

  return <AdminPanel token={token} onLogout={logout} onExpired={() => setToken(null)} />;
}
