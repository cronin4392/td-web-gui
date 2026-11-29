import { For, Show, createSignal, type JSX } from 'solid-js';
import { escapeNewlines, unescapeNewlines } from 'td-core';
import { aliases, type Alias, type ShowRow } from '@domain/textstate/textstate';
import { createContextMenu, type MenuItems } from '@/ui/ContextMenu';
import { adjustReorderTarget, dropIndexForRow, hasDragMime } from '@/ui/dnd';
import { PanelHeader, PanelHeaderButton } from '@/ui/PanelHeader';
import type { ShowEditor } from './show-editor';
import styles from './ShowInfoPanel.module.css';
import { Icon } from '@/ui/Icon';

const ROW_MIME = 'application/x-td-show-row';

function GripIcon(): JSX.Element {
  return (
    <Icon stroke-linecap="round">
      <path d="M1.75 3.5h12.5M1.75 8h12.5M1.75 12.5h12.5" />
    </Icon>
  );
}

function EyeIcon(props: { open: boolean }): JSX.Element {
  return (
    <Icon stroke-linecap="round" stroke-linejoin="round">
      <path d="M1.75 8S4.25 3.25 8 3.25 14.25 8 14.25 8 11.75 12.75 8 12.75 1.75 8 1.75 8Z" />
      <circle cx="8" cy="8" r="2.25" />
      <Show when={!props.open}>
        <path d="M1.75 14.25l12.5-12.5" />
      </Show>
    </Icon>
  );
}

function MultilineText(props: {
  label: string;
  placeholder: string;
  value: string;
  onInput: (value: string) => void;
}): JSX.Element {
  return (
    <textarea
      class={styles.text}
      rows={2}
      aria-label={props.label}
      placeholder={props.placeholder}
      value={unescapeNewlines(props.value)}
      onInput={(event) => props.onInput(escapeNewlines(event.currentTarget.value))}
    />
  );
}

export function ShowInfoPanel(props: {
  editor: ShowEditor;
  class?: string;
  onClose?: () => void;
}): JSX.Element {
  const { editor } = props;
  const menu = createContextMenu({ overTextEntry: true });
  const [dropIndex, setDropIndex] = createSignal<number | null>(null);

  const count = () => editor.state.rows.length;

  function rowMenu(row: ShowRow): MenuItems {
    return [
      {
        label: 'On',
        checked: row.on,
        onSelect: () => editor.toggleRow(row.id),
      },
      'separator',
      { label: 'Delete', danger: true, onSelect: () => editor.removeRow(row.id) },
    ];
  }

  return (
    <section class={`${styles.panel} ${props.class ?? ''}`}>
      <PanelHeader title="Show info">
        <Show when={props.onClose}>
          {(close) => (
            <PanelHeaderButton label="Close show info" onClick={close()}>
              ×
            </PanelHeaderButton>
          )}
        </Show>
      </PanelHeader>

      <div class={styles.body}>
        <ul class={styles.list}>
          <For each={editor.state.rows}>
            {(row, index) => (
              <li
                class={styles.item}
                classList={{ [styles.off!]: !row.on }}
                onDragOver={(event) => {
                  if (!hasDragMime(event.dataTransfer!, ROW_MIME)) return;
                  event.preventDefault();
                  setDropIndex(dropIndexForRow(event, event.currentTarget, index()));
                }}
                onDragLeave={() => setDropIndex(null)}
                onDrop={(event) => {
                  setDropIndex(null);
                  const raw = event.dataTransfer!.getData(ROW_MIME);
                  if (!raw) return;
                  event.preventDefault();
                  const from = Number(raw);
                  const to = dropIndexForRow(event, event.currentTarget, index());
                  editor.moveRow(from, adjustReorderTarget(from, to));
                }}
                onContextMenu={(event) => menu.open(event, rowMenu(row))}
              >
                <Show when={dropIndex() === index()}>
                  <div class={styles.dropIndicator} />
                </Show>
                <Show when={dropIndex() === count() && index() === count() - 1}>
                  <div class={`${styles.dropIndicator} ${styles.dropAfter}`} />
                </Show>
                <span
                  class={styles.handle}
                  draggable="true"
                  title="Drag to reorder"
                  onDragStart={(event) => {
                    const dataTransfer = event.dataTransfer!;
                    const item = event.currentTarget.parentElement!;
                    const box = item.getBoundingClientRect();
                    dataTransfer.setData(ROW_MIME, String(index()));
                    dataTransfer.effectAllowed = 'move';
                    dataTransfer.setDragImage(
                      item,
                      event.clientX - box.left,
                      event.clientY - box.top,
                    );
                  }}
                >
                  <GripIcon />
                </span>
                <button
                  type="button"
                  class={`${styles.iconButton} ${styles.toggle}`}
                  aria-label="On"
                  aria-pressed={row.on}
                  title={row.on ? 'Turn off' : 'Turn on'}
                  onMouseDown={(event) => {
                    if (event.detail > 1) event.preventDefault();
                  }}
                  onClick={() => editor.toggleRow(row.id)}
                >
                  <EyeIcon open={row.on} />
                </button>
                <select
                  class={styles.select}
                  aria-label="Alias"
                  value={row.alias ?? ''}
                  onChange={(event) =>
                    editor.setRowAlias(row.id, (event.currentTarget.value || null) as Alias | null)
                  }
                >
                  <option value="" aria-label="No alias" />
                  <For each={aliases}>{(alias) => <option value={alias}>{alias}</option>}</For>
                </select>
                <MultilineText
                  label="Row text"
                  placeholder="Text"
                  value={row.text}
                  onInput={(text) => editor.setRowText(row.id, text)}
                />
              </li>
            )}
          </For>
          <Show when={count() === 0}>
            <li class={styles.empty}>No rows yet.</li>
          </Show>
        </ul>
        <button
          type="button"
          class={`${styles.iconButton} ${styles.add}`}
          aria-label="Add a show row"
          onClick={() => editor.addRow()}
        >
          +
        </button>
      </div>

      {menu.element}
    </section>
  );
}
