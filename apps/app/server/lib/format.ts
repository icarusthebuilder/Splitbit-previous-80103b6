/** "Dec 6, 2026" for a YYYY-MM-DD date: the one date style of share cards and the X thread. */
export const dateLabel = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
