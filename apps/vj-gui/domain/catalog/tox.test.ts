import { describe, expect, it } from 'vitest';
import { toxName, toxPath } from './tox';

describe('toxPath', () => {
  it('joins folder and name with forward slashes', () => {
    expect(toxPath('AudioSpectrum', 'AudioSpectrum')).toBe('AudioSpectrum/AudioSpectrum.tox');
  });

  it('converts backslashes in the folder to forward slashes', () => {
    expect(toxPath('Category\\Sub', 'Scene')).toBe('Category/Sub/Scene.tox');
  });

  it('strips a trailing slash from the folder', () => {
    expect(toxPath('AudioSpectrum/', 'AudioSpectrum')).toBe('AudioSpectrum/AudioSpectrum.tox');
  });

  it('returns empty string for an empty folder', () => {
    expect(toxPath('', 'Scene')).toBe('');
  });

  it('returns empty string for an empty name', () => {
    expect(toxPath('Folder', '')).toBe('');
  });
});

describe('toxName', () => {
  it('drops the folder and the .tox', () => {
    expect(toxName('C:/Scenes/AudioSpectrum/AudioSpectrum.tox')).toBe('AudioSpectrum');
  });

  it('accepts backslashes, which a par can hold even though loadScene cannot send them', () => {
    expect(toxName('C:\\Scenes\\A\\A.tox')).toBe('A');
  });

  it('takes the last separator when both kinds appear', () => {
    expect(toxName('C:\\Scenes/A/Nested.tox')).toBe('Nested');
  });

  it('accepts a bare filename, which names a scene even though it names no folder', () => {
    expect(toxName('A.tox')).toBe('A');
  });

  it('keeps a name that is not a .tox, since the par reports whatever it holds', () => {
    expect(toxName('C:/Scenes/A/A.toe')).toBe('A.toe');
  });

  it('is undefined before TD has synced a path', () => {
    expect(toxName(undefined)).toBeUndefined();
  });

  it('is undefined for the empty par a layer starts on', () => {
    expect(toxName('')).toBeUndefined();
  });

  it('is undefined for a path ending in a separator, which names no file', () => {
    expect(toxName('C:/Scenes/A/')).toBeUndefined();
  });
});
