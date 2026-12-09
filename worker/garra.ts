import { calcular, validar, type Entrada } from '../src/spda/calc';
import { lerMensagens, ultimaPergunta } from '../src/conversa';

export interface EnvGarra {
  SUPABASE_URL: string;
  SUPABASE_PUBLISHABLE_KEY: string;
  ANTHROPIC_API_KEY?: string;
  /** Worker secret, set in the Cloudflare dashboard. Missing = IA Garra chat off. */
  MANUS_API_KEY?: string;
}

const MANUS = 'https://api.manus.ai/v2';
// Manus project "IA Garra": its instruction (docs/ai/garra-instruction.md) applies to every task created in it.
const PROJETO = '725Ui4Q9wUbt2kSFWdb6XB';
const TAREFA = /^[A-Za-z0-9]{8,64}$/;
const MAX_PERGUNTA = 4000;
// shortcut: the newest 100 projects and the first 300 facts go into each new conversation; summarize when the company outgrows that
const MAX_OBRAS = 100;
const MAX_FATOS = 300;
const FUSO = 'America/Sao_Paulo';
const PAPEIS: Record<string, [string, string]> = {
  admin: ['administrador', 'administradores'],
  engenheiro: ['engenheiro', 'engenheiros'],
  tecnico: ['técnico', 'técnicos'],
};
const TELHADOS: Record<string, string> = { duas_aguas: 'duas águas', uma_agua: 'uma água', plano: 'plano' };

interface ObraBanco {
  cliente: string;
  endereco: string;
  status: string;
  revisao: number;
  criado_em: string;
  atualizado_em: string;
  aprovado_em: string | null;
  dados: Entrada;
}

class ErroManus extends Error {
  constructor(
    readonly status: number,
    mensagem: string,
  ) {
    super(mensagem);
  }
}

const responder = (corpo: object, status = 200) => Response.json(corpo, { status, headers: { 'cache-control': 'no-store' } });
const falha = (erro: string, status: number) => responder({ erro }, status);

/**
 * POST {mensagem, tarefa?}: starts a conversation (task in the Manus project, with a snapshot of the system) or continues one.
 * GET ?tarefa=&desde=: the answer written so far and whether Manus finished.
 */
export async function garra(request: Request, env: EnvGarra): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'POST') return falha('Método não permitido', 405);
  const chave = env.MANUS_API_KEY;
  if (!chave) return falha('A IA Garra ainda não foi ligada: falta a chave do Manus no Cloudflare', 503);
  const token = /^Bearer (\S+)$/.exec(request.headers.get('authorization') ?? '')?.[1];
  if (!token) return falha('Entre de novo no sistema', 401);

  // The user's own token: Row Level Security decides what the Garra gets to see.
  const banco = (caminho: string) =>
    fetch(`${env.SUPABASE_URL}/rest/v1/${caminho}`, {
      headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY, authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(10_000),
    });
  const inicio = Date.now();
  const membros = await banco('membros?select=user_id,papel').catch(() => null);
  if (membros?.status === 401) return falha('Sua sessão expirou. Entre de novo', 401);
  if (!membros?.ok) return falha('O banco não respondeu. Tente de novo', 502);
  const equipe = (await membros.json()) as { user_id: string; papel: string }[];
  const papel = equipe.find((m) => m.user_id === usuario(token))?.papel;
  if (!papel) return falha('Seu usuário não faz parte da equipe', 403);
  const msBanco = Date.now() - inicio;

  const manus = async (metodo: string, corpo?: object) => {
    const resposta = await fetch(`${MANUS}/${metodo}`, {
      method: corpo ? 'POST' : 'GET',
      headers: { 'x-manus-api-key': chave, 'content-type': 'application/json' },
      body: corpo ? JSON.stringify(corpo) : undefined,
      signal: AbortSignal.timeout(30_000),
    });
    const dados = (await resposta.json().catch(() => null)) as Record<string, unknown> | null;
    if (!resposta.ok || dados?.ok !== true) {
      const detalhe = (dados?.error as { message?: string } | undefined)?.message ?? '';
      throw new ErroManus(resposta.status, `${metodo}: ${detalhe}`);
    }
    return dados;
  };

  try {
    if (request.method === 'GET') {
      const busca = new URL(request.url).searchParams;
      const tarefa = busca.get('tarefa') ?? '';
      const desde = Number(busca.get('desde'));
      if (!TAREFA.test(tarefa) || !Number.isFinite(desde)) return falha('Conversa inválida', 400);
      const pagina = await manus(`task.listMessages?task_id=${tarefa}`);
      return responder(lerMensagens(pagina.messages, desde));
    }

    const corpo = (await request.json().catch(() => null)) as { mensagem?: unknown; tarefa?: unknown } | null;
    const mensagem = typeof corpo?.mensagem === 'string' ? corpo.mensagem.trim() : '';
    if (!mensagem || mensagem.length > MAX_PERGUNTA) return falha(`Escreva a pergunta, com até ${MAX_PERGUNTA} caracteres`, 400);
    const anterior = corpo?.tarefa;
    if (anterior !== undefined && (typeof anterior !== 'string' || !TAREFA.test(anterior))) {
      return falha('Conversa inválida', 400);
    }

    const enviadaEm = Date.now();
    let tarefa: string;
    let url: string | undefined;
    if (anterior) {
      await manus('task.sendMessage', { task_id: anterior, message: { content: mensagem } });
      tarefa = anterior;
    } else {
      const contexto = await retrato(banco, env, papel, equipe, msBanco);
      const criada = await manus('task.create', {
        project_id: PROJETO,
        message: { content: `${contexto}\n\nPERGUNTA\n${mensagem}` },
      });
      tarefa = String(criada.task_id);
      url = typeof criada.task_url === 'string' ? criada.task_url : undefined;
    }
    // The answer is whatever Manus writes after this question; its own timestamp avoids clock differences.
    const pagina = await manus(`task.listMessages?task_id=${tarefa}`);
    const desde = ultimaPergunta(pagina.messages);
    // 10 s covers clock differences; an older user message is the previous question, not yet replaced by this one
    return responder({ tarefa, url, desde: desde !== null && desde >= enviadaEm - 10_000 ? desde : enviadaEm - 2_000 });
  } catch (erro) {
    return erroManus(erro);
  }
}

