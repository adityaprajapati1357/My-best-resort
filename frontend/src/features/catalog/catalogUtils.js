export const WEEKDAYS = [
  { label: 'Monday', key: 'monday' },
  { label: 'Tuesday', key: 'tuesday' },
  { label: 'Wednesday', key: 'wednesday' },
  { label: 'Thursday', key: 'thursday' },
  { label: 'Friday', key: 'friday' },
  { label: 'Saturday', key: 'saturday' },
  { label: 'Sunday', key: 'sunday' },
]

export const DAY_KEYS_BY_INDEX = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']

export function numberFromPrice(value) {
  const parsed = Number(String(value ?? '').replace(/[^0-9.]/g, ''))
  return Number.isFinite(parsed) ? parsed : 0
}

export function makeWeekdayPrices(baseAdultPrice = 999) {
  const base = Math.max(0, Number(baseAdultPrice) || 0)
  return Object.fromEntries(WEEKDAYS.map(({ key }) => {
    const weekend = key === 'saturday' || key === 'sunday'
    return [key, {
      adults: String(base + (weekend ? 200 : 0)),
      kids: String(Math.round(base * 0.6) + (weekend ? 100 : 0)),
      adultCommission: '0',
      kidCommission: '0',
    }]
  }))
}

export function todayISO() {
  const today = new Date()
  const local = new Date(today.getTime() - today.getTimezoneOffset() * 60000)
  return local.toISOString().slice(0, 10)
}

export function slugify(value) {
  return String(value || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'new-listing'
}

export function makeSeedItem(item) {
  const base = numberFromPrice(item.price) || 999
  return {
    ...item,
    id: item.slug,
    enabled: true,
    pickupDropEnabled: item.pickupDropEnabled ?? true,
    pickupDropPrice: Number.isFinite(Number(item.pickupDropPrice)) ? Math.max(0, Number(item.pickupDropPrice)) : 100,
    weekdayPrices: makeWeekdayPrices(base),
    dateOverrides: {},
  }
}

export function ratesForDate(item, date) {
  if (!item) return { adults: '0', kids: '0', adultCommission: '0', kidCommission: '0' }
  if (date && item.dateOverrides?.[date]) return item.dateOverrides[date]
  if (date) {
    const parsed = new Date(`${date}T12:00:00`)
    const dayKey = DAY_KEYS_BY_INDEX[parsed.getDay()]
    if (item.weekdayPrices?.[dayKey]) return item.weekdayPrices[dayKey]
  }
  return Object.values(item.weekdayPrices || {})[0] || { adults: String(numberFromPrice(item.price)), kids: '0', adultCommission: '0', kidCommission: '0' }
}

export function getStartingAdultPrice(item) {
  const prices = Object.values(item.weekdayPrices || {})
    .filter((rates) => String(rates.adults ?? '').trim() !== '')
    .map((rates) => Number(rates.adults))
    .filter((price) => Number.isFinite(price) && price >= 0)
  return prices.length ? Math.min(...prices) : numberFromPrice(item.price)
}

export function formatCurrency(value) {
  return `₹${(Number(value) || 0).toLocaleString('en-IN')}`
}

export function formatStartingPrice(item) {
  return `From ${formatCurrency(getStartingAdultPrice(item))}`
}
