import { TOX_KINDS, type ToxKind } from '../usage/usage';

export const PAGE_COLUMNS = 8;
// The picker renders every position up to the last filled one, so a position needs a ceiling.
export const MAX_PAGE_ROWS = 64;
export const MAX_PAGE_SLOTS = MAX_PAGE_ROWS * PAGE_COLUMNS;

export interface PageEntry {
  kind: ToxKind;
  name: string;
}

export interface PageSlot extends PageEntry {
  position: number;
}

export interface Page {
  id: string;
  name: string;
  slots: PageSlot[];
}

export function isPageEntry(x: unknown): x is PageEntry {
  if (typeof x !== 'object' || x === null) return false;
  const e = x as Record<string, unknown>;
  return TOX_KINDS.includes(e.kind as ToxKind) && typeof e.name === 'string' && e.name !== '';
}

export function isPageSlotPosition(x: unknown): x is number {
  return Number.isInteger(x) && (x as number) >= 0 && (x as number) < MAX_PAGE_SLOTS;
}

export function isPageSlot(x: unknown): x is PageSlot {
  return isPageEntry(x) && isPageSlotPosition((x as unknown as Record<string, unknown>).position);
}

function isPage(x: unknown): x is Page {
  if (typeof x !== 'object' || x === null) return false;
  const p = x as Record<string, unknown>;
  return (
    typeof p.id === 'string' &&
    typeof p.name === 'string' &&
    Array.isArray(p.slots) &&
    p.slots.every(isPageSlot)
  );
}

export function isPages(x: unknown): x is Page[] {
  return Array.isArray(x) && x.every(isPage);
}

/** One empty row always follows the last filled one, so there is somewhere to paste. */
export function pageRows(page: Page): number {
  const last = Math.max(-1, ...page.slots.map((slot) => slot.position));
  return Math.min(Math.floor(last / PAGE_COLUMNS) + 2, MAX_PAGE_ROWS);
}
