import {
  createContext,
  createMemo,
  createSignal,
  onCleanup,
  useContext,
  type Accessor,
  type JSX,
} from 'solid-js';
import { useTextState } from '@/textstate/context';
import { InputClient, loadOnLayer } from './clients';
import { usePlayback } from './PlaybackProvider';

interface Copied {
  path: string;
  layout?: string;
  color?: string;
  overrides: string[];
}

export interface RigClipboard {
  tox: Accessor<string | undefined>;
}

const RigClipboardContext = createContext<RigClipboard>();

/** The rig's MIDI store/recall buttons: copy the selected layer's scene, layout,
 * color and text overrides, and paste them onto whichever layer is selected
 * later. Must render inside `PlaybackProvider` and `TextStateProvider`. */
export function RigClipboardProvider(props: { children: JSX.Element }): JSX.Element {
  const { selectedLayer, connections } = usePlayback();
  const textState = useTextState();
  const input = InputClient.useConnection();
  const [copied, setCopied] = createSignal<Copied | undefined>(undefined);

  // Memoized, like PlaybackProvider's level binding: `signal()` warns on every call for a read-only name.
  const selected = createMemo(() => {
    const connection = connections()[selectedLayer()];
    return (
      connection && {
        activeScene: connection.signal('activeScene'),
        layout: connection.signal('layout'),
        color: connection.signal('color'),
      }
    );
  });

  onCleanup(
    input.handle('copyLayer', () => {
      const path = selected()?.activeScene.value();
      if (!path) return;
      setCopied({
        path,
        layout: selected()?.layout.value(),
        color: selected()?.color.value(),
        overrides: [...(textState.state.overrides[selectedLayer()] ?? [])],
      });
    }),
  );

  onCleanup(
    input.handle('pasteLayer', async () => {
      const clipboard = copied();
      if (!clipboard) return;
      const { overrides, ...scene } = clipboard;
      const layer = selectedLayer();
      try {
        await loadOnLayer(layer, connections(), scene);
        textState.setOverrides(layer, overrides);
      } catch (error) {
        console.warn('[vj-gui] paste failed', error);
      }
    }),
  );

  return (
    <RigClipboardContext.Provider value={{ tox: () => copied()?.path }}>
      {props.children}
    </RigClipboardContext.Provider>
  );
}

export function useRigClipboard(): RigClipboard {
  const ctx = useContext(RigClipboardContext);
  if (!ctx) throw new Error('useRigClipboard() called outside <RigClipboardProvider>');
  return ctx;
}
