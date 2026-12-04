import {
  For,
  Index,
  Show,
  createEffect,
  createMemo,
  createResource,
  createSignal,
  on,
  onCleanup,
  type JSX,
} from 'solid-js';
import {
  PAGE_COLUMNS,
  entryForTox,
  pageRows,
  type Page,
  type PageEntry,
  type PageSlot,
} from '@domain/pages/pages';
import { useCatalogRevision } from '@/catalog/CatalogRevision';
import { createCatalogPicker } from '@/catalog/createCatalogPicker';
import { requireEffectCatalog } from '@/catalog/effects-api';
import { requireCatalog } from '@/catalog/scenes-api';
import { usePlayback } from '@/playback/PlaybackProvider';
import { useRigClipboard } from '@/playback/RigClipboard';
import { createContextMenu, type MenuItems } from '@/ui/ContextMenu';
import { adjustReorderTarget, dropIndexForColumn, hasDragMime, moveItem } from '@/ui/dnd';
import { PanelHeader, PanelHeaderButton } from '@/ui/PanelHeader';
import { RadioButton } from '@/ui/RadioButton';
import { RadioGroup } from '@/ui/RadioGroup';
import {
  clearPageSlot,
  createPage,
  deletePage,
  fetchPages,
  movePageSlot,
  renamePage,
  requirePages,
  setPageOrder,
  setPageSlot,
} from './pages-api';
import { ENTRY_MIME, draggedEntry } from './dnd';
import { usePickerClipboard } from './PickerClipboard';
import toolbarStyles from '@/catalog/PickerToolbar.module.css';
import sceneStyles from '@/catalog/SceneSelector.module.css';
import styles from './PagePicker.module.css';

const PAGE_MIME = 'application/x-td-page';
const PAGE_SLOT_MIME = 'application/x-td-page-slot';

function carriesPlacement(dataTransfer: DataTransfer): boolean {
  return hasDragMime(dataTransfer, PAGE_SLOT_MIME) || hasDragMime(dataTransfer, ENTRY_MIME);
}

// Undefined, not an empty catalog: against an empty one every Page slot would read as Missing.
async function unlessUnavailable<T>(read: Promise<T>, kind: string): Promise<T | undefined> {
  try {
    return await read;
  } catch (err) {
    console.warn(`[vj-gui] failed to load the ${kind} catalog`, err);
    return undefined;
  }
}

const PAGE_HOVER_MS = 1000;

const PICKED_PAGE_KEY = 'vj-gui:picked-page';

function storedPageId(): string | null {
  try {
    return localStorage.getItem(PICKED_PAGE_KEY);
  } catch {
    return null;
  }
}

