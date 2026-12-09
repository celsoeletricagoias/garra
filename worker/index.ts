import { analisar, type EnvAnalise } from './analise';
import { garra, type EnvGarra } from './garra';
import { ARQUIVOS } from './arquivos';

type Env = EnvAnalise & EnvGarra;

const TIPOS: Record<string, string> = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
  svg: 'image/svg+xml',
};

export default {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/api/health') {
      const supabase = await ping(env).then(
        () => 'ok',
        (erro: unknown) => {
          console.error('health: supabase', erro);
          return 'erro';
        },
      );
      const ok = supabase === 'ok';
      return Response.json(
        { status: ok ? 'ok' : 'degradado', supabase, hora: new Date().toISOString() },
        { status: ok ? 200 : 503, headers: { 'cache-control': 'no-store' } },
      );
    }
    if (url.pathname === '/api/analisar') return analisar(request, env);
    if (url.pathname === '/api/garra') return garra(request, env);
    if (url.pathname.startsWith('/api/')) return Response.json({ erro: 'não encontrado' }, { status: 404 });
    return arquivo(url.pathname, env);
  },

  // Daily: keeps the free Supabase project from pausing after 7 days without requests.
  async scheduled(_controle, env): Promise<void> {
    await ping(env);
  },
} satisfies ExportedHandler<Env>;

function arquivo(pathname: string, env: Env): Response {
  // any other path gets the app shell: routing happens in the hash
  const caminho = ARQUIVOS.has(pathname) ? pathname : '/index.html';
  const supabase = new URL(env.SUPABASE_URL).host;
  return new Response(ARQUIVOS.get(caminho), {
    headers: {
      'content-type': TIPOS[caminho.slice(caminho.lastIndexOf('.') + 1)] ?? 'application/octet-stream',
      // file names under /assets/ carry a content hash
      'cache-control': caminho.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
      'x-content-type-options': 'nosniff',
      'x-frame-options': 'DENY',
      'referrer-policy': 'strict-origin-when-cross-origin',
      'permissions-policy': 'camera=(), microphone=(), geolocation=()',
      'content-security-policy': `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://${supabase}; connect-src 'self' https://${supabase} wss://${supabase}; frame-ancestors 'none'; base-uri 'self'; form-action 'self'`,
    },
  });
}

async function ping(env: Env): Promise<void> {
  const resposta = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/ping`, {
    headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY },
    signal: AbortSignal.timeout(5000),
  });
  if (!resposta.ok) throw new Error(`Supabase respondeu ${resposta.status}`);
}
