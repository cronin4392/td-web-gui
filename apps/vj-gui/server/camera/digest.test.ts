// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { digestAuthorization, parseDigestChallenge } from './digest';

const RFC_7616_CHALLENGE =
  'Digest realm="http-auth@example.org", qop="auth, auth-int", algorithm=MD5, ' +
  'nonce="7ypf/xlj9XXwfDPEoM4URrv/xwf94BcCAzFZH4GiTo0v", opaque="FQhe/qaU925kfnzjCev0ciny7QMkPqMAFRtzCUYo5tdS"';

describe('parseDigestChallenge', () => {
  it('reads quoted and bare fields', () => {
    expect(parseDigestChallenge(RFC_7616_CHALLENGE)).toEqual({
      realm: 'http-auth@example.org',
      nonce: '7ypf/xlj9XXwfDPEoM4URrv/xwf94BcCAzFZH4GiTo0v',
      qop: 'auth, auth-int',
      opaque: 'FQhe/qaU925kfnzjCev0ciny7QMkPqMAFRtzCUYo5tdS',
      algorithm: 'MD5',
    });
  });

  it('rejects other schemes and incomplete challenges', () => {
    expect(parseDigestChallenge('Basic realm="x"')).toBeUndefined();
    expect(parseDigestChallenge('Digest realm="x"')).toBeUndefined();
    expect(parseDigestChallenge(undefined)).toBeUndefined();
  });
});

describe('digestAuthorization', () => {
  it('matches the RFC 7616 MD5 worked example', () => {
    const header = digestAuthorization(
      parseDigestChallenge(RFC_7616_CHALLENGE)!,
      { username: 'Mufasa', password: 'Circle of Life' },
      'GET',
      '/dir/index.html',
      'f2/wE4q74E6zIJEtWaHKaf5wv/H5QzzpXusqGemxURZJ',
    );
    expect(header).toContain('response="8ca523f5e9506fed4657c9700eebdbec"');
    expect(header).toContain('qop=auth');
    expect(header).toContain('nc=00000001');
    expect(header).toContain('opaque="FQhe/qaU925kfnzjCev0ciny7QMkPqMAFRtzCUYo5tdS"');
  });

  it('uses the qop-less form when the challenge has none', () => {
    const header = digestAuthorization(
      { realm: 'Login to 1234', nonce: 'abc' },
      { username: 'admin', password: 'pw' },
      'DESCRIBE',
      'rtsp://cam/stream',
    );
    expect(header).not.toContain('qop');
    expect(header).not.toContain('cnonce');
    expect(header).toContain('uri="rtsp://cam/stream"');
  });
});
