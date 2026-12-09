import { useState, type FormEvent } from 'react';
import { supabase } from './db';
import logo from './assets/logo-garra.webp?inline';

export function Login() {
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [entrando, setEntrando] = useState(false);

  async function entrar(evento: FormEvent) {
    evento.preventDefault();
    setEntrando(true);
    setErro('');
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: senha });
    setEntrando(false);
    if (error) {
      setErro(
        error.code === 'invalid_credentials' ? 'E-mail ou senha incorretos' : 'Não foi possível entrar. Tente de novo.',
      );
    }
  }

  return (
    <div className="centro">
      <form className="cartao estreito" onSubmit={(e) => void entrar(e)}>
        <img className="logo-entrada" src={logo} alt="Garra Manutenção Elétrica e Impressão Digital" />
        <div>
          <h1>Entrar</h1>
          <p className="sec">Projetos de SPDA pela NBR 5419: plantas, material e prancha</p>
        </div>
        <label>
          E-mail
          <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label>
          Senha
          <input
            type="password"
            autoComplete="current-password"
            required
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
          />
        </label>
        {erro && (
          <p className="erro" role="alert">
            {erro}
          </p>
        )}
        <button className="primario" disabled={entrando}>
          {entrando ? 'Entrando' : 'Entrar'}
        </button>
      </form>
    </div>
  );
}
