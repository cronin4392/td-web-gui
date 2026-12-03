import { render } from 'solid-js/web';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Page } from '@domain/pages/pages';
import { PagePicker } from './PagePicker';
import { PickerClipboardProvider } from './PickerClipboard';

const loadTox = vi.fn().mockResolvedValue(undefined);
let pages: Page[] = [];

vi.mock('@/playback/PlaybackProvider', () => ({
  usePlayback: () => ({ loadTox, selectedLevel: () => 0 }),
}));

vi.mock('./pages-api', () => ({ fetchPages: () => Promise.resolve(pages) }));

vi.mock('@/catalog/scenes-api', () => ({
  fetchCatalog: () =>
    Promise.resolve({
      scenes: [
        {
          name: 'Tunnel',
          tags: [],
          rank: null,
          dark: false,
          hidden: true,
          path: 'C:/Scenes/Tunnel/Tunnel.tox',
          thumbnail: '/scenes/Tunnel/thumbnail.jpg',
        },
      ],
      tags: [],
    }),
}));

vi.mock('@/catalog/effects-api', () => ({
  fetchEffectCatalog: () =>
    Promise.resolve([
      { name: 'Blur', hidden: false, favorite: false, path: 'C:/Effects/3 Effect/Blur/Blur.tox' },
    ]),
}));

let dispose: (() => void) | undefined;
let host: HTMLDivElement | undefined;

afterEach(() => {
  dispose?.();
  host?.remove();
  dispose = host = undefined;
  loadTox.mockClear();
  localStorage.clear();
});

async function mount(initial: Page[]): Promise<HTMLDivElement> {
  pages = initial;
  const el = (host = document.createElement('div'));
  document.body.append(el);
  dispose = render(
    () => (
      <PickerClipboardProvider>
        <PagePicker />
      </PickerClipboardProvider>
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
