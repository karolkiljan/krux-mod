function cell(value) {
  if (value === null || value === undefined) return ''
  let text = String(value)
  if (/^[=+\-@]/.test(text)) text = `'${text}`
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

export function toCsv(rows, columns) {
  const lines = [columns.map(cell), ...rows.map(row => columns.map(column => cell(row[column])))]
  return lines.map(line => `${line.join(',')}\r\n`).join('')
}

export function parseCsv(text) {
  const rows = []
  let row = []
  let field = ''
  let isQuoted = false
  for (let at = 0; at < text.length; at++) {
    const char = text[at]
    if (isQuoted) {
      if (char !== '"') field += char
      else if (text[at + 1] === '"') {
        field += '"'
        at++
      } else isQuoted = false
    } else if (char === '"') isQuoted = true
    else if (char === ',') {
      row.push(field)
      field = ''
    } else if (char === '\n' || (char === '\r' && text[at + 1] === '\n')) {
      if (char === '\r') at++
      rows.push([...row, field])
      row = []
      field = ''
    } else field += char
  }
  if (field !== '') rows.push([...row, field])
  return rows
}

const escapeIcs = text => text.replace(/[\\;,]/g, match => `\\${match}`).replace(/\r?\n/g, '\\n')

function fold(line) {
  const parts = []
  let part = ''
  let bytes = 0
  for (const char of line) {
    const size = Buffer.byteLength(char)
    if (bytes + size > 75) {
      parts.push(part)
      part = ' '
      bytes = 0
    }
    part += char
    bytes += size
  }
  parts.push(part)
  return parts.map(folded => `${folded}\r\n`).join('')
}

const stamp = ms => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, '')

export function toIcs({ id, title, room, start, end }) {
  return [
    'BEGIN:VEVENT',
    `UID:${id}@sale`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(end)}`,
    `SUMMARY:${escapeIcs(title)}`,
    `LOCATION:${escapeIcs(room)}`,
    'END:VEVENT',
  ]
    .map(fold)
    .join('')
}
