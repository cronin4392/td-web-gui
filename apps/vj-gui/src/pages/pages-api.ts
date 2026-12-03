import { fetchJson, fetchJsonOr } from '@/platform/fetch-json';
import { isPages, type Page, type PageEntry } from '@domain/pages/pages';

const ENDPOINT = '/api/pages';

export async function fetchPages(): Promise<Page[]> {
  return fetchJsonOr(ENDPOINT, isPages, () => [], 'failed to load the pages');
}

export function requirePages(): Promise<Page[]> {
  return fetchJson(ENDPOINT, isPages);
}

async function mutate(path: string, body: unknown, verb: string): Promise<Page[]> {
  const res = await fetch(`${ENDPOINT}/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error((await res.text()) || `${verb} failed (${res.status})`);
  const parsed: unknown = await res.json();
  if (!isPages(parsed)) throw new Error(`${verb} response failed shape validation`);
  return parsed;
}

export function createPage(name: string): Promise<Page[]> {
  return mutate('create', { name }, 'create');
}

export function renamePage(id: string, name: string): Promise<Page[]> {
  return mutate('rename', { id, name }, 'rename');
}

export function deletePage(id: string): Promise<Page[]> {
  return mutate('delete', { id }, 'delete');
}

export function setPageOrder(ids: string[]): Promise<Page[]> {
  return mutate('order', { ids }, 'reorder');
}

export function setPageSlot(page: string, position: number, entry: PageEntry): Promise<Page[]> {
  return mutate('slots/set', { page, position, kind: entry.kind, name: entry.name }, 'paste');
}

export function clearPageSlot(page: string, position: number): Promise<Page[]> {
  return mutate('slots/clear', { page, position }, 'clear');
}

export function movePageSlot(
  page: string,
  from: number,
  to: number,
  toPage: string = page,
): Promise<Page[]> {
  return mutate('slots/move', { page, from, to, toPage }, 'move');
}
