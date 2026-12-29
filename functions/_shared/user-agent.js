export { parseUA, staleUA } from '../../site/api/report/shared.js';

// 29.12 (owner): a robot behind changing proxies calls itself Chrome on Windows (a new version every time) and takes only the
// file: over HTTP/1.1 and without a referrer. Real browsers reach Cloudflare over HTTP/2 or 3 (31 days of the page counter,
// 572 browsers: HTTP/1.1 only robots). A click on any page carries a referrer and is never touched; phones are left out,
// because an Android download manager may repeat a person's request over HTTP/1.1. Stored as bot 4.
export function robotDownload(u, cf, ref) {
  return !ref && u.dev === 'desktop' && u.br !== 'Other' && /^HTTP\/1/.test((cf && cf.httpProtocol) || '');
}
