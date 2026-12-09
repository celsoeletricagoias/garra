import assert from 'node:assert/strict';
import { test } from 'node:test';
import { limpar } from './leitura.ts';

test('keeps a well-formed reading, rounded to centimetres', () => {
  const l = limpar({
    comprimento: 51.004,
    largura: 15,
    altura: 9,
    vaos: 10,
    telhado: 'duas_aguas',
    frente: null,
    frenteAberta: false,
    confianca: 'media',
    observacoes: [' Comprimento pela contagem de 10 vãos de 5,1 m ', ''],
  });
  assert.deepEqual(l, {
    comprimento: 51,
    largura: 15,
    altura: 9,
    vaos: 10,
    telhado: 'duas_aguas',
    frente: null,
    frenteAberta: false,
    confianca: 'media',
    observacoes: ['Comprimento pela contagem de 10 vãos de 5,1 m'],
  });
});

test('turns anything unexpected into null', () => {
  const l = limpar({
    comprimento: -3,
    largura: '15',
    altura: Number.NaN,
    vaos: 2.5,
    telhado: 'cupula',
    frente: 'NE',
    frenteAberta: 'sim',
    confianca: 'total',
    observacoes: 'texto solto',
  });
  assert.deepEqual(l, {
    comprimento: null,
    largura: null,
    altura: null,
    vaos: null,
    telhado: null,
    frente: null,
    frenteAberta: null,
    confianca: 'baixa',
    observacoes: [],
  });
  assert.equal(limpar(null).comprimento, null);
});
