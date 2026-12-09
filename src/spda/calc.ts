// SPDA sizing for a rectangular shed (barracão) per ABNT NBR 5419-3.
// Table values come from the 2015 edition: confirm them against the company's 2025 copy before signing projects.

export type Classe = 'I' | 'II' | 'III' | 'IV';
export type Telhado = 'duas_aguas' | 'uma_agua' | 'plano';
export type Direcao = 'N' | 'S' | 'L' | 'O';

/** Building data. x runs along the length (front and back sides), y along the width; the front side is y = largura. */
export interface Entrada {
  comprimento: number;
  largura: number;
  altura: number;
  /** Bays along the length; 0 = unknown, so down conductors are not snapped to columns. */
  vaos: number;
  frente: Direcao;
  frenteAberta: boolean;
  telhado: Telhado;
  classe: Classe;
}

export interface Ponto {
  x: number;
  y: number;
}

export interface Descida extends Ponto {
  id: string;
}

export interface ItemMaterial {
  descricao: string;
  /** null = quantity rule not defined yet */
  quantidade: number | null;
  unidade: string;
}

export interface Projeto {
  entrada: Entrada;
  malha: number;
  espacamento: number;
  perimetro: number;
  descidasMinimas: number;
  descidas: Descida[];
  pilares: number[];
  transversais: number[];
  longitudinais: number[];
  cumeeira: number | null;
  celula: { x: number; y: number };
  captores: Ponto[];
  anel: { afastamento: number; profundidade: number; comprimento: number };
  hastes: Ponto[];
  cabos: { captacao: number; descidas: number; aterramento: number };
  conectores: number;
  material: ItemMaterial[];
  memoria: string[];
  avisos: string[];
}

export const CLASSES: Record<Classe, { malha: number; espacamento: number }> = {
  I: { malha: 5, espacamento: 10 },
  II: { malha: 10, espacamento: 10 },
  III: { malha: 15, espacamento: 15 },
  IV: { malha: 20, espacamento: 20 },
};
/** NBR 5419-3:2015, note to table 4: down-conductor spacing may exceed the typical value by up to 20 %. */
export const TOLERANCIA_ESPACAMENTO = 0.2;
/** NBR 5419-3:2015, 5.4.3: ring electrode about 1 m from the walls, at least 0.5 m deep. */
export const AFASTAMENTO_ANEL = 1;
export const PROFUNDIDADE_ANEL = 0.5;
/** Company margin on cable lengths for cuts and splices (to confirm with the engineer). */
export const SOBRA = 0.05;
/** Above 20 m the norm adds ring conductors along the height: out of scope for version 1. */
export const ALTURA_MAXIMA = 20;

const EPS = 1e-6;
const CLASSES_VALIDAS: readonly string[] = ['I', 'II', 'III', 'IV'];
const TELHADOS: readonly string[] = ['duas_aguas', 'uma_agua', 'plano'];
const DIRECOES: readonly string[] = ['N', 'S', 'L', 'O'];

