import { fetchJsonOr } from '@/platform/fetch-json';
import { defaultTextState, isTextState, type TextState } from '@domain/textstate/textstate';

const ENDPOINT = '/api/textstate';

export async function fetchTextState(): Promise<TextState> {
  return fetchJsonOr(
    ENDPOINT,
    isTextState,
    defaultTextState,
    'failed to load text state from server, starting with defaults',
  );
}

export async function saveTextState(state: TextState): Promise<void> {
  const res = await fetch(ENDPOINT, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(state),
    // Lets the save fired from `pagehide` outlive the page.
    keepalive: true,
  });
  if (!res.ok) throw new Error(`PUT ${ENDPOINT} -> ${res.status}`);
}
