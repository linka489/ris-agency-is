/**
 * Модульные тесты логики импорта (node:test).
 * Запуск: npm test
 */

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  A_CAMPAIGN,
  A_DATE,
  A_SPEND,
  pickFieldLoose,
  hasColumnForAliases,
  parseNumLoose,
  normalizeStatDate,
  parseCSVLine,
  parseCSVToRows,
  parseImportJSON
} = require('./import-utils');

describe('parseNumLoose', () => {
  it('парсит целое и дробное с точкой', () => {
    assert.equal(parseNumLoose('100'), 100);
    assert.equal(parseNumLoose('12.5'), 12.5);
  });

  it('поддерживает запятую как десятичный разделитель', () => {
    assert.equal(parseNumLoose('3,14'), 3.14);
    assert.equal(parseNumLoose('1 234,56'), 1234.56);
  });

  it('возвращает null для пустого и нечислового ввода', () => {
    assert.equal(parseNumLoose(''), null);
    assert.equal(parseNumLoose(null), null);
    assert.equal(parseNumLoose('abc'), null);
  });
});

describe('normalizeStatDate', () => {
  it('принимает ISO YYYY-MM-DD', () => {
    assert.equal(normalizeStatDate('2026-03-20'), '2026-03-20');
  });

  it('конвертирует DD.MM.YYYY', () => {
    assert.equal(normalizeStatDate('5.4.2026'), '2026-04-05');
    assert.equal(normalizeStatDate('05.04.2026'), '2026-04-05');
  });

  it('возвращает пустую строку для неверного формата', () => {
    assert.equal(normalizeStatDate('неверно'), '');
    assert.equal(normalizeStatDate(''), '');
  });
});

describe('hasColumnForAliases и pickFieldLoose', () => {
  it('находит колонку по синонимам', () => {
    const row = { Кампания: 'Тест', дата: '2026-01-01', расход: '100' };
    assert.equal(hasColumnForAliases(row, A_CAMPAIGN), true);
    assert.equal(hasColumnForAliases(row, A_DATE), true);
    assert.equal(hasColumnForAliases(row, A_SPEND), true);
    assert.equal(pickFieldLoose(row, A_CAMPAIGN), 'Тест');
    assert.equal(pickFieldLoose(row, A_SPEND), '100');
  });

  it('не находит отсутствующую колонку', () => {
    assert.equal(hasColumnForAliases({ foo: '1' }, A_CAMPAIGN), false);
  });
});

describe('parseCSVLine', () => {
  it('обрабатывает кавычки и разделитель', () => {
    assert.deepEqual(parseCSVLine('a,"b,c",d', ','), ['a', 'b,c', 'd']);
    assert.deepEqual(parseCSVLine('"x""y"', ','), ['x"y']);
  });
});

describe('parseCSVToRows', () => {
  it('строит объекты по заголовку', () => {
    const csv = 'name,amount\nTest,50\n';
    const rows = parseCSVToRows(csv);
    assert.equal(rows.length, 1);
    assert.deepEqual(rows[0], { name: 'Test', amount: '50' });
  });

  it('бросает при одной строке', () => {
    assert.throws(() => parseCSVToRows('only_header'), /заголовок/);
  });
});

describe('parseImportJSON', () => {
  it('принимает массив', () => {
    const rows = parseImportJSON('[{"a":1}]');
    assert.equal(rows.length, 1);
    assert.equal(rows[0].a, 1);
  });

  it('принимает обёртку rows', () => {
    const rows = parseImportJSON('{"rows":[{"x":2}]}');
    assert.equal(rows[0].x, 2);
  });
});
