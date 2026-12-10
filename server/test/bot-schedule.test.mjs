// Agenda das rotinas dos bots (server/bot-schedule.js): nextRun puro no fuso local e validação estrita. Fuso fixo com horário de verão (America/New_York)
// para os testes darem o mesmo resultado em qualquer máquina. Sem banco, sem rede.
process.env.TZ = 'America/New_York';
import test from 'node:test';
import assert from 'node:assert/strict';

const S = await import('../bot-schedule.js');
const at = (y, mo, d, h = 0, mi = 0) => new Date(y, mo - 1, d, h, mi).getTime(); // mês 1–12, hora local
const fmt = (ms) => { if (ms === null) return null; const d = new Date(ms); const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; };
const next = (schedule, from) => fmt(S.nextRun(schedule, from));
const cron = (expr, from) => next({ kind: 'cron', expr }, from);

test('fuso do teste ativo (horário de verão de Nova York)', () => {
  assert.equal(new Date(2026, 0, 15).getTimezoneOffset(), 300);
  assert.equal(new Date(2026, 6, 15).getTimezoneOffset(), 240);
});

test('interval: everyHours depois de agora', () => {
  const from = at(2026, 5, 10, 9, 17);
  assert.equal(S.nextRun({ kind: 'interval', everyHours: 3 }, from), from + 3 * 3600e3);
  assert.equal(S.nextRun({ kind: 'interval', everyHours: 168 }, from), from + 168 * 3600e3);
});

test('daily: hoje se ainda não passou, senão amanhã; sempre estritamente depois', () => {
  assert.equal(next({ kind: 'daily', time: '08:30' }, at(2026, 5, 10, 7)), '2026-05-10 08:30');
  assert.equal(next({ kind: 'daily', time: '08:30' }, at(2026, 5, 10, 8, 30)), '2026-05-11 08:30', 'no horário exato vai para o próximo');
  assert.equal(next({ kind: 'daily', time: '00:00' }, at(2026, 5, 31, 23, 59)), '2026-06-01 00:00', 'virada de mês');
  assert.equal(next({ kind: 'daily', time: '09:00' }, at(2026, 12, 31, 10)), '2027-01-01 09:00', 'virada de ano');
});

test('weekly: o próximo dia da lista (domingo = 0)', () => {
  // 2026-05-10 é domingo
  assert.equal(new Date(at(2026, 5, 10)).getDay(), 0);
  assert.equal(next({ kind: 'weekly', days: [1, 3], time: '18:00' }, at(2026, 5, 10, 12)), '2026-05-11 18:00');
  assert.equal(next({ kind: 'weekly', days: [0], time: '18:00' }, at(2026, 5, 10, 19)), '2026-05-17 18:00', 'mesmo dia já passou: semana seguinte');
  assert.equal(next({ kind: 'weekly', days: [5], time: '07:00' }, at(2026, 12, 30, 12)), '2027-01-01 07:00', 'virada de ano');
});

test('monthly: dia fixo (até 28) e "last" em meses curtos, ano bissexto e virada de ano', () => {
  assert.equal(next({ kind: 'monthly', dayOfMonth: 28, time: '10:00' }, at(2027, 2, 1)), '2027-02-28 10:00');
  assert.equal(next({ kind: 'monthly', dayOfMonth: 15, time: '10:00' }, at(2026, 5, 15, 11)), '2026-06-15 10:00');
  assert.equal(next({ kind: 'monthly', dayOfMonth: 'last', time: '23:00' }, at(2027, 2, 1)), '2027-02-28 23:00');
  assert.equal(next({ kind: 'monthly', dayOfMonth: 'last', time: '23:00' }, at(2028, 2, 1)), '2028-02-29 23:00', 'bissexto');
  assert.equal(next({ kind: 'monthly', dayOfMonth: 'last', time: '23:00' }, at(2026, 4, 30, 23, 30)), '2026-05-31 23:00', 'mês de 30 já passou: 31 de maio');
  assert.equal(next({ kind: 'monthly', dayOfMonth: 'last', time: '08:00' }, at(2026, 12, 31, 9)), '2027-01-31 08:00', 'virada de ano');
  assert.equal(next({ kind: 'monthly', dayOfMonth: 1, time: '00:00' }, at(2026, 12, 15)), '2027-01-01 00:00');
});

