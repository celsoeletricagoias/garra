import type { ReactNode } from 'react';
import { fmt, type Descida, type Direcao, type Projeto } from './calc';

export type TipoPlanta = 'baixa' | 'aterramento' | 'captacao';

export const TIPOS: readonly { tipo: TipoPlanta; titulo: string }[] = [
  { tipo: 'baixa', titulo: 'Planta baixa' },
  { tipo: 'aterramento', titulo: 'Planta de aterramento' },
  { tipo: 'captacao', titulo: 'Planta de captação' },
];

const COBRE = '#a0521d';
const TERRA = '#3d6b47';
const TINTA = '#171717';

const LARGURA = 1000;
const MARGEM_X = 72;
const MARGEM_TOPO = 72;
// room under the building for the dimension chains each plan draws there
const MARGEM_BASE: Record<TipoPlanta, number> = { baixa: 96, aterramento: 64, captacao: 32 };
const ALTURA_MAX = 560;
// rotation of the north arrow when the front (drawn at the top) faces each direction
const NORTE: Record<Direcao, number> = { N: 0, L: -90, S: 180, O: 90 };
const DIRECAO: Record<Direcao, string> = { N: 'norte', S: 'sul', L: 'leste', O: 'oeste' };

/** One plan sheet drawn from the shared model, so the three plans can never disagree. */
export function Planta({ p, tipo }: { p: Projeto; tipo: TipoPlanta }) {
  const { comprimento: L, largura: W, frente, frenteAberta } = p.entrada;
  const a = p.anel.afastamento;
  const s = Math.min((LARGURA - 2 * MARGEM_X) / (L + 2 * a), ALTURA_MAX / (W + 2 * a));
  const ox = (LARGURA - (L + 2 * a) * s) / 2;
  const altura = Math.round(MARGEM_TOPO + (W + 2 * a) * s + MARGEM_BASE[tipo]);
  const X = (x: number) => ox + (x + a) * s;
  const Y = (y: number) => MARGEM_TOPO + (W + a - y) * s;

  // D tags sit inside the building, next to their marker
  const tag = (d: Descida) => {
    // beside the marker, never centred on it, so a conductor through the point does not cross the text
    const fim = d.x === L;
    const dy = d.y === 0 ? -10 : d.y === W ? 20 : 4;
    return (
      <text key={`t${d.id}`} x={X(d.x) + (fim ? -8 : 8)} y={Y(d.y) + dy} textAnchor={fim ? 'end' : 'start'} className="tag">
        {d.id}
      </text>
    );
  };

  const cotaH = (xs: number[], y: number, chave: string) => (
    <g className="cota" key={chave}>
      <line x1={X(xs[0])} y1={y} x2={X(xs[xs.length - 1])} y2={y} />
      {xs.map((x, i) => (
        <line key={i} x1={X(x) - 4} y1={y + 4} x2={X(x) + 4} y2={y - 4} />
      ))}
      {xs.slice(1).map((x, i) =>
        X(x) - X(xs[i]) >= 48 ? (
          <text key={`v${i}`} x={(X(x) + X(xs[i])) / 2} y={y - 6} textAnchor="middle">
            {fmt(x - xs[i])}
          </text>
        ) : null,
      )}
    </g>
  );

  const cotaV = (ys: number[], x: number, chave: string) => (
    <g className="cota" key={chave}>
      <line x1={x} y1={Y(ys[0])} x2={x} y2={Y(ys[ys.length - 1])} />
      {ys.map((y, i) => (
        <line key={i} x1={x - 4} y1={Y(y) + 4} x2={x + 4} y2={Y(y) - 4} />
      ))}
      {ys.slice(1).map((y, i) => {
        const meio = (Y(y) + Y(ys[i])) / 2;
        return Y(ys[i]) - Y(y) >= 48 ? (
          <text key={`v${i}`} x={x - 6} y={meio} textAnchor="middle" transform={`rotate(-90 ${x - 6} ${meio})`}>
            {fmt(y - ys[i])}
          </text>
        ) : null;
      })}
    </g>
  );

  const predio = (
    <rect x={X(0)} y={Y(W)} width={L * s} height={W * s} className={tipo === 'baixa' ? 'predio' : 'predio claro'} />
  );
  const anel = (classe: string) => (
    <rect x={X(-a)} y={Y(W + a)} width={(L + 2 * a) * s} height={(W + 2 * a) * s} className={classe} />
  );

  let conteudo: ReactNode;
  if (tipo === 'baixa') {
    const fundo = p.descidas.filter((d) => d.y === 0).map((d) => d.x);
    conteudo = (
      <>
        {predio}
        {p.pilares.flatMap((x) =>
          [0, W].map((y) => <rect key={`p${x}-${y}`} x={X(x) - 3} y={Y(y) - 3} width={6} height={6} className="pilar" />),
        )}
        {anel('anel tracejado')}
        {p.hastes.map((h, i) => (
          <circle key={`h${i}`} cx={X(h.x)} cy={Y(h.y)} r={4} className="haste" />
        ))}
        {p.descidas.map((d) => (
          <rect key={d.id} x={X(d.x) - 5} y={Y(d.y) - 5} width={10} height={10} className="descida" />
        ))}
        {p.descidas.map(tag)}
        {fundo.length > 2 && cotaH(fundo, Y(-a) + 28, 'fundo')}
        {cotaH([0, L], Y(-a) + (fundo.length > 2 ? 64 : 28), 'total')}
        {cotaV([0, W], X(-a) - 28, 'largura')}
      </>
    );
  } else if (tipo === 'aterramento') {
    conteudo = (
      <>
        {predio}
        {anel('anel')}
        {p.descidas.map((d, i) => (
          <line key={`l${d.id}`} x1={X(d.x)} y1={Y(d.y)} x2={X(p.hastes[i].x)} y2={Y(p.hastes[i].y)} className="ligacao" />
        ))}
        {p.descidas.map((d) => (
          <rect key={d.id} x={X(d.x) - 5} y={Y(d.y) - 5} width={10} height={10} className="caixa" />
        ))}
        {p.hastes.map((h, i) => (
          <circle key={`h${i}`} cx={X(h.x)} cy={Y(h.y)} r={5} className="haste" />
        ))}
        {p.descidas.map(tag)}
        {cotaH([-a, L + a], Y(-a) + 32, 'anel-x')}
        {cotaV([-a, W + a], X(-a) - 28, 'anel-y')}
      </>
    );
  } else {
    const cumeeira = p.cumeeira;
    conteudo = (
      <>
        {predio}
        {p.transversais.map((x) => (
          <line key={`t${x}`} x1={X(x)} y1={Y(0)} x2={X(x)} y2={Y(W)} className="condutor" />
        ))}
        {p.longitudinais.map((y) => (
          <line
            key={`l${y}`}
            x1={X(0)}
            y1={Y(y)}
            x2={X(L)}
            y2={Y(y)}
            className={cumeeira !== null && Math.abs(y - cumeeira) < 1e-9 ? 'condutor cumeeira' : 'condutor'}
          />
        ))}
        <rect x={X(0)} y={Y(W)} width={L * s} height={W * s} className="condutor perimetro" />
        {p.captores.map((c, i) => (
          <circle key={`c${i}`} cx={X(c.x)} cy={Y(c.y)} r={5} className="captor" />
        ))}
        {/* drawn after the captors so a descent under a captor still shows */}
        {p.descidas.map((d) => (
          <rect key={d.id} x={X(d.x) - 3} y={Y(d.y) - 3} width={6} height={6} className="descida-cap" />
        ))}
        {p.descidas.map(tag)}
        {cotaH([0, ...p.transversais, L], Y(W + a) - 12, 'transversais')}
        {cotaV([0, ...p.longitudinais, W], X(L + a) + 28, 'longitudinais')}
      </>
    );
  }

  const titulo = TIPOS.find((t) => t.tipo === tipo)?.titulo ?? '';
  return (
    <svg className="desenho" viewBox={`0 0 ${LARGURA} ${altura}`} role="img" aria-label={`${titulo}, ${fmt(L)} × ${fmt(W)} m`}>
      <text x={X(L / 2)} y={Y(W + a) - 40} textAnchor="middle" className="nota-desenho">
        Frente {DIRECAO[frente]}
        {frenteAberta ? ', aberta' : ''}
      </text>
      <g transform={`translate(${LARGURA - 36} 40) rotate(${NORTE[frente]})`} className="norte">
        <line x1={0} y1={14} x2={0} y2={-8} />
        <path d="M0 -18 L-5 -8 L5 -8 Z" />
        <text x={0} y={-22} textAnchor="middle" transform={`rotate(${-NORTE[frente]} 0 -26)`}>
          N
        </text>
      </g>
      {conteudo}
    </svg>
  );
}

