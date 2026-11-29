// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { CgiClient } from './cgi';
import {
  patchFields,
  readCameraSettings,
  settingsFromConfig,
  writeCameraSettings,
} from './settings';

const NIGHT_RUNNING = [
  'table.VideoInMode[0].Mode=0',
  'table.VideoInMode[0].Config[0]=1',
  'table.VideoColor[0][0].Brightness=50',
  'table.VideoColor[0][1].Brightness=61',
  'table.VideoColor[0][1].Contrast=52',
  'table.VideoColor[0][1].Saturation=53',
  'table.VideoColor[0][1].Gamma=54',
  'table.VideoColor[0][1].Hue=50',
  'table.VideoInSharpness[0][1].Sharpness=55',
  'table.VideoImageControl[0].Mirror=true',
  'table.VideoImageControl[0].Flip=false',
  'table.Lighting_V2[0][1][0].Mode=Manual',
  'table.Lighting_V2[0][1][0].MiddleLight[0].Light=70',
  'table.Lighting_V2[0][1][1].Mode=Off',
];

function config(lines: string[]): Map<string, string> {
  return new Map(lines.map((l) => l.replace(/^table\./, '').split('=') as [string, string]));
}

describe('settingsFromConfig', () => {
  it('reads the running profile', () => {
    expect(settingsFromConfig(config(NIGHT_RUNNING))).toEqual({
      profile: 'night',
      picture: {
        brightness: 61,
        contrast: 52,
        saturation: 53,
        sharpness: 55,
        gamma: 54,
        mirror: true,
      },
      ir: { mode: 'Manual', intensity: 70 },
    });
  });

  it('names Schedule and Day/Night modes and falls back to the Day slot', () => {
    const lines = NIGHT_RUNNING.map((l) =>
      l.startsWith('table.VideoInMode[0].Mode') ? 'table.VideoInMode[0].Mode=2' : l,
    ).map((l) => l.replace('[0][1]', '[0][0]').replace('Config[0]=1', 'Config[0]=0'));
    expect(settingsFromConfig(config(lines)).profile).toBe('daynight');
    expect(settingsFromConfig(config(lines)).picture.brightness).toBe(61);
  });

  it('fails loudly on a missing key', () => {
    expect(() => settingsFromConfig(config(NIGHT_RUNNING.slice(0, 5)))).toThrow(/has no /);
  });
});

describe('patchFields', () => {
  it('aims picture and IR fields at the running profile', () => {
    expect(
      patchFields({ picture: { brightness: 40, mirror: false }, ir: { mode: 'Off' } }, 2),
    ).toEqual({
      'VideoColor[0][2].Brightness': '40',
      'VideoImageControl[0].Mirror': 'false',
      'Lighting_V2[0][2][0].Mode': 'Off',
    });
  });

  it('switches profile and aims the rest at the new one', () => {
    expect(patchFields({ profile: 'day', ir: { intensity: 5 } }, 1)).toEqual({
      'VideoInMode[0].Mode': '0',
      'VideoInMode[0].Config[0]': '0',
      'Lighting_V2[0][0][0].MiddleLight[0].Light': '5',
    });
  });
});

function fakeCgi(tables: Record<string, string[]>) {
  const calls: string[] = [];
  const cgi: CgiClient = {
    async get(path) {
      calls.push(path);
      const name = /name=(\w+)/.exec(path)?.[1];
      if (path.includes('action=setConfig')) return 'OK\r\n';
      return `${(tables[name!] ?? []).join('\r\n')}\r\n`;
    },
  };
  return { cgi, calls };
}

const TABLES = {
  VideoInMode: NIGHT_RUNNING.filter((l) => l.includes('VideoInMode')),
  VideoColor: NIGHT_RUNNING.filter((l) => l.includes('VideoColor')),
  VideoInSharpness: NIGHT_RUNNING.filter((l) => l.includes('VideoInSharpness')),
  VideoImageControl: NIGHT_RUNNING.filter((l) => l.includes('VideoImageControl')),
  Lighting_V2: NIGHT_RUNNING.filter((l) => l.includes('Lighting_V2')),
};

describe('readCameraSettings / writeCameraSettings', () => {
  it('merges every table into one read', async () => {
    const { cgi, calls } = fakeCgi(TABLES);
    const settings = await readCameraSettings(cgi);
    expect(settings.profile).toBe('night');
    expect(calls).toHaveLength(5);
    expect(
      calls.every((c) => c.startsWith('/cgi-bin/configManager.cgi?action=getConfig&name=')),
    ).toBe(true);
  });

  it('writes one setConfig against the running profile, then re-reads', async () => {
    const { cgi, calls } = fakeCgi(TABLES);
    await writeCameraSettings(cgi, { picture: { gamma: 10 } });
    const write = calls.find((c) => c.includes('setConfig'));
    expect(write).toBe('/cgi-bin/configManager.cgi?action=setConfig&VideoColor[0][1].Gamma=10');
    expect(calls.indexOf(write!)).toBe(1);
    expect(calls.length).toBe(1 + 1 + 5);
  });

  it('skips the write when the patch is empty', async () => {
    const { cgi, calls } = fakeCgi(TABLES);
    await writeCameraSettings(cgi, {});
    expect(calls.some((c) => c.includes('setConfig'))).toBe(false);
  });

  it('surfaces a refused write', async () => {
    const { cgi } = fakeCgi(TABLES);
    cgi.get = async () => 'Error\r\n';
    await expect(writeCameraSettings(cgi, { ir: { mode: 'Auto' } })).rejects.toThrow(/refused/);
  });
});
