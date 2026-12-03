import { createContext, createSignal, useContext, type Accessor, type JSX } from 'solid-js';
import type { PageEntry } from '@domain/pages/pages';

export interface PickerClipboard {
  entry: Accessor<PageEntry | undefined>;
  copy: (entry: PageEntry) => void;
}

const PickerClipboardContext = createContext<PickerClipboard>();

// Above the pickers rather than inside one: the copy and the paste happen in different pickers.
export function PickerClipboardProvider(props: { children: JSX.Element }): JSX.Element {
  const [entry, setEntry] = createSignal<PageEntry | undefined>(undefined);
  const copy = (next: PageEntry): void => void setEntry({ kind: next.kind, name: next.name });
  return (
    <PickerClipboardContext.Provider value={{ entry, copy }}>
      {props.children}
    </PickerClipboardContext.Provider>
  );
}

export function usePickerClipboard(): PickerClipboard {
  const ctx = useContext(PickerClipboardContext);
  if (!ctx) throw new Error('usePickerClipboard() called outside <PickerClipboardProvider>');
  return ctx;
}
