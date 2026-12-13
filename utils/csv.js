const FORMULA_PREFIX_RE = /^[\s\u0000-\u001F]*[=+\-@\t\r]/;

function sanitizeCsvCell(value) {
  if (value === null || value === undefined) {
    return '';
  }
  let str = String(value);
  if (FORMULA_PREFIX_RE.test(str)) {
    str = "'" + str;
  }
  if (/[",\r\n]/.test(str)) {
    return '"' + str.replace(/"/g, '""') + '"';
  }
  return str;
}

function toCsv(headers, rows) {
  const lines = [headers.map(sanitizeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(sanitizeCsvCell).join(','));
  }
  return lines.join('\r\n') + '\r\n';
}

module.exports = { sanitizeCsvCell, toCsv };