test('cron: listas, faixas, passos e dia da semana', () => {
  const from = at(2026, 5, 11, 9, 7); // segunda-feira
  assert.equal(cron('0,30 9,18 * * *', from), '2026-05-11 09:30');
  assert.equal(cron('*/15 * * * *', from), '2026-05-11 09:15');
  assert.equal(cron('5-20/5 10 * * *', from), '2026-05-11 10:05');
  assert.equal(cron('10/20 * * * *', at(2026, 5, 11, 9, 31)), '2026-05-11 09:50', '`a/n` vai de a até o fim');
  assert.equal(cron('0 8 * * 1-5', at(2026, 5, 15, 9)), '2026-05-18 08:00', 'sexta depois das 8: segunda');
  assert.equal(cron('0 8 * * 7', at(2026, 5, 11)), '2026-05-17 08:00', '7 = domingo');
  assert.equal(cron('0 0 1 1 *', at(2026, 6, 1)), '2027-01-01 00:00', 'virada de ano');
  assert.equal(cron('0 12 31 * *', at(2026, 2, 1)), '2026-03-31 12:00', 'pula fevereiro e abril não chega antes');
  assert.equal(cron('0 12 29 2 *', at(2026, 3, 1)), '2028-02-29 12:00', '29 de fevereiro só no bissexto');
  // dia do mês E dia da semana restritos: vale qualquer um (cron clássico)
  assert.equal(cron('0 9 13 * 5', at(2026, 5, 1, 10)), '2026-05-08 09:00', 'sexta 8 vem antes do dia 13');
  assert.equal(cron('59 23 * * *', at(2026, 12, 31, 23, 59)), '2027-01-01 23:59');
});

test('cron inválido: valores fora da faixa, faixas invertidas, passo zero, campos a mais ou a menos', () => {
  for (const expr of ['60 * * * *', '* 24 * * *', '* * 0 * *', '* * 32 * *', '* * * 0 *', '* * * 13 *', '* * * * 8', '5-1 * * * *', '*/0 * * * *', 'a * * * *', '1,,2 * * * *', '* * * *', '* * * * * *', '', '-1 * * * *', '1-2-3 * * * *']) {
    const r = S.validateSchedule({ kind: 'cron', expr });
    assert.ok(r.error, `"${expr}" deveria ser recusado`); assert.match(r.error, /cron/);
  }
  assert.match(S.validateSchedule({ kind: 'cron', expr: '0 0 30 2 *' }).error, /nunca dispara/);
  assert.equal(S.nextRun({ kind: 'cron', expr: '0 0 30 2 *' }, at(2026, 1, 1)), null);
  assert.deepEqual(S.validateSchedule({ kind: 'cron', expr: '  0   9 * *  1-5 ' }).value, { kind: 'cron', expr: '0 9 * * 1-5' });
});

test('horário de verão: horário inexistente anda para o válido (daily) e é pulado no cron; intervalo é em horas reais; horário repetido dispara uma vez', () => {
  // 2026-03-08: 02:00 vira 03:00 em Nova York
  assert.equal(next({ kind: 'daily', time: '02:30' }, at(2026, 3, 8, 0)), '2026-03-08 03:30');
  assert.equal(next({ kind: 'daily', time: '02:30' }, at(2026, 3, 8, 4)), '2026-03-09 02:30');
  assert.equal(cron('30 2 * * *', at(2026, 3, 8, 0)), '2026-03-09 02:30', 'cron pula o horário que não existe');
  assert.equal(next({ kind: 'daily', time: '09:00' }, at(2026, 3, 7, 10)), '2026-03-08 09:00', 'o horário local se mantém depois da mudança');
  const from = at(2026, 3, 8, 0);
  assert.equal(S.nextRun({ kind: 'interval', everyHours: 3 }, from) - from, 3 * 3600e3);
  assert.equal(next({ kind: 'interval', everyHours: 3 }, from), '2026-03-08 04:00', '3 horas reais atravessando a mudança');
  // 2026-11-01: 02:00 volta para 01:00; o horário repetido dispara uma vez
  const a = S.nextRun({ kind: 'daily', time: '01:30' }, at(2026, 11, 1, 0));
  assert.equal(fmt(a), '2026-11-01 01:30');
  assert.equal(next({ kind: 'daily', time: '01:30' }, a), '2026-11-02 01:30');
});

