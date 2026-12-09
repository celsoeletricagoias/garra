// Photo reading: the AI looks at the job photos and proposes the form values. Used by the Worker and the editor.
import type { Direcao, Telhado } from './calc';

export type Confianca = 'alta' | 'media' | 'baixa';

/** null = the photos gave no basis for that value. */
export interface Leitura {
  comprimento: number | null;
  largura: number | null;
  altura: number | null;
  vaos: number | null;
  telhado: Telhado | null;
  frente: Direcao | null;
  frenteAberta: boolean | null;
  confianca: Confianca;
  observacoes: string[];
}

const TELHADOS: readonly Telhado[] = ['duas_aguas', 'uma_agua', 'plano'];
const DIRECOES: readonly Direcao[] = ['N', 'S', 'L', 'O'];
const CONFIANCAS: readonly Confianca[] = ['alta', 'media', 'baixa'];

const nulo = { type: 'null' } as const;
const talvez = (esquema: object) => ({ anyOf: [esquema, nulo] });

/** JSON schema for structured output (no numeric limits: the API does not take them, limpar() checks instead). */
export const ESQUEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['comprimento', 'largura', 'altura', 'vaos', 'telhado', 'frente', 'frenteAberta', 'confianca', 'observacoes'],
  properties: {
    comprimento: talvez({ type: 'number' }),
    largura: talvez({ type: 'number' }),
    altura: talvez({ type: 'number' }),
    vaos: talvez({ type: 'integer' }),
    telhado: talvez({ type: 'string', enum: TELHADOS }),
    frente: talvez({ type: 'string', enum: DIRECOES }),
    frenteAberta: talvez({ type: 'boolean' }),
    confianca: { type: 'string', enum: CONFIANCAS },
    observacoes: { type: 'array', items: { type: 'string' } },
  },
};

export const INSTRUCOES = `You read photos of one building sent by the field team of an electrical company in Brazil that designs lightning protection systems (SPDA, ABNT NBR 5419) for rectangular sheds (barracões, galpões). From the photos, fill in the parameters the design needs.

Parameters:
- comprimento: length in metres of the front side, which is a long side of the building.
- largura: width in metres, the side perpendicular to the front.
- altura: height in metres from the ground to the edge of the roof where the down conductors start (eave or parapet), not the ridge.
- vaos: number of bays along the front side, that is the spaces between its columns (columns minus one).
- telhado: duas_aguas (gable roof, ridge in the middle along the length), uma_agua (single slope) or plano (flat roof or slab).
- frenteAberta: true when the front side has no wall (open shed), false when it is closed.
- frente: the compass direction the front faces (N, S, L for east, O for west), only when a photo shows it, such as a north arrow on a map or plan or a written note.

The photos may show the building outside or inside, hand sketches or plans with written dimensions, a tape measure, or a satellite map screenshot with a scale bar. Written or measured values win over estimates. To estimate, use objects of known size in the photos, such as a standard door (2.10 m high, 0.80 to 0.90 m wide), a person (about 1.70 m), a car (about 4.5 m long), a concrete block course (0.20 m) or roofing sheets, and say which one you used. Use null when the photos give no basis for a value; never invent one.

confianca: alta when the main dimensions are written or measured in the photos, media when estimated from clear references, baixa otherwise.
observacoes: 2 to 6 short notes in Brazilian Portuguese, one per finding, saying where each value came from and what the team should measure on site to confirm it. Decimal comma in numbers, no greetings.`;

const medida = (v: unknown) =>
  typeof v === 'number' && Number.isFinite(v) && v > 0 && v < 1000 ? Math.round(v * 100) / 100 : null;

const daLista = <T extends string>(lista: readonly T[], v: unknown): T | null =>
  lista.includes(v as T) ? (v as T) : null;

/** Model output is checked like any input from outside: anything unexpected becomes null. */
export function limpar(bruto: unknown): Leitura {
  const o = (typeof bruto === 'object' && bruto !== null ? bruto : {}) as Record<string, unknown>;
  const vaos = o.vaos;
  return {
    comprimento: medida(o.comprimento),
    largura: medida(o.largura),
    altura: medida(o.altura),
    vaos: typeof vaos === 'number' && Number.isInteger(vaos) && vaos >= 0 && vaos <= 100 ? vaos : null,
    telhado: daLista(TELHADOS, o.telhado),
    frente: daLista(DIRECOES, o.frente),
    frenteAberta: typeof o.frenteAberta === 'boolean' ? o.frenteAberta : null,
    confianca: daLista(CONFIANCAS, o.confianca) ?? 'baixa',
    observacoes: Array.isArray(o.observacoes)
      ? o.observacoes
          .filter((n): n is string => typeof n === 'string' && n.trim() !== '')
          .slice(0, 8)
          .map((n) => n.trim().slice(0, 300))
      : [],
  };
}
