// Agenda das rotinas dos bots (docs/automacoes-spec.md, Fase 1b). Funções PURAS, no fuso local do computador: validar uma agenda e calcular o
// próximo horário estritamente depois de `fromMs`. Nada aqui executa rotina (isso vem com o chat do bot).
// Horário que não existe (início do horário de verão): daily/weekly/monthly andam para o horário válido seguinte do mesmo dia; o cron pula, como o cron clássico.

const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
export const KINDS = Object.freeze(['interval', 'daily', 'weekly', 'monthly', 'cron']);
const HOUR_MS = 3600_000;
const CRON_HORIZON_DAYS = 366 * 9; // cron sem disparo em 9 anos (ex.: 30 de fevereiro) é recusado; 9 cobre o maior intervalo entre dois 29 de fevereiro (8 anos, na virada de século)

// ---------- cron de 5 campos ----------
const FIELDS = [['minuto', 0, 59], ['hora', 0, 23], ['dia do mês', 1, 31], ['mês', 1, 12], ['dia da semana', 0, 7]];

/** Um campo: `*`, número, faixa `a-b`, passo `* /n`, `a-b/n` ou `a/n`, e listas com vírgula. Devolve { set } ou { error }. */
function parseField(src, [label, min, max]) {
  const set = new Set();
  const bad = { error: `cron: o campo ${label} ("${src.slice(0, 20)}") é inválido (aceita ${min}–${max}, *, listas, faixas e passos).` };
  for (const part of src.split(',')) {
    const m = /^(\*|\d+(?:-\d+)?)(?:\/(\d+))?$/.exec(part);
    if (!m) return bad;
    let lo, hi;
    if (m[1] === '*') { lo = min; hi = max; } else {
      const [a, b] = m[1].split('-').map(Number);
      lo = a; hi = b ?? (m[2] ? max : a); // `a/n` = de a até o fim
    }
    const step = m[2] === undefined ? 1 : Number(m[2]);
    if (!(lo >= min && hi <= max && lo <= hi) || !(step >= 1 && step <= max - min + 1)) return bad;
    for (let v = lo; v <= hi; v += step) set.add(v);
  }
  return { set };
}

/** Expressão de 5 campos (minuto hora dia-do-mês mês dia-da-semana; domingo = 0 ou 7). Devolve { cron } ou { error }. */
export function parseCron(expr) {
  if (typeof expr !== 'string') return { error: 'cron: expr deve ser um texto.' };
  const parts = expr.trim().split(/\s+/);
  if (parts.length !== 5 || expr.length > 120) return { error: 'cron: use 5 campos (minuto hora dia-do-mês mês dia-da-semana), sem segundos.' };
  const sets = [];
  for (let i = 0; i < 5; i++) { const r = parseField(parts[i], FIELDS[i]); if (r.error) return r; sets.push(r.set); }
  if (sets[4].has(7)) { sets[4].delete(7); sets[4].add(0); }
  const [minutes, hours, dom, months, dow] = sets;
  // como no cron clássico: com dia do mês E dia da semana restritos, vale qualquer um dos dois; campo que COMEÇA com * (inclusive */2) conta como livre
  return { cron: { minutes: [...minutes].sort((a, b) => a - b), hours: [...hours].sort((a, b) => a - b), dom, months, dow, domAny: parts[2].startsWith('*'), dowAny: parts[4].startsWith('*') } };
}

function cronNext(c, fromMs) {
  const start = new Date(fromMs);
  for (let i = 0; i <= CRON_HORIZON_DAYS; i++) {
    const day = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    if (!c.months.has(day.getMonth() + 1)) { i += Math.round((new Date(day.getFullYear(), day.getMonth() + 1, 1) - day) / 86_400_000) - 1; continue; } // mês fora da lista: pula para o dia 1 do próximo (poupa CPU)
    const domOk = c.dom.has(day.getDate()), dowOk = c.dow.has(day.getDay());
    if (!(c.domAny && c.dowAny) && !(c.domAny ? dowOk : c.dowAny ? domOk : domOk || dowOk)) continue;
    for (const h of c.hours) for (const m of c.minutes) {
      const t = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m);
      if (t.getHours() !== h || t.getMinutes() !== m || t.getDate() !== day.getDate()) continue; // horário inexistente (horário de verão)
      if (t.getTime() > fromMs) return t.getTime();
    }
  }
  return null;
}

// Cada leitura de bot recalcula o próximo horário de todas as rotinas: guarda o resultado por expressão e minuto (os horários são sempre em minutos cheios).
const cronCache = new Map();
function cronNextCached(expr, fromMs) {
  const minute = Math.floor(fromMs / 60_000), key = `${minute}|${expr}`;
  if (cronCache.has(key)) return cronCache.get(key);
  const r = parseCron(expr), v = r.error ? null : cronNext(r.cron, minute * 60_000);
  if (cronCache.size >= 512) cronCache.clear();
  cronCache.set(key, v);
  return v;
}