const MARCAS = {
  descida: <rect x={9} y={1} width={10} height={10} fill={COBRE} />,
  pilar: <rect x={11} y={3} width={6} height={6} fill="#525252" />,
  anelTracejado: <line x1={0} y1={6} x2={28} y2={6} stroke={TERRA} strokeWidth={1.5} strokeDasharray="6 4" />,
  anel: <line x1={0} y1={6} x2={28} y2={6} stroke={TERRA} strokeWidth={2.5} />,
  haste: <circle cx={14} cy={6} r={4.5} fill="#fff" stroke={TERRA} strokeWidth={2} />,
  caixa: <rect x={9} y={1} width={10} height={10} fill="#fff" stroke={TINTA} strokeWidth={1.5} />,
  ligacao: <line x1={0} y1={6} x2={28} y2={6} stroke={TERRA} strokeWidth={1.5} />,
  condutor: <line x1={0} y1={6} x2={28} y2={6} stroke={COBRE} strokeWidth={2} />,
  cumeeira: <line x1={0} y1={6} x2={28} y2={6} stroke={COBRE} strokeWidth={2} strokeDasharray="10 4" />,
  captor: <circle cx={14} cy={6} r={4.5} fill="#fff" stroke={COBRE} strokeWidth={2} />,
  descidaCap: <rect x={11} y={3} width={6} height={6} fill={TINTA} />,
};

