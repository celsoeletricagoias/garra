// Dev-only screens for local checks without a login: App only calls this when import.meta.env.DEV is true.
import { Moldura } from './App';
import { Editor } from './Editor';
import { PranchaView } from './Prancha';
import type { Obra } from './db';

const OBRA: Obra = {
  id: '00000000-0000-0000-0000-000000000000',
  cliente: 'Armazém de grãos, exemplo 01',
  endereco: 'Zona rural',
  dados: {
    comprimento: 51,
    largura: 15,
    altura: 9,
    vaos: 10,
    frente: 'N',
    frenteAberta: true,
    telhado: 'duas_aguas',
    classe: 'III',
  },
  status: 'rascunho',
  revisao: 0,
  origem_id: null,
  criado_em: '2026-12-09T12:00:00Z',
  aprovado_em: null,
};

export function demo(hash: string) {
  if (hash === '#/prancha') return <PranchaView obra={OBRA} />;
  if (hash === '#/obra') {
    return (
      <Moldura email="demo" papel="admin">
        <Editor id={OBRA.id} />
      </Moldura>
    );
  }
  return (
    <Moldura email="demo" papel="admin">
      <Editor id={null} />
    </Moldura>
  );
}
