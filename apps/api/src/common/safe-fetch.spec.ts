import { assertSafeUrl, isPublicAddress } from './safe-fetch';

describe('isPublicAddress', () => {
  it.each(['8.8.8.8', '104.21.56.206', '172.67.136.172', '2606:4700:3035::6815:38ce'])('allows public %s', (ip) => {
    expect(isPublicAddress(ip)).toBe(true);
  });

  it.each(['10.0.0.1', '127.0.0.1', '169.254.169.254', '172.16.5.4', '192.168.1.1', '100.64.0.1', '::1', 'fe80::1', 'fc00::1', '::ffff:127.0.0.1'])(
    'blocks private %s',
    (ip) => {
      expect(isPublicAddress(ip)).toBe(false);
    },
  );
});

describe('assertSafeUrl', () => {
  it.each(['file:///etc/passwd', 'http://localhost/', 'http://127.0.0.1/', 'http://user:pw@example.com/', 'https://example.com:8443/', 'http://[::1]/'])(
    'rejects %s',
    (url) => {
      expect(() => assertSafeUrl(url)).toThrow();
    },
  );

  it('accepts a normal https link and drops the hash', () => {
    expect(assertSafeUrl('https://github.com/octocat#x').toString()).toBe('https://github.com/octocat');
  });
});