export function fmt(n: number, casas = 2): string {
  return n.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

export function validar(e: Entrada): string[] {
  const erros: string[] = [];
  const faixa = (valor: number, min: number, max: number, nome: string) => {
    if (!Number.isFinite(valor) || valor < min || valor > max) {
      erros.push(`${nome}: informe entre ${fmt(min, 0)} e ${fmt(max, 0)} m.`);
    }
  };
  faixa(e.comprimento, 3, 300, 'Comprimento');
  faixa(e.largura, 3, 150, 'Largura');
  faixa(e.altura, 2, ALTURA_MAXIMA, 'Altura');
  if (!Number.isInteger(e.vaos) || e.vaos < 0 || e.vaos > 100) {
    erros.push('Vãos: informe um número inteiro entre 0 e 100.');
  } else if (e.vaos > 0 && Number.isFinite(e.comprimento)) {
    const vao = e.comprimento / e.vaos;
    if (vao < 2 || vao > 20) {
      erros.push(`Vão de ${fmt(vao)} m fora do comum (2 a 20 m): confira o comprimento e o número de vãos.`);
    }
  }
  if (typeof e.frenteAberta !== 'boolean') erros.push('Informe se a frente é aberta.');
  if (!CLASSES_VALIDAS.includes(e.classe)) erros.push('Classe inválida.');
  if (!TELHADOS.includes(e.telhado)) erros.push('Tipo de telhado inválido.');
  if (!DIRECOES.includes(e.frente)) erros.push('Direção da frente inválida.');
  return erros;
}

export function maiorTrecho(pos: number[]): number {
  let maior = 0;
  for (let i = 1; i < pos.length; i++) maior = Math.max(maior, pos[i] - pos[i - 1]);
  return maior;
}

function encaixar(ideal: number, passo: number, primeiraMetade: boolean): number {
  const b = ideal / passo;
  const f = Math.floor(b + EPS);
  // a tie goes toward the nearer end, so the shorter gaps sit at the corners
  if (Math.abs(b - f - 0.5) < EPS) return (primeiraMetade ? f : f + 1) * passo;
  return Math.round(b) * passo;
}

/** Down-conductor positions along a side (both ends included), every gap ≤ limite, snapped to columns when passo is given. */
export function posicoes(comp: number, espacamento: number, limite: number, passo: number | null): number[] {
  for (let trechos = Math.max(1, Math.ceil(comp / espacamento - EPS)); ; trechos++) {
    const pos = [0];
    for (let k = 1; k < trechos; k++) {
      const ideal = (k * comp) / trechos;
      pos.push(passo === null ? ideal : encaixar(ideal, passo, 2 * k < trechos));
    }
    pos.push(comp);
    const unicos = pos.filter((v, i) => i === 0 || v - pos[i - 1] > EPS);
    if (maiorTrecho(unicos) <= limite + EPS) return unicos;
    // using every column always fits because the caller only snaps when passo ≤ limite
    if (passo === null || trechos > comp / passo + 1) throw new Error('Sem posição válida para as descidas.');
  }
}

export function calcular(e: Entrada): Projeto {
  const erros = validar(e);
  if (erros.length > 0) throw new Error(erros.join(' '));

  const { comprimento: L, largura: W, altura: H } = e;
  const { malha, espacamento } = CLASSES[e.classe];
  const limite = espacamento * (1 + TOLERANCIA_ESPACAMENTO);
  const memoria: string[] = [];
  const avisos: string[] = [];

  memoria.push(
    `Classe ${e.classe}: malha de no máximo ${fmt(malha, 0)} × ${fmt(malha, 0)} m e descidas a cada ${fmt(espacamento, 0)} m ` +
      `(até ${fmt(limite, 0)} m com a tolerância de ${fmt(TOLERANCIA_ESPACAMENTO * 100, 0)} %).`,
  );

  const perimetro = 2 * (L + W);
  const descidasMinimas = Math.max(2, Math.ceil(perimetro / espacamento - EPS));
  memoria.push(`Perímetro = 2 × (${fmt(L)} + ${fmt(W)}) = ${fmt(perimetro)} m.`);
  memoria.push(
    `Descidas mínimas = ${fmt(perimetro)} ÷ ${fmt(espacamento, 0)} = ${fmt(perimetro / espacamento)} → ${descidasMinimas}.`,
  );

  // Down conductors
  const vao = e.vaos > 0 ? L / e.vaos : null;
  const pilares = vao === null ? [] : Array.from({ length: e.vaos + 1 }, (_, i) => i * vao);
  let passo = vao;
  if (passo !== null && passo > limite + EPS) {
    avisos.push(`Vão de ${fmt(passo)} m maior que ${fmt(limite)} m: algumas descidas ficam fora dos pilares.`);
    passo = null;
  }
  if (e.frenteAberta && vao === null) {
    avisos.push('Frente aberta: as descidas da frente precisam ficar nos pilares. Informe o número de vãos.');
  }
  const xs = posicoes(L, espacamento, limite, passo);
  const ys = posicoes(W, espacamento, limite, null);
  memoria.push(
    `Lados de ${fmt(L)} m: ${plural(xs.length - 1, 'trecho', 'trechos')}` +
      (passo === null ? '' : ` nos pilares (vão de ${fmt(passo)} m)`) +
      `, descidas em ${xs.map((v) => fmt(v)).join(' / ')} m; maior trecho ${fmt(maiorTrecho(xs))} m ✓.`,
  );
  memoria.push(
    ys.length > 2
      ? `Lados de ${fmt(W)} m: ${ys.length - 1} trechos, descidas em ${ys.map((v) => fmt(v)).join(' / ')} m.`
      : `Lados de ${fmt(W)} m: ${fmt(W)} ≤ ${fmt(espacamento, 0)} m, só as descidas das quinas.`,
  );
  const pontos: Ponto[] = [
    ...xs.map((x) => ({ x, y: 0 })),
    ...ys.slice(1, -1).map((y) => ({ x: L, y })),
    ...[...xs].reverse().map((x) => ({ x, y: W })),
    ...ys.slice(1, -1).reverse().map((y) => ({ x: 0, y })),
  ];
  const descidas: Descida[] = pontos.map((p, i) => ({ ...p, id: `D${i + 1}` }));
  // the sum of per-side ceilings already covers the minimum; kept as a guard
  if (descidas.length < descidasMinimas) avisos.push(`Só ${descidas.length} descidas para um mínimo de ${descidasMinimas}.`);
  memoria.push(
    `Total: ${descidas.length} descidas (mínimo ${descidasMinimas}) ✓, numeradas a partir da quina do fundo, à esquerda.`,
  );

  // Air termination (mesh)
  const nx = Math.ceil(L / malha - EPS);
  const ny = e.telhado === 'duas_aguas' ? 2 * Math.ceil(W / 2 / malha - EPS) : Math.ceil(W / malha - EPS);
  const transversais = Array.from({ length: nx - 1 }, (_, i) => ((i + 1) * L) / nx);
  const longitudinais = Array.from({ length: ny - 1 }, (_, i) => ((i + 1) * W) / ny);
  const cumeeira = e.telhado === 'duas_aguas' ? W / 2 : null;
  const celula = { x: L / nx, y: W / ny };
  memoria.push(
    `Captação: ${plural(transversais.length, 'transversal', 'transversais')}` +
      (transversais.length > 0 ? ` a cada ${fmt(celula.x)} m` : '') +
      (longitudinais.length > 0
        ? `, ${plural(longitudinais.length, 'condutor', 'condutores')} ao longo do comprimento` +
          (cumeeira === null ? '' : ` (cumeeira em ${fmt(cumeeira)} m)`)
        : '') +
      ` → quadros de ${fmt(celula.x)} × ${fmt(celula.y)} m (máximo ${fmt(malha, 0)} × ${fmt(malha, 0)}) ✓.`,
  );
  const captacao = perimetro + longitudinais.length * L + transversais.length * W;
  memoria.push(
    `Cabo de captação = ${fmt(perimetro)} + ${longitudinais.length} × ${fmt(L)} + ${transversais.length} × ${fmt(W)} = ` +
      `${fmt(captacao)} m (medido em planta).`,
  );
  const captores: Ponto[] = [
    { x: 0, y: 0 },
    { x: L, y: 0 },
    { x: L, y: W },
    { x: 0, y: W },
    ...transversais.flatMap((x) => [
      { x, y: 0 },
      { x, y: W },
    ]),
    ...longitudinais.flatMap((y) => [
      { x: 0, y },
      { x: L, y },
    ]),
    ...(cumeeira === null ? [] : transversais.map((x) => ({ x, y: cumeeira }))),
  ];
  memoria.push(
    `Captores de 600 mm: ${captores.length} (quinas, pontas dos condutores da malha` +
      `${cumeeira === null ? '' : ' e cruzamentos na cumeeira'}). Regra a confirmar com o engenheiro.`,
  );

  // Grounding ring
  const a = AFASTAMENTO_ANEL;
  const anelComprimento = 2 * (L + 2 * a + (W + 2 * a));
  const hastes: Ponto[] = descidas.map((d) => ({
    x: d.x === 0 ? -a : d.x === L ? L + a : d.x,
    y: d.y === 0 ? -a : d.y === W ? W + a : d.y,
  }));
  const ligacoes = descidas.reduce((soma, d, i) => soma + Math.hypot(hastes[i].x - d.x, hastes[i].y - d.y), 0);
  const aterramento = anelComprimento + ligacoes;
  memoria.push(
    `Anel a ${fmt(a)} m das paredes, ${fmt(PROFUNDIDADE_ANEL)} m de profundidade = 2 × (${fmt(L + 2 * a)} + ` +
      `${fmt(W + 2 * a)}) = ${fmt(anelComprimento)} m.`,
  );
  memoria.push(`Hastes: 1 por descida = ${descidas.length}. Ligações das descidas ao anel = ${fmt(ligacoes)} m.`);
  const cabosDescidas = descidas.length * H;
  memoria.push(`Cabo de descida = ${descidas.length} × ${fmt(H)} = ${fmt(cabosDescidas)} m.`);

  // Bill of materials
  const conectores =
    2 * transversais.length + 2 * longitudinais.length + transversais.length * longitudinais.length + descidas.length;
  const comSobra = (m: number) => Math.ceil(m * (1 + SOBRA) - EPS);
  memoria.push(`Cabos da lista de material com ${fmt(SOBRA * 100, 0)} % de sobra para cortes e emendas.`);
  const n = descidas.length;
  const material: ItemMaterial[] = [
    { descricao: 'Cabo de cobre nu 35 mm² (captação)', quantidade: comSobra(captacao), unidade: 'm' },
    { descricao: 'Cabo de cobre nu 35 mm² (descidas)', quantidade: comSobra(cabosDescidas), unidade: 'm' },
    { descricao: 'Cabo de cobre nu 50 mm² (anel e ligações)', quantidade: comSobra(aterramento), unidade: 'm' },
    { descricao: 'Haste de aterramento 5/8" × 2,40 m', quantidade: n, unidade: 'pç' },
    { descricao: 'Caixa de inspeção 30 × 30 cm com tampa', quantidade: n, unidade: 'pç' },
    { descricao: 'Captor terminal aéreo 600 mm', quantidade: captores.length, unidade: 'pç' },
    { descricao: 'Solda exotérmica haste × anel', quantidade: n, unidade: 'pç' },
    { descricao: 'Conector de derivação e cruzamento', quantidade: conectores, unidade: 'pç' },
    { descricao: 'Suporte e presilha de fixação do cabo', quantidade: null, unidade: 'pç' },
  ];

  return {
    entrada: e,
    malha,
    espacamento,
    perimetro,
    descidasMinimas,
    descidas,
    pilares,
    transversais,
    longitudinais,
    cumeeira,
    celula,
    captores,
    anel: { afastamento: a, profundidade: PROFUNDIDADE_ANEL, comprimento: anelComprimento },
    hastes,
    cabos: { captacao, descidas: cabosDescidas, aterramento },
    conectores,
    material,
    memoria,
    avisos,
  };
}
