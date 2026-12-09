// Pure helpers for the IA Garra chat, shared by the Worker (worker/garra.ts) and the panel (src/Garra.tsx).

export type Estado = 'rodando' | 'pronto';

/** One entry of Manus GET /v2/task.listMessages; only the fields the chat reads. */
interface MensagemManus {
  type?: string;
  timestamp?: string | number;
  assistant_message?: { content?: unknown };
  status_update?: { agent_status?: string };
}

const lista = (mensagens: unknown): MensagemManus[] =>
  (Array.isArray(mensagens) ? (mensagens as MensagemManus[]) : [])
    .filter((m) => Number.isFinite(Number(m.timestamp)))
    .sort((a, b) => Number(b.timestamp) - Number(a.timestamp));

/** Timestamp (Manus clock, ms) of the newest user message, or null when none is listed yet. */
export function ultimaPergunta(mensagens: unknown): number | null {
  const m = lista(mensagens).find((m) => m.type === 'user_message');
  return m ? Number(m.timestamp) : null;
}

/** What Manus wrote after the question sent at `desde`, and whether it has stopped working on it. */
export function lerMensagens(mensagens: unknown, desde: number): { estado: Estado; texto: string } {
  const depois = lista(mensagens).filter((m) => Number(m.timestamp) > desde);
  const texto = depois
    .filter((m) => m.type === 'assistant_message' && typeof m.assistant_message?.content === 'string')
    .map((m) => (m.assistant_message?.content as string).trim())
    .filter(Boolean)
    .reverse()
    .join('\n\n');
  // any status other than running (stopped, waiting for the user, error) ends this turn
  const status = depois.find((m) => m.type === 'status_update')?.status_update?.agent_status;
  return { estado: status !== undefined && status !== 'running' ? 'pronto' : 'rodando', texto };
}

/** Heading the IA Garra instruction (docs/ai/garra-instruction.md) puts before new company facts. */
const TITULO_FATOS = /PARA ACRESCENTAR AO CONHECIMENTO DA GARRA/i;

/** Splits a Garra answer into the text to show and the new company facts it proposes to keep. */
export function separarConhecimento(texto: string): { resposta: string; fatos: string[] } {
  const linhas = texto.split('\n');
  const titulo = linhas.findIndex((l) => TITULO_FATOS.test(l));
  if (titulo < 0) return { resposta: texto.trim(), fatos: [] };
  const fatos = linhas
    .slice(titulo + 1)
    .map((l) => l.replace(/\*\*/g, '').replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim())
    .filter((l) => l.length > 0 && l.length <= 500)
    .slice(0, 10);
  return { resposta: linhas.slice(0, titulo).join('\n').trim(), fatos };
}