const LEGENDAS: Record<TipoPlanta, [ReactNode, string][]> = {
  baixa: [
    [MARCAS.descida, 'Descida, cabo de cobre nu 35 mm²'],
    [MARCAS.pilar, 'Pilar da estrutura'],
    [MARCAS.anelTracejado, 'Anel de aterramento, enterrado'],
    [MARCAS.haste, 'Haste de aterramento 5/8" × 2,40 m'],
  ],
  aterramento: [
    [MARCAS.anel, 'Anel, cabo de cobre nu 50 mm² a 0,50 m de profundidade'],
    [MARCAS.haste, 'Haste 5/8" × 2,40 m com solda exotérmica'],
    [MARCAS.caixa, 'Caixa de inspeção 30 × 30 cm com tampa'],
    [MARCAS.ligacao, 'Ligação da descida ao anel'],
  ],
  captacao: [
    [MARCAS.condutor, 'Malha, cabo de cobre nu 35 mm² sobre as telhas'],
    [MARCAS.cumeeira, 'Condutor da cumeeira'],
    [MARCAS.captor, 'Captor terminal aéreo de 600 mm'],
    [MARCAS.descidaCap, 'Ponto de descida'],
  ],
};

export function Legenda({ tipo }: { tipo: TipoPlanta }) {
  return (
    <ul className="legenda">
      {LEGENDAS[tipo].map(([marca, texto]) => (
        <li key={texto}>
          <svg width={28} height={12} aria-hidden="true">
            {marca}
          </svg>
          {texto}
        </li>
      ))}
    </ul>
  );
}
