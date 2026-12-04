import { lookup as dnsLookup } from 'node:dns';
import { BlockList, isIP, type LookupFunction } from 'node:net';
import { Agent, fetch as undiciFetch } from 'undici';

/**
 * fetch() for URLs that come from users. Guards against SSRF:
 *  - only http/https on the default ports,
 *  - every hostname is resolved and rejected if it points to a private, loopback,
 *    link-local, CGNAT, multicast or reserved range (v4 and v6),
 *  - the check runs inside the socket's own DNS lookup, so the address that was
 *    validated is the one we connect to (no DNS-rebinding window),
 *  - redirects are followed by hand and re-validated hop by hop,
 *  - bodies are capped in size and requests in time.
 */

export class UnsafeUrlError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UnsafeUrlError';
  }
}

export class FetchFailedError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'FetchFailedError';
  }
}

const blocked = new BlockList();
for (const [net, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
] as const) {
  blocked.addSubnet(net, prefix, 'ipv4');
}
for (const [net, prefix] of [
  ['::', 128],
  ['::1', 128],
  // IPv4-mapped (::ffff:a.b.c.d) is unwrapped and checked as v4 in isPublicAddress. Do not add
  // ::ffff:0:0/96 here: Node's BlockList would then match every IPv4 address too.
  ['64:ff9b::', 96],
  ['100::', 64],
  ['2001:db8::', 32],
  ['fc00::', 7],
  ['fe80::', 10],
  ['ff00::', 8],
] as const) {
  blocked.addSubnet(net, prefix, 'ipv6');
}

export function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return !blocked.check(address, 'ipv4');
  if (family === 6) {
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
    if (mapped) return !blocked.check(mapped[1], 'ipv4');
    return !blocked.check(address, 'ipv6');
  }
  return false;
}

const safeLookup: LookupFunction = (hostname, options, callback) => {
  dnsLookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err, '', 0);
    const list = addresses as unknown as { address: string; family: number }[];
    const bad = list.find((a) => !isPublicAddress(a.address));
    if (bad || list.length === 0) {
      return callback(new UnsafeUrlError(`Blocked address for ${hostname}`), '', 0);
    }
    if ((options as { all?: boolean }).all) {
      return (callback as unknown as (e: null, a: typeof list) => void)(null, list);
    }
    return callback(null, list[0].address, list[0].family);
  });
};

const agent = new Agent({
  connect: { lookup: safeLookup, timeout: 8_000 },
  headersTimeout: 10_000,
  bodyTimeout: 10_000,
});

export function assertSafeUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new UnsafeUrlError('Invalid URL');
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new UnsafeUrlError('Only http(s) URLs');
  if (url.username || url.password) throw new UnsafeUrlError('Credentials in URL are not allowed');
  if (url.port && url.port !== '80' && url.port !== '443') throw new UnsafeUrlError('Non-standard port');
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (isIP(host) && !isPublicAddress(host)) throw new UnsafeUrlError('Private address');
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.internal') || host.endsWith('.local')) {
    throw new UnsafeUrlError('Private hostname');
  }
  url.hash = '';
  return url;
}

export interface SafeFetchOptions {
  accept?: string;
  headers?: Record<string, string>;
  maxBytes?: number;
  timeoutMs?: number;
  maxRedirects?: number;
}

export interface SafeResponse {
  url: string;
  status: number;
  contentType: string;
  text: string;
  body: Buffer;
  truncated: boolean;
}

export const USER_AGENT =
  'Mozilla/5.0 (compatible; WrapAnythingBot/0.1; +https://github.com/combimauri/wrapanything)';

export async function safeFetch(raw: string, options: SafeFetchOptions = {}): Promise<SafeResponse> {
  const maxBytes = options.maxBytes ?? 2_000_000;
  const signal = AbortSignal.timeout(options.timeoutMs ?? 12_000);
  let url = assertSafeUrl(raw);

  for (let hop = 0; hop <= (options.maxRedirects ?? 4); hop++) {
    const res = await undiciFetch(url, {
      dispatcher: agent,
      redirect: 'manual',
      signal,
      headers: {
        'user-agent': USER_AGENT,
        accept: options.accept ?? 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'accept-language': 'es,en;q=0.8',
        ...options.headers,
      },
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      await res.body?.cancel();
      if (!location) throw new FetchFailedError(res.status, 'Redirect without location');
      url = assertSafeUrl(new URL(location, url).toString());
      continue;
    }

    const contentType = res.headers.get('content-type') ?? '';
    let received = 0;
    let truncated = false;
    const chunks: Uint8Array[] = [];
    if (res.body) {
      for await (const chunk of res.body) {
        received += chunk.byteLength;
        if (received > maxBytes) {
          truncated = true;
          break;
        }
        chunks.push(chunk);
      }
    }
    const body = Buffer.concat(chunks);
    if (!res.ok) throw new FetchFailedError(res.status, `Upstream HTTP ${res.status}`);
    const binary = /^(image|audio|video|font)\//i.test(contentType);
    const text = binary ? '' : new TextDecoder(charsetOf(contentType)).decode(body);
    return { url: url.toString(), status: res.status, contentType, text, body, truncated };
  }
  throw new FetchFailedError(310, 'Too many redirects');
}

export async function safeFetchJson<T>(raw: string, options: SafeFetchOptions = {}): Promise<T> {
  const res = await safeFetch(raw, { accept: 'application/json', ...options });
  return JSON.parse(res.text) as T;
}

function charsetOf(contentType: string): string {
  const match = /charset=([^;]+)/i.exec(contentType);
  const charset = match?.[1]?.trim().toLowerCase();
  try {
    return charset ? new TextDecoder(charset).encoding : 'utf-8';
  } catch {
    return 'utf-8';
  }
}
