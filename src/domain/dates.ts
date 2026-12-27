const pad = (n: number) => String(n).padStart(2, '0')

/** Today's calendar date in the device's own time zone. */
export function todayLocal(now = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}

export function addDays(date: string, days: number): string {
  const parsed = new Date(`${date}T00:00:00Z`)
  parsed.setUTCDate(parsed.getUTCDate() + days)
  return parsed.toISOString().slice(0, 10)
}

export function formatDate(date: string): string {
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00Z`))
}

const dayFormat = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })

/** Without the year, for lists where it is clear. */
export const formatDay = (date: string) => dayFormat.format(new Date(`${date}T00:00:00Z`))

/** "2027-02-08T14:29" as "2:29 PM". Airport-local, so it is never converted. */
export function formatTime(local: string): string {
  const hour = Number(local.slice(11, 13))
  return `${hour % 12 || 12}:${local.slice(14, 16)} ${hour < 12 ? 'AM' : 'PM'}`
}

export function formatTimestamp(iso: string): string {
  return new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso))
}

/** Award seats change often, so older sightings get a warning. */
export const STALE_HOURS = 24

export const hoursSince = (iso: string, now = new Date()) => (now.getTime() - Date.parse(iso)) / 3_600_000

export function describeAge(iso: string, now = new Date()): string {
  const hours = Math.max(0, hoursSince(iso, now))
  if (hours < 1) return 'within the last hour'
  const [count, unit] = hours < 48 ? [Math.floor(hours), 'hour'] : [Math.floor(hours / 24), 'day']
  return `${count} ${unit}${count === 1 ? '' : 's'} ago`
}
