import { render } from 'solid-js/web';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Effect } from '@domain/catalog/effect';
import type { Page } from '@domain/pages/pages';
import { CatalogRevisionProvider, useCatalogRevision } from '@/catalog/CatalogRevision';
import { PagePicker } from './PagePicker';
import { PickerClipboardProvider } from './PickerClipboard';

const TUNNEL = {
  name: 'Tunnel',
  tags: [],
  rank: null,
  dark: false,
  hidden: true,
  path: 'C:/Scenes/Tunnel/Tunnel.tox',
  thumbnail: '/scenes/Tunnel/thumbnail.jpg',
};
const BLUR: Effect = {
  name: 'Blur',
  hidden: false,
  favorite: false,
  path: 'C:/Effects/3 Effect/Blur/Blur.tox',
};

const api = vi.hoisted(() => ({
  loadTox: vi.fn(),
  pages: vi.fn(),
  scenes: vi.fn(),
  effects: vi.fn(),
  createPage: vi.fn(),
  setPageOrder: vi.fn(),
}));
const { loadTox } = api;

vi.mock('@/playback/PlaybackProvider', () => ({
  usePlayback: () => ({ loadTox: api.loadTox, selectedLevel: () => 0 }),
}));

vi.mock('@/playback/RigClipboard', () => ({
  useRigClipboard: () => ({ tox: () => undefined }),
}));

vi.mock('./pages-api', () => ({
  fetchPages: api.pages,
  requirePages: api.pages,
  createPage: api.createPage,
  setPageOrder: api.setPageOrder,
}));

vi.mock('@/catalog/scenes-api', () => ({
  fetchCatalog: api.scenes,
  requireCatalog: api.scenes,
}));

vi.mock('@/catalog/effects-api', () => ({
  fetchEffectCatalog: api.effects,
  requireEffectCatalog: api.effects,
}));

let dispose: (() => void) | undefined;
let host: HTMLDivElement | undefined;
let bumpCatalogs: (() => void) | undefined;

afterEach(() => {
  dispose?.();
  host?.remove();
  dispose = host = bumpCatalogs = undefined;
  vi.resetAllMocks();
  localStorage.clear();
});

function CaptureBump(): null {
  bumpCatalogs = useCatalogRevision().bump;
  return null;
}

async function mount(
  initial: Page[],
  catalogs: { scenes?: () => Promise<unknown>; effects?: () => Promise<unknown> } = {},
): Promise<HTMLDivElement> {
  api.loadTox.mockResolvedValue(undefined);
  api.pages.mockResolvedValue(initial);
  api.scenes.mockImplementation(
    catalogs.scenes ?? (() => Promise.resolve({ scenes: [TUNNEL], tags: [] })),
  );
  api.effects.mockImplementation(catalogs.effects ?? (() => Promise.resolve([BLUR])));
  const el = (host = document.createElement('div'));
  document.body.append(el);
  dispose = render(
    () => (
      <CatalogRevisionProvider>
        <PickerClipboardProvider>
          <CaptureBump />
          <PagePicker />
        </PickerClipboardProvider>
      </CatalogRevisionProvider>
    ),
    el,
  );
  await vi.waitFor(() => {
    if (initial.length > 0 && !el.querySelector('fieldset label')) throw new Error('not loaded');
  });
  await Promise.resolve();
  return el;
}

const PAGE: Page = {
  id: 'p1',
  name: 'Warmup',
  slots: [
    { position: 0, kind: 'scene', name: 'Tunnel' },
    { position: 2, kind: 'effect', name: 'Blur' },
    { position: 9, kind: 'scene', name: 'Deleted' },
  ],
};

function tileNamed(el: HTMLElement, name: string): HTMLElement {
  const caption = [...el.querySelectorAll('span')].find((span) => span.textContent === name);
  if (!caption?.parentElement) throw new Error(`no tile named ${name}`);
  return caption.parentElement;
}

