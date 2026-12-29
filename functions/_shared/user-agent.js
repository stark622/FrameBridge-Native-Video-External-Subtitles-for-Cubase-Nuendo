export function parseUA(ua) {
  let os = 'Other';
  if (/Windows NT/.test(ua)) os = 'Windows';
  else if (/iPhone|iPad|iPod/.test(ua)) os = 'iOS';
  else if (/Android/.test(ua)) os = 'Android';
  else if (/Mac OS X|Macintosh/.test(ua)) os = 'macOS';
  else if (/CrOS/.test(ua)) os = 'ChromeOS';
  else if (/Linux/.test(ua)) os = 'Linux';
  let br = 'Other';
  if (/Edg\//.test(ua)) br = 'Edge';
  else if (/OPR\/|Opera/.test(ua)) br = 'Opera';
  else if (/YaBrowser/.test(ua)) br = 'Yandex';
  else if (/Firefox\//.test(ua)) br = 'Firefox';
  else if (/Chrome\//.test(ua)) br = 'Chrome';
  else if (/Safari\//.test(ua)) br = 'Safari';
  const dev = /iPad|Tablet/.test(ua) ? 'tablet' : (/Mobi|iPhone|Android/.test(ua) ? 'mobile' : 'desktop');
  const named = /bot|crawl|spider|slurp|headless|lighthouse|preview|inspectiontool|google-|python|curl|wget|phantom|puppeteer|playwright|selenium/i.test(ua);
  // a real Chrome always sends "KHTML, like Gecko" and a four-part version; scrapers often fake a short one
  const fakeChrome = /Chrome\//.test(ua) && (!/KHTML, like Gecko/.test(ua) || /Chrome\/\d+\.\d+ /.test(ua) || (/Windows NT/.test(ua) && !/Win64|WOW64/.test(ua)));
  // 27.12: a new Chrome that also calls itself the 2015 Edge ("Chrome/125 … Edge/12.246") does not exist: a robot from cloud networks
  const impossible = / Edge\/1[2-8]\./.test(ua) && +(/Chrome\/(\d+)/.exec(ua) || [])[1] > 79;
  const bot = named || impossible ? 1 : (fakeChrome || staleUA(ua)) ? 2 : 0;
  return { os, br, dev, bot };
}

// browser strings seen only from crawlers: a Chrome years old (Windows 10/11 Chrome updates itself; 109 is the last for
// Windows 7/8), or an iPhone version ending in "_0", which iOS never sends
export function staleUA(ua) {
  const m = /Chrome\/(\d+)/.exec(ua);
  if (m && (+m[1] < 109 || (/Windows NT 10\.0/.test(ua) && +m[1] < 128))) return true;
  return /iPhone OS \d+_\d+_0 /.test(ua);
}

// 29.12 (owner): a robot behind changing proxies calls itself Chrome on Windows (a new version every time) and takes only the
// file: over HTTP/1.1 and without a referrer. Real browsers reach Cloudflare over HTTP/2 or 3 (31 days of the page counter,
// 572 browsers: HTTP/1.1 only robots). A click on any page carries a referrer and is never touched; phones are left out,
// because an Android download manager may repeat a person's request over HTTP/1.1. Stored as bot 4.
export function robotDownload(u, cf, ref) {
  return !ref && u.dev === 'desktop' && u.br !== 'Other' && /^HTTP\/1/.test((cf && cf.httpProtocol) || '');
}
