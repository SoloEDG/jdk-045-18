import type { BathRecord } from '../../../shared/document'

const key = 'cyanotype-atelier-baths'
export const bathLimit = 8

function validEvent(event: BathRecord['events'][number]) {
  return event && Number.isFinite(event.at) && typeof event.detail === 'string' &&
    (event.kind === 'fill' || event.kind === 'enter' || event.kind === 'lift' || event.kind === 'change')
}

function validSheet(sheet: BathRecord['sheets'][number]) {
  return sheet && typeof sheet.id === 'string' && typeof sheet.title === 'string' &&
    typeof sheet.image === 'string' && sheet.image.startsWith('data:image/png;base64,') &&
    typeof sheet.soloImage === 'string' && sheet.soloImage.startsWith('data:image/png;base64,') &&
    [sheet.entry, sheet.lift, sheet.develop, sheet.progress, sheet.stainLight, sheet.stainDeep, sheet.soloStainLight, sheet.soloStainDeep, sheet.deltaLight, sheet.deltaDeep].every(Number.isFinite)
}

function validRecord(record: BathRecord) {
  return typeof record?.id === 'string' && typeof record.title === 'string' && typeof record.date === 'string' &&
    Number.isFinite(record.volume) && Number.isFinite(record.waterUsed) && Number.isFinite(record.maxConcentration) &&
    Array.isArray(record.sheets) && record.sheets.length > 0 && record.sheets.every(validSheet) &&
    Array.isArray(record.events) && record.events.every(validEvent)
}

export function loadBaths(): BathRecord[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
    return Array.isArray(saved) ? saved.filter(validRecord).slice(0, bathLimit) : []
  } catch {
    return []
  }
}

export function writeBaths(records: BathRecord[]) {
  localStorage.setItem(key, JSON.stringify(records))
}
