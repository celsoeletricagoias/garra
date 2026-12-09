import { useEffect, useState } from 'react';
import { COLUNAS, dataBR, supabase, type Obra } from './db';
import { calcular, validar } from './spda/calc';
import { Legenda, Planta, TIPOS } from './spda/Planta';
import { Memoria, TabelaMaterial } from './Editor';
import logo from './assets/logo-garra.webp?inline';

const NOTAS = [
  'Anel em cabo de cobre nu 50 mm², enterrado a 0,50 m e a cerca de 1,00 m das paredes.',
  'Uma haste 5/8" × 2,40 m por descida, ligada ao anel com solda exotérmica.',
  'Caixa de inspeção 30 × 30 cm com tampa em cada descida, para medição.',
  'Medir a resistência de aterramento depois da instalação. Valor recomendado: abaixo de 10 Ω.',
];

export function Prancha({ id }: { id: string }) {
  const [obra, setObra] = useState<Obra | null>(null);
  const [erro, setErro] = useState('');

  useEffect(() => {
    void supabase
      .from('obras')
      .select(COLUNAS)
      .eq('id', id)
      .single()
      .then(({ data, error }) => {
        if (error) setErro('Obra não encontrada');
        else setObra(data as Obra);
      });
  }, [id]);

  if (erro) {
    return (
      <div className="centro">
        <p className="erro">{erro}</p>
      </div>
    );
  }
  return obra ? <PranchaView obra={obra} /> : null;
}

export function PranchaView({ obra }: { obra: Obra }) {
  if (validar(obra.dados).length > 0) {
    return (
      <div className="centro">
        <p className="erro">Os dados desta obra estão incompletos</p>
      </div>
    );
  }
  const p = calcular(obra.dados);
  return (
    <div className="prancha">
      <div className="barra-prancha nao-imprimir">
        <a href={`#/obra/${obra.id}`}>Voltar para a obra</a>
        <span className="dica">A3 paisagem, 3 folhas</span>
        <button className="primario" onClick={() => print()}>
          Imprimir ou salvar PDF
        </button>
      </div>
      {TIPOS.map((t, i) => (
        <article key={t.tipo} className="folha">
          <div className="folha-desenho">
            <Planta p={p} tipo={t.tipo} />
          </div>
          <aside className="folha-lado">
            <h2>{t.titulo}</h2>
            <Legenda tipo={t.tipo} />
            {i === 0 && (
              <>
                <h3>Lista de material</h3>
                <TabelaMaterial p={p} />
              </>
            )}
            {i === 1 && (
              <>
                <h3>Notas</h3>
                <ol className="notas">
                  {NOTAS.map((n) => (
                    <li key={n}>{n}</li>
                  ))}
                </ol>
              </>
            )}
            {i === 2 && (
              <>
                <h3>Memória de cálculo</h3>
                <Memoria p={p} />
              </>
            )}
            <Carimbo obra={obra} titulo={t.titulo} folha={i + 1} />
          </aside>
        </article>
      ))}
    </div>
  );
}

function Carimbo({ obra, titulo, folha }: { obra: Obra; titulo: string; folha: number }) {
  return (
    <table className="carimbo">
      <tbody>
        <tr>
          <td colSpan={4} className="carimbo-logo">
            <img src={logo} alt="Garra Manutenção Elétrica e Impressão Digital" />
          </td>
        </tr>
        <tr>
          <th>Projeto</th>
          <td colSpan={3}>SPDA, ABNT NBR 5419, classe {obra.dados.classe}</td>
        </tr>
        <tr>
          <th>Cliente</th>
          <td colSpan={3}>{obra.cliente}</td>
        </tr>
        <tr>
          <th>Local</th>
          <td colSpan={3}>{obra.endereco || '—'}</td>
        </tr>
        <tr>
          <th>Folha</th>
          <td>{titulo}</td>
          <th>Nº</th>
          <td className="mono">{folha}/3</td>
        </tr>
        <tr>
          <th>Revisão</th>
          <td className="mono">{obra.revisao}</td>
          <th>Data</th>
          <td className="mono">{dataBR(obra.aprovado_em ?? obra.criado_em)}</td>
        </tr>
        <tr>
          <th>Situação</th>
          <td>{obra.status === 'aprovado' ? 'Aprovado' : 'Rascunho'}</td>
          <th>Escala</th>
          <td>Sem escala, cotas em m</td>
        </tr>
        <tr className="assinatura">
          <th>Responsável técnico</th>
          <td colSpan={3} />
        </tr>
      </tbody>
    </table>
  );
}
