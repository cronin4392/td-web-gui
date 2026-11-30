import { createSignal, type Accessor } from 'solid-js';
import type { StreamSubtype } from '@domain/camera/camera';
import { createRecordReader, decodeConfigPayload } from '@domain/camera/stream';
import { cameraStreamUrl } from './camera-api';

export type StreamStatus = 'connecting' | 'playing' | 'ended' | 'error';

export interface CameraStream {
  status: Accessor<StreamStatus>;
  error: Accessor<string | undefined>;
  close: () => void;
}

/** The sub stream is disabled on this camera. */
export const DEFAULT_STREAM: StreamSubtype = 'main';

/** Past this many undecoded frames the stream is behind; skip to the next keyframe. */
const MAX_QUEUED_FRAMES = 8;
const RTP_HZ = 90_000;

export function createCameraStream(options: {
  subtype: StreamSubtype;
  canvas: HTMLCanvasElement;
}): CameraStream {
  const [status, setStatus] = createSignal<StreamStatus>('connecting');
  const [error, setError] = createSignal<string>();
  const controller = new AbortController();
  let decoder: VideoDecoder | undefined;
  let awaitingKey = true;

  function fail(message: string): void {
    setError(message);
    setStatus('error');
    controller.abort();
  }

  function draw(frame: VideoFrame): void {
    const { canvas } = options;
    if (canvas.width !== frame.displayWidth || canvas.height !== frame.displayHeight) {
      canvas.width = frame.displayWidth;
      canvas.height = frame.displayHeight;
    }
    canvas.getContext('2d')?.drawImage(frame, 0, 0);
    frame.close();
    if (status() === 'connecting') setStatus('playing');
  }

  const reader = createRecordReader((record) => {
    if (record.kind === 'config') {
      decoder?.close();
      decoder = new VideoDecoder({
        output: draw,
        error: (err) => fail(`decoder: ${err.message}`),
      });
      decoder.configure({
        codec: decodeConfigPayload(record.payload).codec,
        optimizeForLatency: true,
      });
      awaitingKey = true;
      return;
    }
    if (!decoder) return;
    if (record.kind === 'key') awaitingKey = false;
    else if (awaitingKey) return;
    if (decoder.decodeQueueSize > MAX_QUEUED_FRAMES && record.kind === 'delta') {
      awaitingKey = true;
      return;
    }
    decoder.decode(
      new EncodedVideoChunk({
        type: record.kind,
        timestamp: Math.round((record.timestamp / RTP_HZ) * 1_000_000),
        data: record.payload,
      }),
    );
  });

  async function run(): Promise<void> {
    if (typeof VideoDecoder === 'undefined') {
      fail('WebCodecs is unavailable: open the GUI on localhost or over https');
      return;
    }
    const res = await fetch(cameraStreamUrl(options.subtype), { signal: controller.signal });
    if (!res.ok || !res.body) {
      fail((await res.text()) || `${res.status} ${res.statusText}`);
      return;
    }
    const body = res.body.getReader();
    for (;;) {
      const { done, value } = await body.read();
      if (done) break;
      reader.push(value);
    }
    setStatus('ended');
  }

  run().catch((err: unknown) => {
    if (controller.signal.aborted) return;
    fail(err instanceof Error ? err.message : String(err));
  });

  return {
    status,
    error,
    close() {
      controller.abort();
      if (decoder && decoder.state !== 'closed') decoder.close();
      decoder = undefined;
    },
  };
}
