import { useEffect, useRef, useState } from 'react';
import { supabase } from './db';
import { separarConhecimento, type Estado } from './conversa';

interface Fala {
  id: number;
  de: 'voce' | 'garra';
  texto: string;
}

// The report layout lives in the IA Garra instruction (docs/ai/garra-instruction.md).
const RELATORIOS = [
  { rotulo: 'Dia', titulo: 'Relatório do dia', pedido: 'Relatório do dia de hoje.' },
  { rotulo: 'Semana', titulo: 'Relatório da semana', pedido: 'Relatório da semana: os últimos 7 dias.' },
  { rotulo: 'Mês', titulo: 'Relatório do mês', pedido: 'Relatório do mês: do dia 1 deste mês até hoje.' },
] as const;
const ESPERA_MAXIMA = 10 * 60_000;
const PAUSA = 5_000;

async function api<T>(pedido: { busca: string } | { corpo: object }): Promise<T> {
  const { data } = await supabase.auth.getSession();
  let resposta: Response;
  try {
    resposta = await fetch('busca' in pedido ? `/api/garra?${pedido.busca}` : '/api/garra', {
      method: 'busca' in pedido ? 'GET' : 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${data.session?.access_token ?? ''}` },
      body: 'corpo' in pedido ? JSON.stringify(pedido.corpo) : undefined,
    });
  } catch {
    throw new Error('Sem conexão com o servidor. Tente de novo.');
  }
  const corpo = (await resposta.json().catch(() => null)) as (T & { erro?: string }) | null;
  if (!resposta.ok || corpo === null) throw new Error(corpo?.erro ?? 'A IA Garra não respondeu. Tente de novo.');
  return corpo;
}

const mensagem = (erro: unknown) => (erro instanceof Error ? erro.message : String(erro));

/** The company's chat panel (Manus project "IA Garra"), under the header on every page. */
export function Garra({ papel }: { papel: string }) {
  const [pergunta, setPergunta] = useState('');
  const [falas, setFalas] = useState<Fala[]>([]);
  const [conversa, setConversa] = useState<{ tarefa: string; url?: string } | null>(null);
  const [espera, setEspera] = useState<{ desde: number; inicio: number } | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');
  const [aberta, setAberta] = useState(true);
  const registro = useRef<HTMLDivElement>(null);
  const contador = useRef(0);
  const ocupado = enviando || espera !== null;
  const admin = papel === 'admin';

  async function enviar(pedido: string, mostrar: string, nova: boolean) {
    const atual = nova ? null : conversa;
    setErro('');
    setEnviando(true);
    setAberta(true);
    setFalas((f) => [...(atual ? f : []), { id: ++contador.current, de: 'voce', texto: mostrar }]);
    try {
      const r = await api<{ tarefa: string; url?: string; desde: number }>({
        corpo: { mensagem: pedido, tarefa: atual?.tarefa },
      });
      setConversa({ tarefa: r.tarefa, url: r.url ?? atual?.url });
      setFalas((f) => [...f, { id: ++contador.current, de: 'garra', texto: '' }]);
      setEspera({ desde: r.desde, inicio: Date.now() });
      if (!nova) setPergunta('');
    } catch (e) {
      setFalas((f) => f.slice(0, -1));
      setErro(mensagem(e));
    } finally {
      setEnviando(false);
    }
  }

  // Manus works for seconds to minutes: read what it wrote so far until it stops.
  useEffect(() => {
    if (!espera || !conversa) return;
    let viva = true;
    let falhas = 0;
    let relogio = 0;
    const passo = async () => {
      try {
        const r = await api<{ estado: Estado; texto: string }>({
          busca: `tarefa=${conversa.tarefa}&desde=${espera.desde}`,
        });
        if (!viva) return;
        falhas = 0;
        if (r.texto) setFalas((f) => [...f.slice(0, -1), { ...f[f.length - 1], texto: r.texto }]);
        if (r.estado === 'pronto') return setEspera(null);
      } catch (e) {
        if (!viva) return;
        if (++falhas >= 3) {
          setErro(mensagem(e));
          return setEspera(null);
        }
      }
      if (Date.now() - espera.inicio > ESPERA_MAXIMA) {
        setErro('A Garra ainda está trabalhando. Acompanhe a resposta no Manus.');
        return setEspera(null);
      }
      relogio = window.setTimeout(passo, PAUSA);
    };
    relogio = window.setTimeout(passo, 3_000);
    return () => {
      viva = false;
      clearTimeout(relogio);
    };
  }, [espera, conversa]);

  useEffect(() => {
    const r = registro.current;
    if (r) r.scrollTop = r.scrollHeight;
  }, [falas, aberta]);

  return (
    <section className="garra" aria-label="IA Garra">
      <form
        className="garra-barra"
        onSubmit={(e) => {
          e.preventDefault();
          const texto = pergunta.trim();
          if (texto && !ocupado) void enviar(texto, texto, false);
        }}
      >
        <strong className="garra-nome">IA Garra</strong>
        <input
          className="garra-campo"
          value={pergunta}
          onChange={(e) => setPergunta(e.target.value)}
          placeholder="Pergunte sobre as obras"
          aria-label="Pergunta para a IA Garra"
          maxLength={4000}
        />
        <button className="primario garra-enviar" disabled={ocupado || !pergunta.trim()}>
          Perguntar
        </button>
        <div className="garra-relatorios" role="group" aria-label="Relatórios">
          <span className="sec">Relatório</span>
          {RELATORIOS.map((r) => (
            <button
              key={r.rotulo}
              type="button"
              className="secundario pequeno"
              disabled={ocupado}
              title={r.titulo}
              onClick={() => void enviar(r.pedido, r.titulo, true)}
            >
              {r.rotulo}
            </button>
          ))}
        </div>
      </form>
      {erro && (
        <p className="erro garra-aviso" role="alert">
          {erro}
        </p>
      )}
      {!aberta && falas.length > 0 && (
        <p className="garra-oculta">
          <button type="button" className="link" onClick={() => setAberta(true)}>
            Ver conversa
          </button>
        </p>
      )}
      {aberta && falas.length > 0 && (
        <div className="garra-conversa">
          <div className="garra-falas" ref={registro} aria-live="polite">
            {falas.map((f, i) => (
              <Mensagem key={f.id} fala={f} admin={admin} ativa={espera !== null && i === falas.length - 1} />
            ))}
          </div>
          <div className="garra-rodape">
            {conversa?.url && (
              <a href={conversa.url} target="_blank" rel="noreferrer">
                Abrir no Manus
              </a>
            )}
            <button
              type="button"
              className="link"
              disabled={ocupado}
              onClick={() => {
                setFalas([]);
                setConversa(null);
                setErro('');
              }}
            >
              Nova conversa
            </button>
            <button type="button" className="link" onClick={() => setAberta(false)}>
              Esconder
            </button>
            <Conhecimento admin={admin} />
          </div>
        </div>
      )}
    </section>
  );
}

function Mensagem({ fala, admin, ativa }: { fala: Fala; admin: boolean; ativa: boolean }) {
  const [guardado, setGuardado] = useState<'nao' | 'guardando' | 'sim' | 'erro'>('nao');
  if (fala.de === 'voce') return <p className="fala voce">{fala.texto}</p>;
  if (!fala.texto) {
    return (
      <p className="fala garra dica">
        {ativa
          ? 'A Garra está trabalhando. Leva de alguns segundos a alguns minutos.'
          : 'A Garra terminou sem escrever uma resposta. Veja a conversa no Manus.'}
      </p>
    );
  }
  // the facts block only counts once the answer is complete
  const { resposta, fatos } = ativa ? { resposta: fala.texto, fatos: [] } : separarConhecimento(fala.texto);

  async function guardar() {
    setGuardado('guardando');
    const { error } = await supabase.from('conhecimento').insert(fatos.map((fato) => ({ fato })));
    setGuardado(error ? 'erro' : 'sim');
  }

  return (
    <div className="fala garra">
      <p>{resposta}</p>
      {ativa && <p className="dica">A Garra ainda está escrevendo.</p>}
      {fatos.length > 0 && (
        <div className="fatos">
          <p className="sec">Fatos novos para a Garra lembrar</p>
          <ul>
            {fatos.map((f, i) => (
              <li key={i}>{f}</li>
            ))}
          </ul>
          {!admin ? (
            <p className="dica">Só o administrador guarda fatos novos.</p>
          ) : guardado === 'sim' ? (
            <p className="ok">Guardado. A Garra usa isso nas próximas conversas.</p>
          ) : (
            <button className="secundario pequeno" disabled={guardado === 'guardando'} onClick={() => void guardar()}>
              Guardar no conhecimento
            </button>
          )}
          {guardado === 'erro' && <p className="erro">Não deu para guardar. Tente de novo.</p>}
        </div>
      )}
    </div>
  );
}

function Conhecimento({ admin }: { admin: boolean }) {
  const [fatos, setFatos] = useState<{ id: string; fato: string }[] | null>(null);
  const [erro, setErro] = useState(false);

  async function carregar() {
    const { data, error } = await supabase.from('conhecimento').select('id, fato').order('criado_em');
    setErro(error !== null);
    if (!error) setFatos(data);
  }

  async function apagar(id: string) {
    const { error } = await supabase.from('conhecimento').delete().eq('id', id);
    if (error) setErro(true);
    else setFatos((f) => f?.filter((x) => x.id !== id) ?? null);
  }

  return (
    <details
      className="conhecimento"
      onToggle={(e) => {
        if (e.currentTarget.open) void carregar();
      }}
    >
      <summary>O que a Garra já sabe</summary>
      {erro && <p className="erro">Não deu para ler o conhecimento. Tente de novo.</p>}
      {fatos?.length === 0 && (
        <p className="dica">Nada guardado ainda. Quando a Garra aprende um fato novo, aparece o botão para guardar.</p>
      )}
      {fatos && fatos.length > 0 && (
        <ul>
          {fatos.map((f) => (
            <li key={f.id}>
              <span>{f.fato}</span>
              {admin && (
                <button type="button" className="link perigo" onClick={() => void apagar(f.id)}>
                  Apagar
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </details>
  );
}