describe('PagePicker', () => {
  it('says so when there are no pages', async () => {
    const el = await mount([]);

    expect(el.textContent).toContain('No pages yet.');
  });

  it('lays a page out eight wide with one empty row under the last filled one', async () => {
    const el = await mount([PAGE]);

    expect(el.querySelectorAll('[draggable]:not(fieldset *)')).toHaveLength(24);
    expect(el.querySelectorAll('[draggable="true"]:not(fieldset *)')).toHaveLength(3);
  });

  it('loads a scene from its slot, hidden in its own picker or not', async () => {
    const el = await mount([PAGE]);
    const tile = tileNamed(el, 'Tunnel') as HTMLButtonElement;

    expect(tile.style.backgroundImage).toContain('/scenes/Tunnel/thumbnail.jpg');
    tile.click();

    expect(loadTox).toHaveBeenCalledWith('C:/Scenes/Tunnel/Tunnel.tox');
  });

  it('draws an effect with an E in place of a thumbnail, and loads it', async () => {
    const el = await mount([PAGE]);
    const tile = tileNamed(el, 'Blur') as HTMLButtonElement;

    expect(tile.firstElementChild?.textContent).toBe('E');
    expect(tile.style.backgroundImage).toBe('');
    expect(tileNamed(el, 'Tunnel').children).toHaveLength(1);
    tile.click();

    expect(loadTox).toHaveBeenCalledWith('C:/Effects/3 Effect/Blur/Blur.tox');
  });

  it('keeps a slot whose scene left the catalog, marked missing and not loadable', async () => {
    const el = await mount([PAGE]);
    const tile = tileNamed(el, 'Deleted');

    expect(tile.tagName).toBe('DIV');
    expect(tile.textContent).toContain('missing');
    tile.click();

    expect(loadTox).not.toHaveBeenCalled();
  });

  it('does not call a slot missing when its catalog failed to load, and says so', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const el = await mount([PAGE], {
      scenes: () => Promise.reject(new Error('GET /api/scenes -> 500')),
    });

    await vi.waitFor(() => expect(el.textContent).toContain('No scene catalog'));
    expect(el.textContent).not.toContain('missing');
    expect(tileNamed(el, 'Blur').getAttribute('aria-disabled')).toBe('false');
    warn.mockRestore();
  });

  it('keeps a slot whose tox has no path pressable, and loads nothing from it', async () => {
    const el = await mount([PAGE], {
      effects: () => Promise.resolve([{ ...BLUR, path: '' }]),
    });
    const tile = tileNamed(el, 'Blur') as HTMLButtonElement;

    expect(tile.disabled).toBe(false);
    expect(tile.getAttribute('aria-disabled')).toBe('true');
    tile.click();

    expect(loadTox).not.toHaveBeenCalled();
  });

  it('resolves a slot once another picker has synced its effect in', async () => {
    const el = await mount([
      { id: 'p1', name: 'Warmup', slots: [{ position: 0, kind: 'effect', name: 'Feedback' }] },
    ]);
    expect(tileNamed(el, 'Feedback').tagName).toBe('DIV');

    api.effects.mockResolvedValue([BLUR, { ...BLUR, name: 'Feedback', path: 'C:/Feedback.tox' }]);
    bumpCatalogs!();

    await vi.waitFor(() => expect(tileNamed(el, 'Feedback').tagName).toBe('BUTTON'));
  });

  it('keeps what it shows and says why when a refresh fails', async () => {
    const el = await mount([PAGE]);
    api.pages.mockRejectedValue(new Error('GET /api/pages -> 500'));

    el.querySelector<HTMLButtonElement>('button[aria-label="Reload"]')!.click();

    await vi.waitFor(() => expect(el.textContent).toContain('Refresh failed'));
    expect(tileNamed(el, 'Tunnel').tagName).toBe('BUTTON');
    expect(el.textContent).not.toContain('No pages yet.');
  });

  it('leaves the header alone when a re-read for another picker fails', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const el = await mount([PAGE]);
    api.pages.mockRejectedValue(new Error('GET /api/pages -> 500'));

    bumpCatalogs!();

    await vi.waitFor(() => expect(warn).toHaveBeenCalled());
    expect(el.textContent).not.toContain('failed');
    warn.mockRestore();
  });

  it('moves a page past the one it is dropped on the right half of', async () => {
    const peak = { id: 'p2', name: 'Peak', slots: [] };
    const el = await mount([PAGE, peak]);
    api.setPageOrder.mockResolvedValue([peak, PAGE]);
    const pill = el.querySelectorAll<HTMLElement>('fieldset > div')[1]!;
    pill.getBoundingClientRect = () => ({ left: 100, width: 40 }) as DOMRect;

    pill.dispatchEvent(
      Object.assign(new Event('drop', { bubbles: true }), {
        clientX: 130,
        dataTransfer: { types: ['application/x-td-page'], getData: () => 'p1' },
      }),
    );

    await vi.waitFor(() => expect(api.setPageOrder).toHaveBeenCalledWith(['p2', 'p1']));
  });

  it('opens the page it created, not one another tab made meanwhile', async () => {
    const el = await mount([PAGE]);
    api.createPage.mockResolvedValue([
      PAGE,
      { id: 'theirs', name: 'intro', slots: [] },
      { id: 'mine', name: 'outro', slots: [] },
    ]);

    el.querySelector<HTMLButtonElement>('button[aria-label="Add a page"]')!.click();
    const input = await vi.waitFor(() => {
      const found = el.querySelector<HTMLInputElement>('input[placeholder="New page"]');
      if (!found) throw new Error('no input');
      return found;
    });
    input.value = 'outro';
    input.form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));

    await vi.waitFor(() => expect(localStorage.getItem('vj-gui:picked-page')).toBe('mine'));
  });

  it('shows the picked page', async () => {
    const el = await mount([PAGE, { id: 'p2', name: 'Peak', slots: [] }]);
    const radios = el.querySelectorAll<HTMLInputElement>('fieldset input[type="radio"]');

    radios[1]!.click();

    expect(el.querySelectorAll('[draggable]:not(fieldset *)')).toHaveLength(8);
  });

  it('switches to a page once a dragged slot has been held over it for one second', async () => {
    const el = await mount([PAGE, { id: 'p2', name: 'Peak', slots: [] }]);
    const pill = el.querySelectorAll<HTMLElement>('fieldset > div')[1]!;
    const holdOver = () =>
      pill.dispatchEvent(
        Object.assign(new Event('dragover', { bubbles: true }), {
          dataTransfer: { types: ['application/x-td-page-slot'] },
        }),
      );
    vi.useFakeTimers();
    try {
      holdOver();
      vi.advanceTimersByTime(900);
      holdOver();
      expect(el.querySelectorAll('[draggable]:not(fieldset *)')).toHaveLength(24);

      vi.advanceTimersByTime(100);
      expect(el.querySelectorAll('[draggable]:not(fieldset *)')).toHaveLength(8);
    } finally {
      vi.useRealTimers();
    }
  });

  it('stays put when the dragged slot leaves the page before the second is up', async () => {
    const el = await mount([PAGE, { id: 'p2', name: 'Peak', slots: [] }]);
    const pill = el.querySelectorAll<HTMLElement>('fieldset > div')[1]!;
    vi.useFakeTimers();
    try {
      pill.dispatchEvent(
        Object.assign(new Event('dragover', { bubbles: true }), {
          dataTransfer: { types: ['application/x-td-page-slot'] },
        }),
      );
      vi.advanceTimersByTime(500);
      pill.dispatchEvent(new Event('dragleave', { bubbles: true }));
      vi.advanceTimersByTime(5000);

      expect(el.querySelectorAll('[draggable]:not(fieldset *)')).toHaveLength(24);
    } finally {
      vi.useRealTimers();
    }
  });

  it('opens on the page picked before a reload', async () => {
    const both = [PAGE, { id: 'p2', name: 'Peak', slots: [] }];
    const first = await mount(both);
    first.querySelectorAll<HTMLInputElement>('fieldset input[type="radio"]')[1]!.click();
    dispose?.();
    first.remove();

    const el = await mount(both);

    expect(el.querySelectorAll('[draggable]:not(fieldset *)')).toHaveLength(8);
  });

  it('falls back to the first page when the remembered one is gone', async () => {
    localStorage.setItem('vj-gui:picked-page', 'deleted');

    const el = await mount([PAGE]);

    expect(el.querySelectorAll('[draggable]:not(fieldset *)')).toHaveLength(24);
  });
});
