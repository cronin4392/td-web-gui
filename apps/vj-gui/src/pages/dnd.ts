import { isPageEntry, type PageEntry } from '@domain/pages/pages';

export const ENTRY_MIME = 'application/x-td-page-entry';

export function setDraggedEntry(dataTransfer: DataTransfer, entry: PageEntry): void {
  dataTransfer.setData(ENTRY_MIME, JSON.stringify({ kind: entry.kind, name: entry.name }));
  dataTransfer.effectAllowed = 'copy';
}

export function draggedEntry(dataTransfer: DataTransfer): PageEntry | undefined {
  try {
    const parsed: unknown = JSON.parse(dataTransfer.getData(ENTRY_MIME));
    return isPageEntry(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}