test('validateSchedule: formatos estritos de cada tipo', () => {
  const ok = [
    [{ kind: 'interval', everyHours: 1 }], [{ kind: 'daily', time: '23:59' }], [{ kind: 'weekly', days: [6, 0], time: '00:00' }, { kind: 'weekly', days: [0, 6], time: '00:00' }],
    [{ kind: 'monthly', dayOfMonth: 1, time: '12:00' }], [{ kind: 'monthly', dayOfMonth: 'last', time: '12:00' }],
  ];
  for (const [s, want = s] of ok) assert.deepEqual(S.validateSchedule(s).value, want, JSON.stringify(s));
  const bad = [
    null, [], { kind: 'hourly' }, { kind: 'interval', everyHours: 1.5 }, { kind: 'interval', everyHours: '2' }, { kind: 'interval', everyHours: 2, time: '10:00' },
    { kind: 'daily', time: '8:30' }, { kind: 'daily', time: '08:60' }, { kind: 'daily' }, { kind: 'weekly', days: [7], time: '10:00' }, { kind: 'weekly', days: [1, 1], time: '10:00' }, { kind: 'weekly', days: 1, time: '10:00' },
    { kind: 'monthly', dayOfMonth: 0, time: '10:00' }, { kind: 'monthly', dayOfMonth: 31, time: '10:00' }, { kind: 'monthly', dayOfMonth: 'first', time: '10:00' }, { kind: 'cron', expr: 5 },
  ];
  for (const s of bad) assert.ok(S.validateSchedule(s).error, JSON.stringify(s));
  assert.equal(S.readSchedule({ kind: 'nada' }), null);
  assert.equal(S.nextRun(null, Date.now()), null);
});

test('cron: campo que começa com * (inclusive */2) conta como livre na regra dia do mês OU dia da semana', () => {
  // dia do mês */2 (livre) e dia da semana segunda: só segundas; antes, */2 virava OU e disparava também nos dias ímpares
  assert.equal(cron('0 9 */2 * 1', at(2026, 6, 1, 0)), '2026-06-01 09:00'); // segunda, 1º de junho
  assert.equal(cron('0 9 */2 * 1', at(2026, 6, 1, 10)), '2026-06-08 09:00', 'depois de segunda, só a próxima segunda (não os dias 3, 5, 7...)');
  // os dois restritos de verdade: vale qualquer um (cron clássico)
  assert.equal(cron('0 9 15 * 1', at(2026, 6, 1, 10)), '2026-06-08 09:00');
});

test('cron raro: 29 de fevereiro a partir de 2097 é válido (o próximo é 2104) e leituras repetidas não refazem a conta', () => {
  assert.equal(cron('0 0 29 2 *', at(2097, 3, 1)), '2104-02-29 00:00');
  assert.ok(S.validateSchedule({ kind: 'cron', expr: '0 0 29 2 *' }).value);
  assert.match(S.validateSchedule({ kind: 'cron', expr: '0 0 31 4 *' }).error, /nunca dispara/);
  const t0 = process.hrtime.bigint(); for (let i = 0; i < 2000; i++) S.nextRun({ kind: 'cron', expr: '0 0 29 2 *' }, at(2026, 3, 1, 0, i % 7));
  assert.ok(Number(process.hrtime.bigint() - t0) / 1e6 < 800, 'o cache por minuto evita refazer a conta a cada leitura');
});

test('leitura do banco só confere o formato: não paga a conta de nunca dispara; gravar continua exigindo uma expressão que dispara', () => {
  const read = S.readSchedule({ kind: 'cron', expr: '0 0 31 2 *' });
  assert.deepEqual(read, { kind: 'cron', expr: '0 0 31 2 *' });
  assert.equal(S.nextRun(read, at(2026, 1, 1)), null);
  assert.match(S.validateSchedule({ kind: 'cron', expr: '0 0 31 2 *' }).error, /nunca dispara/);
});
