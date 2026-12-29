import type { ColumnId } from './torrentColumns'
import { readStored, writeStored } from './storage'

// What a card shows besides its name, status and progress, by the table's column ids. The first five
// share a line, each in a slot of its own width: `eta` turns into the ratio once a torrent is finished,
// and `num_seeds` stands for the connected seeds and peers. The others follow below with their names.
export const CARD_FACTS = ['size', 'dlspeed', 'upspeed', 'eta', 'num_seeds'] as const satisfies readonly ColumnId[]
export const CARD_EXTRAS = [
  'category', 'tags', 'tracker', 'ratio', 'added_on', 'completion_on', 'downloaded', 'uploaded', 'amount_left',
  'seeding_time', 'last_activity', 'availability', 'popularity', 'save_path',
] as const satisfies readonly ColumnId[]
export type CardField = typeof CARD_FACTS[number] | typeof CARD_EXTRAS[number]
const ALL: readonly CardField[] = [...CARD_FACTS, ...CARD_EXTRAS]
export const DEFAULT_CARD_FIELDS: readonly CardField[] = CARD_FACTS

const KEY = 'qbminimal.cardFields'
// Always in the order cards show them.
const ordered = (fields: readonly unknown[]) => ALL.filter(field => fields.includes(field))
export const isDefaultCard = (fields: readonly CardField[]) => fields.join() === DEFAULT_CARD_FIELDS.join()

export function loadCardFields(): readonly CardField[] {
  try {
    const parsed: unknown = JSON.parse(readStored(KEY) ?? 'null')
    return Array.isArray(parsed) ? ordered(parsed) : DEFAULT_CARD_FIELDS
  } catch {
    return DEFAULT_CARD_FIELDS
  }
}

export const saveCardFields = (fields: readonly CardField[]) => writeStored(KEY, isDefaultCard(fields) ? null : JSON.stringify(fields))
export const toggleCardField = (fields: readonly CardField[], field: CardField) => ordered(fields.includes(field) ? fields.filter(other => other !== field) : [...fields, field])
