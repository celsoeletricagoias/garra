import { useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './db';
import { Login } from './Login';
import { Obras } from './Obras';
import { Editor } from './Editor';
import { Prancha } from './Prancha';
import { demo } from './demo';
import { Garra } from './Garra';
import logo from './assets/logo-garra.svg?inline';

function useHash(): string {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const mudou = () => setHash(location.hash);
    addEventListener('hashchange', mudou);
    return () => removeEventListener('hashchange', mudou);
  }, []);
  return hash;
}

export function App() {
  const hash = useHash();
  const [sessao, setSessao] = useState<Session | null | undefined>(undefined);
  // the member's role; null = signed in but not on the team
  const [papel, setPapel] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setSessao(data.session));
    const { data } = supabase.auth.onAuthStateChange((_evento, s) => setSessao(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const usuario = sessao?.user.id;
  useEffect(() => {
    setPapel(undefined);
    if (!usuario) return;
    void supabase
      .from('membros')
      .select('papel')
      .eq('user_id', usuario)
      .maybeSingle()
      .then(({ data, error }) => setPapel(!error && data ? (data.papel as string) : null));
  }, [usuario]);

  if (import.meta.env.DEV && location.search.startsWith('?demo')) return demo(hash);
  if (sessao === undefined) return null;
  if (sessao === null) return <Login />;
  if (papel === undefined) return null;
  const email = sessao.user.email ?? '';
  if (!papel) return <SemAcesso email={email} />;

  const prancha = /^#\/obra\/([0-9a-f-]{36})\/prancha$/.exec(hash);
  if (prancha) return <Prancha id={prancha[1]} />;
  const obra = /^#\/obra\/([0-9a-f-]{36}|nova)$/.exec(hash);
  return (
    <Moldura email={email} papel={papel}>
      {obra ? <Editor key={obra[1]} id={obra[1] === 'nova' ? null : obra[1]} /> : <Obras />}
    </Moldura>
  );
}

export function Moldura({ email, papel, children }: { email: string; papel: string; children: ReactNode }) {
  return (
    <div className="app">
      <header className="topo">
        <a className="marca" href="#/">
          <img src={logo} alt="Garra, obras" />
        </a>
        <nav className="menu">
          <a href="#/">Obras</a>
        </nav>
        <div className="usuario">
          <span className="sec">{email}</span>
          <button className="link" onClick={() => void supabase.auth.signOut()}>
            Sair
          </button>
        </div>
      </header>
      <Garra papel={papel} />
      <main>{children}</main>
    </div>
  );
}

function SemAcesso({ email }: { email: string }) {
  return (
    <div className="centro">
      <div className="cartao estreito">
        <h1>Acesso pendente</h1>
        <p className="sec">
          O usuário {email} ainda não faz parte da equipe. Peça ao administrador para liberar o acesso.
        </p>
        <button className="secundario" onClick={() => void supabase.auth.signOut()}>
          Sair
        </button>
      </div>
    </div>
  );
}