export function PagePicker(props: {
  class?: string;
  hidden?: boolean;
  heading?: JSX.Element;
}): JSX.Element {
  const { loadTox, selectedLevel } = usePlayback();
  const pickerClipboard = usePickerClipboard();
  const rigClipboard = useRigClipboard();
  const menu = createContextMenu();

  const [scenes, { mutate: setScenes }] = createResource(() =>
    unlessUnavailable(requireCatalog(), 'scene'),
  );
  const [effects, { mutate: setEffects }] = createResource(() =>
    unlessUnavailable(requireEffectCatalog(), 'effect'),
  );
  const picker = createCatalogPicker<Page[]>({
    fetch: fetchPages,
    // All three reject on failure, so a failed refresh leaves what is on screen and reports why.
    sync: async () => {
      const [nextScenes, nextEffects, nextPages] = await Promise.all([
        requireCatalog(),
        requireEffectCatalog(),
        requirePages(),
      ]);
      setScenes(() => nextScenes);
      setEffects(() => nextEffects);
      return nextPages;
    },
    initialValue: [],
    load: loadTox,
  });

  createEffect(on(useCatalogRevision().revision, () => void picker.reread(), { defer: true }));

  const sceneByName = createMemo(
    () => new Map((scenes()?.scenes ?? []).map((scene) => [scene.name, scene])),
  );
  const effectByName = createMemo(
    () => new Map((effects() ?? []).map((effect) => [effect.name, effect])),
  );

  const pathOf = (entry: PageEntry): string | undefined =>
    (entry.kind === 'scene' ? sceneByName() : effectByName()).get(entry.name)?.path;

  // A catalog still loading, or one that failed to load, has not said no.
  const isMissing = (entry: PageEntry): boolean =>
    (entry.kind === 'scene' ? scenes() : effects()) !== undefined && pathOf(entry) === undefined;

  const unavailable = (): string | undefined => {
    const kinds = [
      !scenes.loading && !scenes() && 'scene',
      !effects.loading && !effects() && 'effect',
    ].filter(Boolean);
    return kinds.length > 0 ? `No ${kinds.join(' or ')} catalog: reload to retry` : undefined;
  };

  const pages = () => picker.catalog();
  const pageIds = createMemo(() => pages().map((page) => page.id));
  const pageById = (id: string) => pages().find((page) => page.id === id);

  const [pickedId, setPicked] = createSignal<string | null>(storedPageId());

  function setPickedId(id: string): void {
    setPicked(id);
    try {
      localStorage.setItem(PICKED_PAGE_KEY, id);
    } catch {
      // The choice just isn't remembered.
    }
  }
  const page = createMemo(() => pages().find((p) => p.id === pickedId()) ?? pages()[0]);

  const pageSlots = createMemo((): (PageSlot | undefined)[] => {
    const current = page();
    if (!current) return [];
    const byPosition = new Map(current.slots.map((slot) => [slot.position, slot]));
    return Array.from({ length: pageRows(current) * PAGE_COLUMNS }, (_, position) =>
      byPosition.get(position),
    );
  });

  const [renaming, setRenaming] = createSignal<string | null>(null);
  const [adding, setAdding] = createSignal(false);
  const [dragPage, setDragPage] = createSignal<string | null>(null);
  const [dragPageSlot, setDragPageSlot] = createSignal<{ page: string; position: number } | null>(
    null,
  );
  const [dropPageSlot, setDropPageSlot] = createSignal<number | null>(null);
  const [hoverPage, setHoverPage] = createSignal<string | null>(null);
  let hoverTimer: ReturnType<typeof setTimeout> | undefined;

  function stopPageHover(): void {
    clearTimeout(hoverTimer);
    hoverTimer = undefined;
    setHoverPage(null);
  }
  onCleanup(stopPageHover);

  function holdOverPage(id: string): void {
    if (hoverPage() === id || page()?.id === id) return;
    stopPageHover();
    setHoverPage(id);
    hoverTimer = setTimeout(() => {
      stopPageHover();
      setPickedId(id);
    }, PAGE_HOVER_MS);
  }

  function endPageSlotDrag(): void {
    setDragPageSlot(null);
    setDropPageSlot(null);
    stopPageHover();
  }

  // Enter submits and Escape blurs, so both handlers fire for one edit; the second returns here.
  function commitCreate(value: string): void {
    if (!adding()) return;
    setAdding(false);
    const name = value.trim();
    if (!name) return;
    void picker.edit(async () => {
      const known = new Set(pageIds());
      const next = await createPage(name);
      // The last one: a Page another tab made since this one last read is unknown here too.
      const created = next.findLast((p) => !known.has(p.id));
      if (created) setPickedId(created.id);
      return next;
    });
  }

  function commitRename(id: string, value: string): void {
    if (renaming() !== id) return;
    setRenaming(null);
    const name = value.trim();
    if (!name || name === pageById(id)?.name) return;
    void picker.edit(() => renamePage(id, name));
  }

  function pageMenu(id: string): MenuItems {
    const held = pageById(id)?.slots.length ?? 0;
    return [
      { label: 'Rename', onSelect: () => setRenaming(id) },
      {
        // Nothing confirms this, so the label carries the cost instead.
        label: held === 0 ? 'Delete' : `Delete (${held} page slot${held === 1 ? '' : 's'})`,
        danger: true,
        onSelect: () => void picker.edit(() => deletePage(id)),
      },
    ];
  }

  function pageSlotMenu(pageId: string, position: number, slot: PageSlot | undefined): MenuItems {
    const pasteItem = (label: string, entry: PageEntry | undefined) => ({
      label: entry ? `${label} "${entry.name}"` : label,
      disabled: !entry,
      onSelect: () => {
        if (entry) void picker.edit(() => setPageSlot(pageId, position, entry));
      },
    });
    const tox = rigClipboard.tox();
    const pastes = [
      pasteItem('Paste', pickerClipboard.entry()),
      pasteItem(
        'Paste layer',
        tox
          ? entryForTox(tox, { scenes: scenes()?.scenes ?? [], effects: effects() ?? [] })
          : undefined,
      ),
    ];
    if (!slot) return pastes;
    return [
      { label: 'Copy', onSelect: () => pickerClipboard.copy(slot) },
      ...pastes,
      'separator',
      { label: 'Clear', onSelect: () => void picker.edit(() => clearPageSlot(pageId, position)) },
    ];
  }

  function dropOnPage(event: DragEvent, id: string): void {
    const data = event.dataTransfer;
    if (!data || !hasDragMime(data, PAGE_MIME)) return;
    event.preventDefault();
    setDragPage(null);
    const all = pageIds();
    const from = all.indexOf(data.getData(PAGE_MIME));
    const onto = all.indexOf(id);
    if (from < 0 || onto < 0) return;
    const to = adjustReorderTarget(
      from,
      dropIndexForColumn(event, event.currentTarget as Element, onto),
    );
    if (from === to) return;
    void picker.edit(() => setPageOrder(moveItem(all, from, to)));
  }

  function dropOnPageSlot(event: DragEvent, pageId: string, position: number): void {
    const data = event.dataTransfer;
    if (!data) return;
    if (hasDragMime(data, ENTRY_MIME)) {
      event.preventDefault();
      endPageSlotDrag();
      const entry = draggedEntry(data);
      if (entry) void picker.edit(() => setPageSlot(pageId, position, entry));
      return;
    }
    if (!hasDragMime(data, PAGE_SLOT_MIME)) return;
    event.preventDefault();
    const from = dragPageSlot();
    endPageSlotDrag();
    if (!from || (from.page === pageId && from.position === position)) return;
    void picker.edit(() => movePageSlot(from.page, from.position, position, pageId));
  }

  // An accessor, not a slot: a paste over a filled Page slot changes what this position holds.
  function tile(slot: () => PageSlot): JSX.Element {
    const thumbnail = () =>
      slot().kind === 'scene' ? sceneByName().get(slot().name)?.thumbnail : undefined;
    const mark = (): JSX.Element => (
      <Show when={slot().kind === 'effect'}>
        <span class={styles.effectMark}>E</span>
      </Show>
    );
    return (
      <Show
        when={!isMissing(slot())}
        fallback={
          // Not a button: a disabled one swallows the press a drag or a menu starts from.
          <div
            class={`${sceneStyles.tile} ${styles.missing}`}
            title={`${slot().name} is not in the ${slot().kind} catalog`}
          >
            {mark()}
            <span class={styles.missingMark}>missing</span>
            <span class={`${sceneStyles.caption} ${styles.missingCaption}`}>{slot().name}</span>
          </div>
        }
      >
        <button
          type="button"
          class={sceneStyles.tile}
          style={{ 'background-image': thumbnail() ? `url("${thumbnail()}")` : undefined }}
          // Not `disabled`, for the same reason the Missing tile is not a button.
          aria-disabled={!pathOf(slot())}
          onClick={() => {
            const path = pathOf(slot());
            if (path) void picker.loadTox(path);
          }}
        >
          {mark()}
          <span class={sceneStyles.caption}>{slot().name}</span>
        </button>
      </Show>
    );
  }

  return (
    <section
      class={[sceneStyles.selector, props.class].filter(Boolean).join(' ')}
      hidden={props.hidden}
      // A pointer move means the drag is over: `dragend` can fire on an unmounted slot or in the Effect picker.
      onPointerMove={() => {
        if (dragPageSlot() || dropPageSlot() !== null || hoverPage()) endPageSlotDrag();
      }}
    >
      <PanelHeader title="Pages" heading={props.heading}>
        <Show when={picker.error() ?? unavailable()}>
          {(message) => <p class={toolbarStyles.error}>{message()}</p>}
        </Show>
        <PanelHeaderButton
          label={picker.refreshing() ? 'Reloading…' : 'Reload'}
          disabled={picker.refreshing()}
          onClick={() => void picker.refresh()}
        >
          ↻
        </PanelHeaderButton>
      </PanelHeader>

      <div class={sceneStyles.scenes}>
        <Show when={page()} fallback={<p class={sceneStyles.empty}>No pages yet.</p>}>
          {(current) => (
            <div class={sceneStyles.grid} data-live={selectedLevel() > 0}>
              <Index each={pageSlots()}>
                {(slot, position) => (
                  <div
                    class={`${sceneStyles.cell} ${styles.pageSlot}`}
                    data-dragging={
                      dragPageSlot()?.page === current().id && dragPageSlot()?.position === position
                    }
                    data-drop={dropPageSlot() === position}
                    draggable={slot() !== undefined}
                    onDragStart={(event) => {
                      if (!event.dataTransfer) return;
                      event.dataTransfer.setData(PAGE_SLOT_MIME, String(position));
                      event.dataTransfer.effectAllowed = 'move';
                      setDragPageSlot({ page: current().id, position });
                    }}
                    onDragOver={(event) => {
                      if (!event.dataTransfer || !carriesPlacement(event.dataTransfer)) return;
                      event.preventDefault();
                      setDropPageSlot(position);
                    }}
                    onDragLeave={() => setDropPageSlot(null)}
                    onDrop={(event) => dropOnPageSlot(event, current().id, position)}
                    onDragEnd={endPageSlotDrag}
                    onContextMenu={(event) =>
                      menu.open(event, pageSlotMenu(current().id, position, slot()))
                    }
                  >
                    <Show when={slot()} fallback={<div class={styles.vacant} />}>
                      {(filled) => tile(filled)}
                    </Show>
                  </div>
                )}
              </Index>
            </div>
          )}
        </Show>
      </div>

      <div
        class={sceneStyles.tags}
        onWheel={(event) => {
          if (!event.deltaY) return;
          event.preventDefault();
          event.currentTarget.scrollLeft += event.deltaY;
        }}
      >
        <RadioGroup name="page" direction="horizontal" label="Page">
          <For each={pageIds()}>
            {(id) => (
              <div
                class={sceneStyles.tagSlot}
                data-dragging={dragPage() === id}
                // A draggable ancestor stops Chrome placing a caret in the rename input.
                draggable={renaming() !== id}
                onDragStart={(event) => {
                  event.dataTransfer?.setData(PAGE_MIME, id);
                  setDragPage(id);
                }}
                onDragOver={(event) => {
                  const data = event.dataTransfer;
                  if (!data) return;
                  if (carriesPlacement(data)) {
                    // Accepted so the cursor doesn't read as refused while the hold counts down.
                    event.preventDefault();
                    holdOverPage(id);
                    return;
                  }
                  if (hasDragMime(data, PAGE_MIME)) event.preventDefault();
                }}
                onDragLeave={(event) => {
                  if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
                  if (hoverPage() === id) stopPageHover();
                }}
                onDrop={(event) => {
                  stopPageHover();
                  dropOnPage(event, id);
                }}
                onDragEnd={() => setDragPage(null)}
                onContextMenu={(event) => menu.open(event, pageMenu(id))}
              >
                <Show
                  when={renaming() === id}
                  fallback={
                    <RadioButton
                      checked={page()?.id === id}
                      highlighted={hoverPage() === id}
                      onSelect={() => setPickedId(id)}
                    >
                      <span title={pageById(id)?.name}>{pageById(id)?.name}</span>
                    </RadioButton>
                  }
                >
                  <form
                    class={sceneStyles.tagForm}
                    onSubmit={(event) => {
                      event.preventDefault();
                      commitRename(
                        id,
                        (event.currentTarget.elements.namedItem('page') as HTMLInputElement).value,
                      );
                    }}
                  >
                    <input
                      name="page"
                      class={sceneStyles.tagInput}
                      value={pageById(id)?.name ?? ''}
                      ref={(el) => {
                        queueMicrotask(() => {
                          el.focus();
                          el.select();
                        });
                      }}
                      onBlur={(event) => commitRename(id, event.currentTarget.value)}
                      onKeyDown={(event) => {
                        if (event.key === 'Escape') setRenaming(null);
                      }}
                    />
                  </form>
                </Show>
              </div>
            )}
          </For>
        </RadioGroup>

        <Show
          when={adding()}
          fallback={
            <button
              type="button"
              class={sceneStyles.tagAdd}
              aria-label="Add a page"
              onClick={() => setAdding(true)}
            >
              +
            </button>
          }
        >
          <form
            class={sceneStyles.tagForm}
            onSubmit={(event) => {
              event.preventDefault();
              commitCreate(
                (event.currentTarget.elements.namedItem('page') as HTMLInputElement).value,
              );
            }}
          >
            <input
              name="page"
              class={sceneStyles.tagInput}
              placeholder="New page"
              ref={(el) => queueMicrotask(() => el.focus())}
              onBlur={(event) => commitCreate(event.currentTarget.value)}
              onKeyDown={(event) => {
                if (event.key === 'Escape') setAdding(false);
              }}
            />
          </form>
        </Show>
      </div>

      {menu.element}
    </section>
  );
}
