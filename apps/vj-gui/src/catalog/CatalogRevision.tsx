import { createContext, createSignal, useContext, type Accessor, type JSX } from 'solid-js';

export interface CatalogRevision {
  revision: Accessor<number>;
  bump: () => void;
}

const CatalogRevisionContext = createContext<CatalogRevision>();

// Each picker fetches its own copy of a catalog; this is how one tells the others theirs went stale.
export function CatalogRevisionProvider(props: { children: JSX.Element }): JSX.Element {
  const [revision, setRevision] = createSignal(0);
  const bump = (): void => void setRevision((n) => n + 1);
  return (
    <CatalogRevisionContext.Provider value={{ revision, bump }}>
      {props.children}
    </CatalogRevisionContext.Provider>
  );
}

export function useCatalogRevision(): CatalogRevision {
  const ctx = useContext(CatalogRevisionContext);
  if (!ctx) throw new Error('useCatalogRevision() called outside <CatalogRevisionProvider>');
  return ctx;
}
