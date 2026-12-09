import { useCallback, useEffect, useMemo, useState } from 'react';
import { COLUNAS, dataBR, supabase, type Obra } from './db';
import {
  calcular,
  fmt,
  validar,
  type Classe,
  type Direcao,
  type Entrada,
  type Projeto,
  type Telhado,
} from './spda/calc';
import type { Leitura } from './spda/leitura';
import { Legenda, Planta, TIPOS } from './spda/Planta';
import { Situacao } from './Obras';

interface Form {
  cliente: string;
  endereco: string;
  comprimento: string;
  largura: string;
  altura: string;
  vaos: string;
  frente: Direcao;
  frenteAberta: boolean;
  telhado: Telhado;
  classe: Classe;
}

const VAZIO: Form = {
  cliente: '',
  endereco: '',
  comprimento: '',
  largura: '',
  altura: '',
  vaos: '0',
  frente: 'N',
  frenteAberta: false,
  telhado: 'duas_aguas',
  classe: 'III',
};

const numero = (s: string) => (s.trim() === '' ? Number.NaN : Number(s.trim().replace(',', '.')));
const texto = (n: number) => String(n).replace('.', ',');

function paraEntrada(f: Form): Entrada {
  return {
    comprimento: numero(f.comprimento),
    largura: numero(f.largura),
    altura: numero(f.altura),
    vaos: numero(f.vaos),
    frente: f.frente,
    frenteAberta: f.frenteAberta,
    telhado: f.telhado,
    classe: f.classe,
  };
}

function paraForm(o: Obra): Form {
  const d = o.dados;
  return {
    cliente: o.cliente,
    endereco: o.endereco,
    comprimento: texto(d.comprimento),
    largura: texto(d.largura),
    altura: texto(d.altura),
    vaos: String(d.vaos),
    frente: d.frente,
    frenteAberta: d.frenteAberta,
    telhado: d.telhado,
    classe: d.classe,
  };
}

// jsonb does not keep key order, so compare through the form
const chave = (f: Form) => JSON.stringify([f.cliente.trim(), f.endereco.trim(), paraEntrada(f)]);

