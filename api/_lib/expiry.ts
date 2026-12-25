const tallinn = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Tallinn', year: 'numeric', month: '2-digit', day: '2-digit' })

/** Local end of the requested calendar day; default = day 30 counting today. */
export function linkExpiry(requested: unknown, now = Date.now()): number {
  const date = requested === undefined ? new Date(now) : new Date(String(requested))
  if (!Number.isFinite(date.getTime())) return NaN
  const parts = Object.fromEntries(tallinn.formatToParts(date).map(p => [p.type, p.value]))
  const calendarEnd = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day) + (requested === undefined ? 29 : 0), 23, 59, 59)
  const offsetText = new Intl.DateTimeFormat('en', { timeZone: 'Europe/Tallinn', timeZoneName: 'shortOffset' })
    .formatToParts(new Date(calendarEnd)).find(p => p.type === 'timeZoneName')?.value
  const offset = Number(offsetText?.match(/^GMT\+(\d+)$/)?.[1])
  return offset ? calendarEnd - offset * 3600000 : NaN
}
