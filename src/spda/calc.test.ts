import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcular, posicoes, validar, type Entrada } from './calc.ts';

// Golden case #1 (docs/spec/reference/exemplo-01-barracao-51x15): 51 x 15 x 9 m, 10 bays, open north front, class III.
const exemplo01: Entrada = {
  comprimento: 51,
  largura: 15,
  altura: 9,
  vaos: 10,
  frente: 'N',
  frenteAberta: true,
  telhado: 'duas_aguas',
  classe: 'III',
};
const r2 = (v: number) => Math.round(v * 100) / 100;

test('golden case #1: barracão 51 x 15 x 9 m, class III', () => {
  const p = calcular(exemplo01);
  assert.equal(p.perimetro, 132);
  assert.equal(p.descidasMinimas, 9);
  assert.equal(p.descidas.length, 10);
  assert.deepEqual(
    p.descidas.filter((d) => d.y === 0).map((d) => r2(d.x)),
    [0, 10.2, 25.5, 40.8, 51],
  );
  assert.deepEqual(
    p.descidas.map((d) => d.id),
    ['D1', 'D2', 'D3', 'D4', 'D5', 'D6', 'D7', 'D8', 'D9', 'D10'],
  );
  assert.deepEqual(p.transversais.map(r2), [12.75, 25.5, 38.25]);
  assert.deepEqual(p.longitudinais, [7.5]);
  assert.equal(p.cumeeira, 7.5);
  assert.deepEqual(p.celula, { x: 12.75, y: 7.5 });
  assert.equal(r2(p.cabos.captacao), 228);
  assert.equal(r2(p.cabos.descidas), 90);
  assert.equal(r2(p.anel.comprimento), 140);
  assert.equal(p.hastes.length, 10);
  assert.equal(p.captores.length, 15);
  assert.equal(p.conectores, 21);
  assert.deepEqual(
    p.material.slice(0, 3).map((m) => m.quantidade),
    [240, 95, 160],
  );
  assert.deepEqual(p.avisos, []);
});

test('without the 20 % tolerance the long side needs 5 gaps of 10.2 m', () => {
  assert.deepEqual(posicoes(51, 15, 15, 5.1).map(r2), [0, 10.2, 20.4, 30.6, 40.8, 51]);
});

test('unknown bays: even spacing and a warning for the open front', () => {
  const p = calcular({ ...exemplo01, vaos: 0 });
  assert.deepEqual(
    p.descidas.filter((d) => d.y === 0).map((d) => r2(d.x)),
    [0, 12.75, 25.5, 38.25, 51],
  );
  assert.equal(p.avisos.length, 1);
});

test('wide flat roof: longitudinal conductors and down conductors on the short sides', () => {
  const p = calcular({ ...exemplo01, largura: 40, telhado: 'plano', vaos: 0, frenteAberta: false });
  assert.deepEqual(p.longitudinais.map(r2), [13.33, 26.67]);
  assert.equal(p.cumeeira, null);
  assert.ok(p.descidas.some((d) => d.x === 0 && d.y > 0 && d.y < 40));
  assert.ok(p.descidas.length >= p.descidasMinimas);
  assert.ok(p.celula.x <= p.malha && p.celula.y <= p.malha);
});

test('bays wider than the allowed spacing: warning, no snapping', () => {
  const p = calcular({ ...exemplo01, comprimento: 45, vaos: 3, classe: 'I' }); // 15 m bays, limit 12 m
  assert.equal(p.avisos.length, 1);
  assert.ok(p.descidas.length >= p.descidasMinimas);
});

test('invalid input is rejected', () => {
  assert.ok(validar({ ...exemplo01, altura: 25 }).length > 0);
  assert.ok(validar({ ...exemplo01, comprimento: Number.NaN }).length > 0);
  assert.ok(validar({ ...exemplo01, vaos: 2 }).length > 0); // 25.5 m bays
  assert.ok(validar({ ...exemplo01, vaos: 1.5 }).length > 0);
  assert.deepEqual(validar(exemplo01), []);
  assert.throws(() => calcular({ ...exemplo01, largura: 0 }));
});
