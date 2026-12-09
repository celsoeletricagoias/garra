interface Env {
  ASSETS: Fetcher;
  SUPABASE_URL: string;
  SUPABASE_PUBLISHABLE_KEY: string;
}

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
    if (url.pathname.startsWith('/api/')) return Response.json({ erro: 'não encontrado' }, { status: 404 });
    return env.ASSETS.fetch(request);
  },

  // Daily: keeps the free Supabase project from pausing after 7 days without requests.
  async scheduled(_controle, env): Promise<void> {
    await ping(env);
  },
} satisfies ExportedHandler<Env>;

async function ping(env: Env): Promise<void> {
  const resposta = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/ping`, {
    headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY },
    signal: AbortSignal.timeout(5000),
  });
  if (!resposta.ok) throw new Error(`Supabase respondeu ${resposta.status}`);
}
