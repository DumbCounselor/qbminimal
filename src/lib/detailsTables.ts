import { readStored, writeStored } from './storage'

// The order, column widths and columns picked in the details' lists, kept on this device for every torrent.
export const DETAILS_TABLES_KEY = 'qbminimal.detailsTables'
export interface DetailsTable<F extends string> {
  sort: { field: F; descending: boolean } | null
  // Only the columns resized by hand, in pixels at the normal text size.
  widths: Partial<Record<F, number>>
  // The columns left out, once that was changed by hand.
  hidden?: F[]
  // All columns in their order, once one was moved.
  order?: F[]
}
// Room for the cell's padding and a letter or two.
export const MIN_DETAILS_WIDTH = 40
const MAX_DETAILS_WIDTH = 1200

const readAll = (): Record<string, unknown> => {
  try {
    const parsed: unknown = JSON.parse(readStored(DETAILS_TABLES_KEY) ?? '{}')
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : {}
  } catch {
    return {}
  }
}

export function loadDetailsTable<F extends string>(name: string, fields: readonly F[]): DetailsTable<F> {
  const { sort, widths, hidden, order } = (readAll()[name] ?? {}) as { sort?: { field?: unknown; descending?: unknown } | null; widths?: Record<string, unknown> | null; hidden?: unknown; order?: unknown }
  const field = fields.find(one => one === sort?.field)
  return {
    sort: field ? { field, descending: sort?.descending === true } : null,
    widths: Object.fromEntries(fields.flatMap(one => {
      const width = widths?.[one]
      return typeof width === 'number' && Number.isFinite(width) ? [[one, Math.min(MAX_DETAILS_WIDTH, Math.max(MIN_DETAILS_WIDTH, Math.round(width)))]] : []
    })) as DetailsTable<F>['widths'],
    ...(Array.isArray(hidden) && { hidden: fields.filter(one => hidden.includes(one)) }),
    // A column added since goes last.
    ...(Array.isArray(order) && { order: [...new Set([...order.filter((one): one is F => fields.includes(one as F)), ...fields])] }),
  }
}

export function saveDetailsTable<F extends string>(name: string, { sort, widths, hidden, order }: DetailsTable<F>) {
  const { [name]: _, ...others } = readAll()
  const resized = Object.keys(widths).length > 0
  const next = sort || resized || hidden || order ? { ...others, [name]: { ...(sort && { sort }), ...(resized && { widths }), ...(hidden && { hidden }), ...(order && { order }) } } : others
  writeStored(DETAILS_TABLES_KEY, Object.keys(next).length ? JSON.stringify(next) : null)
}
