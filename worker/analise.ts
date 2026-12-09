import Anthropic from '@anthropic-ai/sdk';
import { ESQUEMA, INSTRUCOES, limpar } from '../src/spda/leitura';

export interface EnvAnalise {
  SUPABASE_URL: string;
  SUPABASE_PUBLISHABLE_KEY: string;
  /** Worker secret, set in the Cloudflare dashboard. Missing = photo reading off. */
  ANTHROPIC_API_KEY?: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_FOTOS = 8;
/** The Messages API rejects images over 5 MB. */
const MAX_BYTES = 5 * 1024 * 1024;

const falha = (status: number, erro: string) =>
  Response.json({ erro }, { status, headers: { 'cache-control': 'no-store' } });

interface Objeto {
  name: string;
  id: string | null;
  metadata: { size?: number } | null;
}

/** POST /api/analisar {obra}: reads the job photos with Claude and returns the proposed form values. */
export async function analisar(request: Request, env: EnvAnalise): Promise<Response> {
  if (request.method !== 'POST') return falha(405, 'Use POST');
  if (!env.ANTHROPIC_API_KEY) return falha(503, 'A leitura por IA ainda não foi ligada: falta a chave da IA no Cloudflare');
  const token = /^Bearer (\S+)$/.exec(request.headers.get('authorization') ?? '')?.[1];
  if (!token) return falha(401, 'Entre no sistema de novo');
  const corpo = (await request.json().catch(() => null)) as { obra?: unknown } | null;
  const obra = corpo?.obra;
  if (typeof obra !== 'string' || !UUID.test(obra)) return falha(400, 'Obra inválida');

  // Every Supabase call carries the user's token, so RLS decides what this request may see.
  const supabase = (caminho: string, corpoJson?: unknown) =>
    fetch(`${env.SUPABASE_URL}${caminho}`, {
      method: corpoJson === undefined ? 'GET' : 'POST',
      headers: {
        apikey: env.SUPABASE_PUBLISHABLE_KEY,
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
      },
      body: corpoJson === undefined ? undefined : JSON.stringify(corpoJson),
    });

  const linhas = await supabase(`/rest/v1/obras?id=eq.${obra}&select=id`);
  if (linhas.status === 401) return falha(401, 'Entre no sistema de novo');
  if (!linhas.ok) return falha(502, 'Não foi possível consultar a obra');
  if (((await linhas.json()) as unknown[]).length === 0) return falha(404, 'Obra não encontrada');

  const lista = await supabase('/storage/v1/object/list/fotos', {
    prefix: obra,
    limit: 100,
    sortBy: { column: 'created_at', order: 'desc' },
  });
  if (!lista.ok) return falha(502, 'Não foi possível listar as fotos');
  const arquivos = ((await lista.json()) as Objeto[]).filter((o) => o.id !== null);
  const fotos = arquivos.filter((o) => (o.metadata?.size ?? 0) <= MAX_BYTES).slice(0, MAX_FOTOS);
  if (fotos.length === 0) {
    return falha(422, arquivos.length > 0 ? 'As fotos são grandes demais: envie de novo pelo sistema' : 'Envie fotos da obra primeiro');
  }

  const assinadas = await supabase('/storage/v1/object/sign/fotos', {
    expiresIn: 600,
    paths: fotos.map((f) => `${obra}/${f.name}`),
  });
  if (!assinadas.ok) return falha(502, 'Não foi possível abrir as fotos');
  const urls = ((await assinadas.json()) as { signedURL: string | null }[]).flatMap((a) =>
    a.signedURL ? [`${env.SUPABASE_URL}/storage/v1${a.signedURL}`] : [],
  );

  const claude = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  let resposta: Anthropic.Beta.BetaMessage;
  try {
    resposta = await claude.beta.messages.create({
      model: 'claude-opus-5-5',
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'high', format: { type: 'json_schema', schema: ESQUEMA } },
      system: INSTRUCOES,
      messages: [
        {
          role: 'user',
          content: [
            ...urls.map((url) => ({ type: 'image' as const, source: { type: 'url' as const, url } })),
            { type: 'text', text: `${urls.length} foto(s) da mesma obra. Leia os parâmetros.` },
          ],
        },
      ],
    });
  } catch (erro) {
    console.error('analisar: claude', erro);
    if (erro instanceof Anthropic.AuthenticationError) return falha(503, 'A chave da IA no Cloudflare não vale: confira');
    if (erro instanceof Anthropic.RateLimitError) return falha(429, 'A IA está ocupada. Tente de novo em 1 minuto.');
    if (erro instanceof Anthropic.BadRequestError) {
      return falha(502, 'A IA recusou o pedido. Confira o crédito da conta Anthropic e o log do Worker.');
    }
    return falha(502, 'A IA não respondeu. Tente de novo.');
  }

  if (resposta.stop_reason === 'refusal') return falha(422, 'A IA não leu estas fotos. Preencha as medidas à mão.');
  const texto = resposta.content.find((b) => b.type === 'text');
  if (resposta.stop_reason !== 'end_turn' || !texto) {
    console.error('analisar: resposta incompleta', resposta.stop_reason);
    return falha(502, 'A leitura não terminou. Tente de novo.');
  }
  let bruto: unknown;
  try {
    bruto = JSON.parse(texto.text);
  } catch {
    return falha(502, 'A leitura veio em formato inesperado. Tente de novo.');
  }
  return Response.json(
    { ...limpar(bruto), fotos: urls.length, fora: arquivos.length - fotos.length },
    { headers: { 'cache-control': 'no-store' } },
  );
}
