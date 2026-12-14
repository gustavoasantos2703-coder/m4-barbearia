'use client';
import { useEffect, useState } from 'react';
import Image from 'next/image';
import { supabase } from '@/lib/supabase';

export default function RedefinirSenhaPage() {
  const [ready, setReady] = useState(false);
  const [hasSession, setHasSession] = useState(false);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    // O link do e-mail traz a sessão de recuperação na URL; o cliente do Supabase a detecta sozinho.
    supabase.auth.getSession().then(({ data }) => {
      setHasSession(Boolean(data.session));
      setReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setHasSession(Boolean(session));
      setReady(true);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  async function save() {
    setError(null);
    if (password.length < 6) { setError('A senha precisa ter pelo menos 6 caracteres.'); return; }
    if (password !== confirm) { setError('As senhas não conferem. Digite a mesma senha nos dois campos.'); return; }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) { setError('Não consegui salvar a senha. O link pode ter expirado — peça um novo em "Esqueci minha senha".'); return; }
    setDone(true);
  }

  return (
    <div className="admin">
      <div className="login">
        <Image src="/logo.png" alt="Sua Barbearia" width={96} height={96} />
        <h2 style={{ margin: '8px 0 4px' }}>Criar senha nova</h2>
        {!ready && <p className="sub">Verificando o link…</p>}
        {ready && !hasSession && !done && (
          <>
            <div className="msg err">Esse link expirou ou já foi usado. Volte ao login e peça um novo em “Esqueci minha senha”.</div>
            <p><a href="/admin">← Ir para o login do painel</a></p>
          </>
        )}
        {ready && hasSession && !done && (
          <>
            <p className="sub">Digite a nova senha do painel.</p>
            <div className="field" style={{ textAlign: 'left' }}>
              <label>Nova senha</label>
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Mínimo de 6 caracteres" />
            </div>
            <div className="field" style={{ textAlign: 'left' }}>
              <label>Repita a nova senha</label>
              <input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="A mesma senha de novo" onKeyDown={(e) => { if (e.key === 'Enter') save(); }} />
            </div>
            {error && <div className="msg err">{error}</div>}
            <button className="btn" style={{ width: '100%' }} disabled={busy} onClick={save}>
              {busy ? 'Salvando…' : 'Salvar senha nova'}
            </button>
          </>
        )}
        {done && (
          <>
            <div className="msg ok">Senha alterada com sucesso! 🎉</div>
            <p><a className="btn" href="/admin">Entrar no painel</a></p>
          </>
        )}
      </div>
    </div>
  );
}
