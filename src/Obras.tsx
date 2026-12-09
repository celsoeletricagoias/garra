import { useEffect, useState } from 'react';
import { COLUNAS, dataBR, supabase, type Obra } from './db';
import { fmt } from './spda/calc';

export function Obras() {
  const [obras, setObras] = useState<Obra[] | null>(null);
  const [erro, setErro] = useState('');

  useEffect(() => {
    void supabase
      .from('obras')
      .select(COLUNAS)
      .order('criado_em', { ascending: false })
      .limit(200)
      .then(({ data, error }) => {
        if (error) setErro('Não foi possível carregar as obras');
        else setObras(data as Obra[]);
      });
  }, []);

  return (
    <section className="pagina">
      <div className="cabecalho">
        <h1>Obras</h1>
        <a className="botao primario" href="#/obra/nova">
          Nova obra
        </a>
      </div>
      {erro && <p className="erro">{erro}</p>}
      {obras?.length === 0 && (
        <div className="painel vazio">
          <p>Nenhuma obra ainda. Cadastre a primeira para gerar as plantas, a lista de material e a prancha.</p>
        </div>
      )}
      {obras && obras.length > 0 && (
        <table className="tabela">
          <thead>
            <tr>
              <th>Cliente</th>
              <th className="opcional">Endereço</th>
              <th className="num">Medidas (m)</th>
              <th className="opcional">Classe</th>
              <th>Situação</th>
              <th className="num opcional">Rev.</th>
              <th className="num opcional">Criada em</th>
            </tr>
          </thead>
          <tbody>
            {obras.map((o) => (
              <tr key={o.id} onClick={() => (location.hash = `#/obra/${o.id}`)}>
                <td>
                  <a href={`#/obra/${o.id}`}>{o.cliente}</a>
                </td>
                <td className="sec opcional">{o.endereco || '—'}</td>
                <td className="num mono">
                  {fmt(Number(o.dados.comprimento))} × {fmt(Number(o.dados.largura))} × {fmt(Number(o.dados.altura))}
                </td>
                <td className="mono opcional">{o.dados.classe}</td>
                <td>
                  <Situacao status={o.status} />
                </td>
                <td className="num mono opcional">{o.revisao}</td>
                <td className="num mono opcional">{dataBR(o.criado_em)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

export function Situacao({ status }: { status: Obra['status'] }) {
  return <span className={`situacao ${status}`}>{status === 'aprovado' ? 'Aprovado' : 'Rascunho'}</span>;
}