// ---------- horários simples ----------
const hm = (time) => { const m = TIME_RE.exec(time); return [Number(m[1]), Number(m[2])]; };
const daysIn = (y, mo) => new Date(y, mo + 1, 0).getDate();

/** Primeiro horário > fromMs entre os dias candidatos (deslocamento em dias a partir de hoje). */
function firstDay(fromMs, time, maxDays, okDay) {
  const [h, m] = hm(time), d = new Date(fromMs);
  for (let i = 0; i <= maxDays; i++) {
    const day = new Date(d.getFullYear(), d.getMonth(), d.getDate() + i);
    if (!okDay(day)) continue;
    const t = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m).getTime();
    if (t > fromMs) return t;
  }
  return null;
}

/**
 * Próximo horário (ms) estritamente depois de `fromMs`, ou null. A agenda tem de ser válida (validateSchedule).
 * interval: `everyHours` depois de `fromMs` (a contagem começa agora).
 */
export function nextRun(schedule, fromMs) {
  if (!isObj(schedule) || !Number.isFinite(fromMs)) return null;
  switch (schedule.kind) {
    case 'interval': return fromMs + schedule.everyHours * HOUR_MS;
    case 'daily': return firstDay(fromMs, schedule.time, 2, () => true);
    case 'weekly': return firstDay(fromMs, schedule.time, 8, (day) => schedule.days.includes(day.getDay()));
    case 'monthly': {
      const [h, m] = hm(schedule.time), d = new Date(fromMs);
      for (let i = 0; i <= 2; i++) {
        const y = d.getFullYear(), mo = d.getMonth() + i;
        const dd = schedule.dayOfMonth === 'last' ? daysIn(y, mo) : schedule.dayOfMonth;
        const t = new Date(y, mo, dd, h, m).getTime();
        if (t > fromMs) return t;
      }
      return null;
    }
    case 'cron': return cronNextCached(schedule.expr, fromMs);
    default: return null;
  }
}

/** Validação ESTRITA da agenda (corpo da API). Devolve { value } normalizado ou { error }. `strict: false` (leitura do banco) só confere o formato: a conta de "nunca dispara" fica para quem grava. */
export function validateSchedule(s, { strict = true } = {}) {
  if (!isObj(s)) return { error: 'schedule deve ser um objeto com kind.' };
  if (!KINDS.includes(s.kind)) return { error: `schedule.kind deve ser um destes: ${KINDS.join(', ')}.` };
  const keys = { interval: ['everyHours'], daily: ['time'], weekly: ['days', 'time'], monthly: ['dayOfMonth', 'time'], cron: ['expr'] }[s.kind];
  const extra = Object.keys(s).filter((k) => k !== 'kind' && !keys.includes(k));
  if (extra.length) return { error: `schedule (${s.kind}): propriedades não permitidas: ${extra.map((k) => String(k).slice(0, 40)).join(', ')}.` };
  if (keys.includes('time') && (typeof s.time !== 'string' || !TIME_RE.test(s.time))) return { error: 'schedule.time deve ser um horário HH:MM (00:00 a 23:59).' };
  switch (s.kind) {
    case 'interval':
      if (!Number.isInteger(s.everyHours) || s.everyHours < 1 || s.everyHours > 168) return { error: 'schedule.everyHours deve ser um número inteiro de 1 a 168.' };
      return { value: { kind: 'interval', everyHours: s.everyHours } };
    case 'daily': return { value: { kind: 'daily', time: s.time } };
    case 'weekly':
      if (!Array.isArray(s.days) || !s.days.length || s.days.length > 7 || !s.days.every((d) => Number.isInteger(d) && d >= 0 && d <= 6) || new Set(s.days).size !== s.days.length) return { error: 'schedule.days deve ser uma lista de 1 a 7 dias (0 = domingo a 6 = sábado), sem repetir.' };
      return { value: { kind: 'weekly', days: [...s.days].sort((a, b) => a - b), time: s.time } };
    case 'monthly':
      if (s.dayOfMonth !== 'last' && !(Number.isInteger(s.dayOfMonth) && s.dayOfMonth >= 1 && s.dayOfMonth <= 28)) return { error: 'schedule.dayOfMonth deve ser um dia de 1 a 28 ou "last" (último dia do mês).' };
      return { value: { kind: 'monthly', dayOfMonth: s.dayOfMonth, time: s.time } };
    case 'cron': {
      const r = parseCron(s.expr);
      if (r.error) return r;
      if (strict && cronNext(r.cron, Date.now()) === null) return { error: 'cron: esta expressão nunca dispara.' };
      return { value: { kind: 'cron', expr: s.expr.trim().split(/\s+/).join(' ') } };
    }
  }
  return { error: 'schedule inválido.' };
}

/** Leitura tolerante (banco): a agenda válida ou null. */
export const readSchedule = (s) => { const r = validateSchedule(s, { strict: false }); return r.error ? null : r.value; };
