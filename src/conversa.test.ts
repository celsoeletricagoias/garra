import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lerMensagens, separarConhecimento, ultimaPergunta } from './conversa.ts';

// Shape of a real Manus task.listMessages page (newest first), trimmed.
const pagina = [
  { type: 'status_update', timestamp: '1796850201029', status_update: { agent_status: 'stopped' } },
  { type: 'assistant_message', timestamp: '1796850200593', assistant_message: { content: 'Resposta 2', delivery_kind: 'result' } },
  { type: 'assistant_message', timestamp: '1796850199000', assistant_message: { content: 'Lendo os dados' } },
  { type: 'status_update', timestamp: '1796850197704', status_update: { agent_status: 'running' } },
  { type: 'user_message', timestamp: '1796850196960', user_message: { content: 'Pergunta 2' } },
  { type: 'status_update', timestamp: '1796850100000', status_update: { agent_status: 'stopped' } },
  { type: 'assistant_message', timestamp: '1796850090000', assistant_message: { content: 'Resposta 1' } },
  { type: 'user_message', timestamp: '1796850080000', user_message: { content: 'Pergunta 1' } },
];

test('reads only the answer to the latest question, in order', () => {
  const desde = ultimaPergunta(pagina);
  assert.equal(desde, 1796850196960);
  assert.deepEqual(lerMensagens(pagina, desde ?? 0), { estado: 'pronto', texto: 'Lendo os dados\n\nResposta 2' });
});

test('keeps waiting while Manus runs and ignores the previous turn', () => {
  const rodando = pagina.slice(2);
  assert.deepEqual(lerMensagens(rodando, 1796850196960), { estado: 'rodando', texto: 'Lendo os dados' });
  assert.deepEqual(lerMensagens(pagina.slice(4), 1796850196960), { estado: 'rodando', texto: '' });
  assert.deepEqual(lerMensagens('lixo', 0), { estado: 'rodando', texto: '' });
});

test('splits the facts the Garra proposes to keep', () => {
  const { resposta, fatos } = separarConhecimento(
    'Anotado.\n\n**PARA ACRESCENTAR AO CONHECIMENTO DA GARRA**\n- A empresa fica em Goiânia.\n2) O prazo padrão é 10 dias.\n',
  );
  assert.equal(resposta, 'Anotado.');
  assert.deepEqual(fatos, ['A empresa fica em Goiânia.', 'O prazo padrão é 10 dias.']);
  assert.deepEqual(separarConhecimento(' Só a resposta. '), { resposta: 'Só a resposta.', fatos: [] });
});
