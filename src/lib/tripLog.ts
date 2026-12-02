/** Turn trip log entries into plain lines to paste into a chat. */
export function formatTripLog(entries: Record<string, unknown>[], people: Record<string, string> = {}): string {
  const time = (t: unknown) =>
    new Date(Number(t)).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' })
  return entries
    .map((e) => {
      const { ev, t, store, by, at: _at, ...rest } = e
      const who = people[String(by)] ?? ''
      const where = store ? ` @${store}` : ''
      return `${time(t)}${where}${who ? ` ${who}` : ''} ${ev} ${JSON.stringify(rest)}`
    })
    .join('\n')
}