function erroManus(erro: unknown): Response {
  console.error('garra', erro);
  if (!(erro instanceof ErroManus)) return falha('A IA Garra não respondeu. Tente de novo', 502);
  if (erro.status === 401 || erro.status === 403) return falha('O Manus recusou a chave salva no Cloudflare. Confira a chave', 503);
  if (erro.status === 402) return falha('Os créditos do Manus acabaram', 503);
  if (erro.status === 404) return falha('Essa conversa não existe mais no Manus. Comece uma nova', 404);
  if (erro.status === 429) return falha('Muitas perguntas ao mesmo tempo. Espere um minuto e tente de novo', 429);
  return falha('A IA Garra não respondeu. Tente de novo', 502);
}

/** The JWT subject. PostgREST has just verified this token's signature, so its payload can be trusted. */
function usuario(token: string): string | undefined {
  try {
    const parte = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return (JSON.parse(atob(parte)) as { sub?: string }).sub;
  } catch {
    return undefined;
  }
}

async function retrato(
  banco: (caminho: string) => Promise<Response>,
  env: EnvGarra,
  papel: string,
  equipe: { papel: string }[],
  msBanco: number,
): Promise<string> {
  const ler = async <T,>(caminho: string): Promise<T | null> => {
    const resposta = await banco(caminho).catch(() => null);
    return resposta?.ok ? ((await resposta.json()) as T) : null;
  };
  const [obras, fatos] = await Promise.all([
    ler<ObraBanco[]>(
      `obras?select=cliente,endereco,status,revisao,criado_em,atualizado_em,aprovado_em,dados&order=criado_em.desc&limit=${MAX_OBRAS}`,
    ),
    ler<{ fato: string }[]>(`conhecimento?select=fato&order=criado_em.asc&limit=${MAX_FATOS}`),
  ]);
  const agora = new Date().toLocaleString('pt-BR', { timeZone: FUSO, dateStyle: 'short', timeStyle: 'short' });
  const contagem = Object.entries(PAPEIS)
    .map(([chave, [um, varios]]) => {
      const n = equipe.filter((m) => m.papel === chave).length;
      return `${n} ${n === 1 ? um : varios}`;
    })
    .join(', ');
  return [
    `DADOS DO SISTEMA GARRA (retrato de ${agora}, horário de Brasília)`,
    `Quem pergunta: ${PAPEIS[papel]?.[0] ?? papel}`,
    `Equipe com acesso: ${contagem}`,
    `Saúde do sistema: banco ok (${msBanco} ms); leitura de fotos por IA ${env.ANTHROPIC_API_KEY ? 'ligada' : 'desligada, falta a chave no Cloudflare'}; obras ${obras ? 'lidas' : 'NÃO LIDAS, erro no banco'}; conhecimento ${fatos ? 'lido' : 'NÃO LIDO, erro no banco'}`,
    '',
    `OBRAS (${obras?.length ?? 0}${obras?.length === MAX_OBRAS ? ', só as mais recentes' : ''}, mais novas primeiro)`,
    ...(obras ?? []).map(descrever),
    '',
    'CONHECIMENTO GUARDADO (fatos confirmados pela empresa)',
    ...(fatos?.length ? fatos.map((f) => `- ${f.fato}`) : ['- nenhum ainda']),
  ].join('\n');
}

function descrever(o: ObraBanco): string {
  const data = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { timeZone: FUSO });
  const partes = [
    o.cliente,
    o.endereco || 'sem endereço',
    `${o.status === 'aprovado' ? 'aprovada' : 'rascunho'}, revisão ${o.revisao}`,
    `criada ${data(o.criado_em)}, alterada ${data(o.atualizado_em)}${o.aprovado_em ? `, aprovada ${data(o.aprovado_em)}` : ''}`,
  ];
  try {
    const e = o.dados;
    const problemas = validar(e);
    if (problemas.length > 0) {
      partes.push(`medidas incompletas: ${problemas.join('; ')}`);
    } else {
      const p = calcular(e);
      const n = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
      partes.push(
        `${n(e.comprimento)} × ${n(e.largura)} × ${n(e.altura)} m, ${e.vaos ? `${e.vaos} vãos` : 'vãos não informados'}, telhado ${TELHADOS[e.telhado] ?? e.telhado}, classe ${e.classe}`,
        `${p.descidas.length} descidas, ${p.captores.length} captores, ${p.hastes.length} hastes, anel de ${n(Math.round(p.anel.comprimento))} m`,
        `material: ${p.material.map((m) => `${m.descricao} ${m.quantidade === null ? 'a definir' : `${m.quantidade} ${m.unidade}`}`).join('; ')}`,
      );
      if (p.avisos.length > 0) partes.push(`avisos: ${p.avisos.join('; ')}`);
    }
  } catch {
    partes.push('medidas ilegíveis');
  }
  return `- ${partes.join(' | ')}`;
}