export function Editor({ id }: { id: string | null }) {
  const [obra, setObra] = useState<Obra | null>(null);
  const [form, setForm] = useState<Form>(VAZIO);
  const [carregando, setCarregando] = useState(id !== null);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<{ erro: boolean; texto: string } | null>(null);

  useEffect(() => {
    if (id === null) return;
    void supabase
      .from('obras')
      .select(COLUNAS)
      .eq('id', id)
      .single()
      .then(({ data, error }) => {
        setCarregando(false);
        if (error) {
          setAviso({ erro: true, texto: 'Obra não encontrada' });
          return;
        }
        const o = data as Obra;
        setObra(o);
        setForm(paraForm(o));
      });
  }, [id]);

  const entrada = useMemo(() => paraEntrada(form), [form]);
  const erros = useMemo(() => validar(entrada), [entrada]);
  const projeto = useMemo<Projeto | null>(() => (erros.length > 0 ? null : calcular(entrada)), [entrada, erros]);
  const aprovada = obra?.status === 'aprovado';
  const alterada = obra === null || chave(form) !== chave(paraForm(obra));
  const podeSalvar = !aprovada && alterada && erros.length === 0 && form.cliente.trim() !== '' && !ocupado;

  function mudar<K extends keyof Form>(campo: K, valor: Form[K]) {
    setForm((f) => ({ ...f, [campo]: valor }));
    setAviso(null);
  }

  function aplicar(l: Leitura) {
    const achou = [l.comprimento, l.largura, l.altura, l.vaos, l.telhado, l.frente, l.frenteAberta].some((v) => v !== null);
    setForm((f) => ({
      ...f,
      comprimento: l.comprimento === null ? f.comprimento : texto(l.comprimento),
      largura: l.largura === null ? f.largura : texto(l.largura),
      altura: l.altura === null ? f.altura : texto(l.altura),
      vaos: l.vaos === null ? f.vaos : String(l.vaos),
      telhado: l.telhado ?? f.telhado,
      frente: l.frente ?? f.frente,
      frenteAberta: l.frenteAberta ?? f.frenteAberta,
    }));
    setAviso(
      achou
        ? { erro: false, texto: 'Medidas preenchidas pela leitura das fotos. Confira e salve.' }
        : { erro: true, texto: 'A leitura não achou medidas nas fotos. Preencha à mão.' },
    );
  }

  async function salvar() {
    if (!podeSalvar) return;
    setOcupado(true);
    const linha = { cliente: form.cliente.trim(), endereco: form.endereco.trim(), dados: entrada };
    const { data, error } = obra
      ? await supabase.from('obras').update(linha).eq('id', obra.id).select(COLUNAS).single()
      : await supabase.from('obras').insert(linha).select(COLUNAS).single();
    setOcupado(false);
    if (error) {
      setAviso({ erro: true, texto: 'Não foi possível salvar. Tente de novo.' });
      return;
    }
    const salva = data as Obra;
    if (!obra) {
      location.hash = `#/obra/${salva.id}`;
      return;
    }
    setObra(salva);
    setForm(paraForm(salva));
    setAviso({ erro: false, texto: 'Obra salva' });
  }

  async function aprovar() {
    if (!obra || alterada || !projeto) return;
    setOcupado(true);
    const { data, error } = await supabase
      .from('obras')
      .update({ status: 'aprovado' })
      .eq('id', obra.id)
      .select(COLUNAS)
      .single();
    setOcupado(false);
    if (error) {
      setAviso({
        erro: true,
        texto: error.message.includes('Somente') ? 'Só engenheiro ou admin pode aprovar' : 'Não foi possível aprovar',
      });
      return;
    }
    setObra(data as Obra);
    setAviso({ erro: false, texto: 'Projeto aprovado. Para mudar, crie uma nova revisão.' });
  }

  async function novaRevisao() {
    if (!obra) return;
    setOcupado(true);
    const { data, error } = await supabase
      .from('obras')
      .insert({
        cliente: obra.cliente,
        endereco: obra.endereco,
        dados: obra.dados,
        revisao: obra.revisao + 1,
        origem_id: obra.origem_id ?? obra.id,
      })
      .select('id')
      .single();
    setOcupado(false);
    if (error) {
      setAviso({ erro: true, texto: 'Não foi possível criar a revisão' });
      return;
    }
    location.hash = `#/obra/${(data as { id: string }).id}`;
  }

  async function excluir() {
    if (!obra) return;
    const pergunta = `Excluir a obra "${obra.cliente}" (rev. ${obra.revisao})? As fotos dela também serão apagadas. Não dá para desfazer.`;
    if (!confirm(pergunta)) return;
    setOcupado(true);
    const { data, error } = await supabase.from('obras').delete().eq('id', obra.id).select('id');
    if (error || data.length === 0) {
      setOcupado(false);
      setAviso({
        erro: true,
        texto:
          error?.code === '23503'
            ? 'Esta obra tem revisões. Exclua as revisões primeiro.'
            : error
              ? 'Não foi possível excluir. Tente de novo.'
              : 'Só o administrador pode excluir obras',
      });
      return;
    }
    // the record is gone first, so a failure here only leaves orphan files, never a project without photos
    const { data: fotos } = await supabase.storage.from('fotos').list(obra.id, { limit: 1000 });
    if (fotos && fotos.length > 0) await supabase.storage.from('fotos').remove(fotos.map((f) => `${obra.id}/${f.name}`));
    location.hash = '#/';
  }

  if (carregando) {
    return (
      <section className="pagina">
        <p className="sec">Carregando obra</p>
      </section>
    );
  }
  if (id !== null && obra === null) {
    return (
      <section className="pagina">
        <p className="erro">{aviso?.texto ?? 'Obra não encontrada'}</p>
        <a href="#/">Voltar para as obras</a>
      </section>
    );
  }

  const mostrarErros = erros.length > 0 && (form.comprimento !== '' || form.largura !== '' || form.altura !== '');

  return (
    <section className="pagina">
      <div className="cabecalho">
        <div>
          <a className="voltar" href="#/">
            Obras
          </a>
          <h1>{obra ? obra.cliente : 'Nova obra'}</h1>
          <p className="carimbo-linha">
            {obra ? `Rev. ${obra.revisao} · criada em ${dataBR(obra.criado_em)}` : 'Ainda não salva'}
            {projeto ? ` · classe ${projeto.entrada.classe} · ${projeto.descidas.length} descidas` : ''}
          </p>
        </div>
        <div className="acoes">
          {obra && (
            <button className="secundario perigo" onClick={() => void excluir()} disabled={ocupado}>
              Excluir
            </button>
          )}
          {obra && <Situacao status={obra.status} />}
          {obra && !alterada && projeto && (
            <a className="botao secundario" href={`#/obra/${obra.id}/prancha`}>
              Prancha
            </a>
          )}
          {aprovada ? (
            <button className="secundario" onClick={() => void novaRevisao()} disabled={ocupado}>
              Nova revisão
            </button>
          ) : (
            <>
              {obra && (
                <button className="secundario" onClick={() => void aprovar()} disabled={ocupado || alterada || !projeto}>
                  Aprovar
                </button>
              )}
              <button className="primario" onClick={() => void salvar()} disabled={!podeSalvar}>
                {ocupado ? 'Salvando' : 'Salvar'}
              </button>
            </>
          )}
        </div>
      </div>
      {aviso && (
        <p className={aviso.erro ? 'erro' : 'ok'} role="status">
          {aviso.texto}
        </p>
      )}
      <div className="grade">
        <div className="coluna fixa">
          <form className="painel formulario" onSubmit={(e) => e.preventDefault()}>
            <fieldset disabled={aprovada}>
              <legend>Obra</legend>
              <label>
                Cliente
                <input
                  name="cliente"
                  required
                  maxLength={200}
                  value={form.cliente}
                  onChange={(e) => mudar('cliente', e.target.value)}
                />
              </label>
              <label>
                Endereço
                <input
                  name="endereco"
                  maxLength={300}
                  value={form.endereco}
                  onChange={(e) => mudar('endereco', e.target.value)}
                />
              </label>
            </fieldset>
            <fieldset disabled={aprovada}>
              <legend>Barracão</legend>
              <div className="linha3">
                <Medida rotulo="Comprimento" nome="comprimento" valor={form.comprimento} mudar={(v) => mudar('comprimento', v)} />
                <Medida rotulo="Largura" nome="largura" valor={form.largura} mudar={(v) => mudar('largura', v)} />
                <Medida rotulo="Altura" nome="altura" valor={form.altura} mudar={(v) => mudar('altura', v)} />
              </div>
              <div className="linha2">
                <label>
                  Vãos no comprimento
                  <input name="vaos" inputMode="numeric" value={form.vaos} onChange={(e) => mudar('vaos', e.target.value)} />
                </label>
                <label>
                  Classe
                  <select name="classe" value={form.classe} onChange={(e) => mudar('classe', e.target.value as Classe)}>
                    {(['I', 'II', 'III', 'IV'] as const).map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label>
                Telhado
                <select name="telhado" value={form.telhado} onChange={(e) => mudar('telhado', e.target.value as Telhado)}>
                  <option value="duas_aguas">Duas águas, cumeeira no meio</option>
                  <option value="uma_agua">Uma água</option>
                  <option value="plano">Plano ou laje</option>
                </select>
              </label>
              <div className="linha2">
                <label>
                  Frente voltada para
                  <select name="frente" value={form.frente} onChange={(e) => mudar('frente', e.target.value as Direcao)}>
                    <option value="N">Norte</option>
                    <option value="S">Sul</option>
                    <option value="L">Leste</option>
                    <option value="O">Oeste</option>
                  </select>
                </label>
                <label className="marcar">
                  <input
                    name="frenteAberta"
                    type="checkbox"
                    checked={form.frenteAberta}
                    onChange={(e) => mudar('frenteAberta', e.target.checked)}
                  />
                  Frente aberta
                </label>
              </div>
              <p className="dica">Vãos: 0 se não souber. Classe informada à mão até a análise de risco (NBR 5419-2) entrar no sistema.</p>
            </fieldset>
            {mostrarErros && (
              <ul className="erros">
                {erros.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            )}
          </form>
          {obra && <Fotos obraId={obra.id} podeLer={!aprovada} aoLer={aplicar} />}
        </div>
        <div className="coluna">
          {projeto ? (
            <Resultado p={projeto} />
          ) : (
            <div className="painel vazio">
              <p>Preencha as medidas do barracão para gerar as plantas, a lista de material e a memória de cálculo</p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function Medida({ rotulo, nome, valor, mudar }: { rotulo: string; nome: string; valor: string; mudar: (v: string) => void }) {
  return (
    <label>
      {rotulo}
      <span className="com-unidade">
        <input name={nome} inputMode="decimal" value={valor} onChange={(e) => mudar(e.target.value)} />
        <span aria-hidden="true">m</span>
      </span>
    </label>
  );
}

function Resultado({ p }: { p: Projeto }) {
  return (
    <>
      {p.avisos.length > 0 && (
        <ul className="avisos">
          {p.avisos.map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>
      )}
      <div className="numeros">
        <Numero rotulo="Descidas" valor={String(p.descidas.length)} nota={`mínimo ${p.descidasMinimas}`} />
        <Numero rotulo="Quadro da malha" valor={`${fmt(p.celula.x)} × ${fmt(p.celula.y)}`} nota={`máximo ${p.malha} × ${p.malha} m`} />
        <Numero rotulo="Anel de aterramento" valor={`${fmt(p.anel.comprimento, 0)} m`} nota={`a ${fmt(p.anel.profundidade)} m de profundidade`} />
        <Numero rotulo="Captores" valor={String(p.captores.length)} nota="terminal aéreo de 600 mm" />
      </div>
      {TIPOS.map((t) => (
        <section key={t.tipo} className="painel">
          <h2>{t.titulo}</h2>
          <div className="rolagem">
            <Planta p={p} tipo={t.tipo} />
          </div>
          <Legenda tipo={t.tipo} />
        </section>
      ))}
      <section className="painel">
        <h2>Lista de material</h2>
        <TabelaMaterial p={p} />
      </section>
      <section className="painel">
        <h2>Memória de cálculo</h2>
        <Memoria p={p} />
      </section>
    </>
  );
}

function Numero({ rotulo, valor, nota }: { rotulo: string; valor: string; nota: string }) {
  return (
    <div className="numero">
      <span className="sec">{rotulo}</span>
      <strong className="mono">{valor}</strong>
      <span className="dica">{nota}</span>
    </div>
  );
}

export function TabelaMaterial({ p }: { p: Projeto }) {
  return (
    <table className="tabela compacta">
      <thead>
        <tr>
          <th>Item</th>
          <th className="num">Qtde</th>
          <th>Un.</th>
        </tr>
      </thead>
      <tbody>
        {p.material.map((m) => (
          <tr key={m.descricao}>
            <td>{m.descricao}</td>
            <td className="num mono">{m.quantidade ?? 'a definir'}</td>
            <td className="sec">{m.unidade}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function Memoria({ p }: { p: Projeto }) {
  return (
    <ol className="memoria">
      {p.memoria.map((m) => (
        <li key={m}>{m}</li>
      ))}
    </ol>
  );
}

/** Phone photos run 3-8 MB: shrink to 2048 px on the long edge, enough for the AI reading, before storing. */
async function reduzir(arquivo: File): Promise<{ dados: Blob; nome: string }> {
  const nome = arquivo.name.normalize('NFD').replace(/[^\w.-]+/g, '_');
  try {
    const imagem = await createImageBitmap(arquivo, { imageOrientation: 'from-image' });
    const escala = Math.min(1, 2048 / Math.max(imagem.width, imagem.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(imagem.width * escala);
    canvas.height = Math.round(imagem.height * escala);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('sem canvas');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(imagem, 0, 0, canvas.width, canvas.height);
    imagem.close();
    const dados = await new Promise<Blob | null>((pronto) => canvas.toBlob(pronto, 'image/jpeg', 0.85));
    if (!dados || dados.size >= arquivo.size) return { dados: arquivo, nome };
    return { dados, nome: `${nome.replace(/\.\w+$/, '')}.jpg` };
  } catch {
    return { dados: arquivo, nome };
  }
}

type RespostaLeitura = Leitura & { fotos: number; fora: number };

const CONFIANCA = { alta: 'alta', media: 'média', baixa: 'baixa' } as const;
const fotosTexto = (n: number) => `${n} ${n === 1 ? 'foto' : 'fotos'}`;

function Fotos({ obraId, podeLer, aoLer }: { obraId: string; podeLer: boolean; aoLer: (l: Leitura) => void }) {
  const [fotos, setFotos] = useState<{ caminho: string; url: string }[]>([]);
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [lendo, setLendo] = useState(false);
  const [leitura, setLeitura] = useState<RespostaLeitura | null>(null);

  async function ler() {
    setLendo(true);
    setErro('');
    try {
      const { data } = await supabase.auth.getSession();
      const resposta = await fetch('/api/analisar', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${data.session?.access_token ?? ''}` },
        body: JSON.stringify({ obra: obraId }),
      });
      const corpo = (await resposta.json().catch(() => null)) as RespostaLeitura | { erro: string } | null;
      if (!resposta.ok || corpo === null || 'erro' in corpo) {
        setErro(corpo !== null && 'erro' in corpo ? corpo.erro : 'A leitura falhou. Tente de novo.');
        return;
      }
      setLeitura(corpo);
      aoLer(corpo);
    } catch {
      setErro('Sem conexão com o servidor. Tente de novo.');
    } finally {
      setLendo(false);
    }
  }

  const carregar = useCallback(async () => {
    const { data, error } = await supabase.storage
      .from('fotos')
      .list(obraId, { limit: 100, sortBy: { column: 'name', order: 'asc' } });
    if (error) {
      setErro('Não foi possível listar as fotos');
      return;
    }
    const caminhos = data.filter((f) => f.id !== null).map((f) => `${obraId}/${f.name}`);
    if (caminhos.length === 0) {
      setFotos([]);
      return;
    }
    const { data: assinadas, error: erroUrl } = await supabase.storage.from('fotos').createSignedUrls(caminhos, 3600);
    if (erroUrl) {
      setErro('Não foi possível abrir as fotos');
      return;
    }
    setFotos(assinadas.flatMap((a) => (a.signedUrl && a.path ? [{ caminho: a.path, url: a.signedUrl }] : [])));
  }, [obraId]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  async function enviar(arquivos: File[]) {
    if (arquivos.length === 0) return;
    setEnviando(true);
    setErro('');
    let enviadas = 0;
    for (const arquivo of arquivos) {
      const { dados, nome } = await reduzir(arquivo);
      const { error } = await supabase.storage
        .from('fotos')
        .upload(`${obraId}/${Date.now()}-${nome}`, dados, { contentType: dados.type });
      if (error) {
        setErro(`Não foi possível enviar ${arquivo.name}`);
        break;
      }
      enviadas++;
    }
    setEnviando(false);
    await carregar();
    if (enviadas > 0 && podeLer) void ler();
  }

  return (
    <section className="painel">
      <div className="titulo-painel">
        <h2>Fotos</h2>
        {podeLer && fotos.length > 0 && (
          <button className="secundario pequeno" onClick={() => void ler()} disabled={lendo || enviando}>
            {lendo ? 'Lendo' : 'Ler fotos'}
          </button>
        )}
        <label className="botao secundario pequeno">
          {enviando ? 'Enviando' : 'Adicionar fotos'}
          <input
            className="oculto"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            disabled={enviando}
            onChange={(e) => {
              const lista = Array.from(e.target.files ?? []);
              e.target.value = '';
              void enviar(lista);
            }}
          />
        </label>
      </div>
      {erro && <p className="erro">{erro}</p>}
      {lendo && (
        <p className="dica" role="status">
          Lendo as fotos com IA. Leva até 1 minuto.
        </p>
      )}
      {leitura && !lendo && (
        <div className="leitura">
          <p className="sec">
            Leitura de {fotosTexto(leitura.fotos)} · confiança {CONFIANCA[leitura.confianca]}
            {leitura.fora > 0 ? ` · ${fotosTexto(leitura.fora)} de fora` : ''}
          </p>
          {leitura.observacoes.length > 0 && (
            <ul>
              {leitura.observacoes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      {fotos.length === 0 ? (
        <p className="dica">
          {podeLer ? 'Nenhuma foto ainda. Ao enviar, a IA lê as fotos e preenche as medidas.' : 'Nenhuma foto'}
        </p>
      ) : (
        <ul className="fotos">
          {fotos.map((f) => (
            <li key={f.caminho}>
              <a href={f.url} target="_blank" rel="noreferrer">
                <img src={f.url} alt="Foto da obra" loading="lazy" />
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
