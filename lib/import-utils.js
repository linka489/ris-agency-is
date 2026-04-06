/**
 * Чистые функции разбора импорта (CSV/JSON) — используются в server.js и в модульных тестах.
 */

const A_CAMPAIGN = ['campaign', 'campaign_name', 'name', 'кампания', 'название'];
const A_PLATFORM = ['platform', 'channel', 'площадка', 'канал'];
const A_DATE = ['date', 'дата', 'period', 'stat_date'];
const A_SPEND = ['spend', 'cost', 'amount', 'расход', 'затраты', 'затраты_руб'];
const A_CTR = ['ctr'];
const A_CPC = ['cpc'];
const A_ROI = ['roi'];

function pickFieldLoose(row, aliases) {
  if (!row || typeof row !== 'object') return '';
  const lower = {};
  Object.keys(row).forEach((k) => {
    lower[String(k).trim().toLowerCase()] = row[k];
  });
  for (let i = 0; i < aliases.length; i += 1) {
    const a = aliases[i].toLowerCase();
    const v = lower[a];
    if (v !== undefined && String(v).trim() !== '') return String(v).trim();
  }
  return '';
}

function hasColumnForAliases(sampleRow, aliases) {
  const keys = Object.keys(sampleRow || {}).map((k) => String(k).trim().toLowerCase());
  for (let i = 0; i < aliases.length; i += 1) {
    if (keys.includes(aliases[i].toLowerCase())) return true;
  }
  return false;
}

function parseNumLoose(v) {
  if (v == null || v === '') return null;
  let s = String(v).trim().replace(/[\s\u00A0\u202F]/g, '').replace(',', '.');
  s = s.replace(/[^\d.\-]/g, '');
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : null;
}

function normalizeStatDate(s) {
  const t = String(s || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  const m = t.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/);
  if (m) {
    const dd = m[1].padStart(2, '0');
    const mm = m[2].padStart(2, '0');
    return `${m[3]}-${mm}-${dd}`;
  }
  return '';
}

function parseCSVLine(line, delimiter) {
  const result = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const c = line[i];
    if (inQuotes) {
      if (c === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cur += c;
      }
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === delimiter) {
      result.push(cur);
      cur = '';
    } else {
      cur += c;
    }
  }
  result.push(cur);
  return result;
}

function parseCSVToRows(content) {
  const rawLines = String(content || '').split(/\r?\n/).filter((l) => l.trim());
  if (rawLines.length < 2) {
    throw new Error('CSV: нужны заголовок и хотя бы одна строка данных');
  }
  const delim = rawLines[0].split(';').length >= rawLines[0].split(',').length ? ';' : ',';
  const headers = parseCSVLine(rawLines[0], delim).map((h) => h.trim().replace(/^\ufeff/, ''));
  const rows = [];
  for (let li = 1; li < rawLines.length; li += 1) {
    const vals = parseCSVLine(rawLines[li], delim);
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = vals[idx] !== undefined ? String(vals[idx]).trim() : '';
    });
    const hasAny = Object.values(obj).some((x) => String(x).trim() !== '');
    if (hasAny) rows.push(obj);
  }
  return rows;
}

function parseImportJSON(content) {
  const data = JSON.parse(content);
  if (Array.isArray(data)) return data;
  if (data && Array.isArray(data.rows)) return data.rows;
  if (data && typeof data === 'object') return [data];
  throw new Error('JSON: ожидается массив объектов или { "rows": [...] }');
}

module.exports = {
  A_CAMPAIGN,
  A_PLATFORM,
  A_DATE,
  A_SPEND,
  A_CTR,
  A_CPC,
  A_ROI,
  pickFieldLoose,
  hasColumnForAliases,
  parseNumLoose,
  normalizeStatDate,
  parseCSVLine,
  parseCSVToRows,
  parseImportJSON
};
