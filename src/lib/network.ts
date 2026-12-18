const DEFAULT_PARTYKIT_PORT = '1999';

const explicitAppUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
const explicitPartyKitHost = process.env.NEXT_PUBLIC_PARTYKIT_HOST?.trim();

type BrowserLocationLike = Pick<Location, 'origin' | 'host' | 'hostname'>;

function trimTrailingSlash(value: string): string {
  return value.replace(/\/+$/, '');
}

function stripIpv6Brackets(value: string): string {
  return value.replace(/^\[/, '').replace(/\]$/, '');
}

function getHostnameFromHost(value: string): string {
  if (!value) return '';
  if (value.startsWith('[')) {
    const bracketIndex = value.indexOf(']');
    return stripIpv6Brackets(bracketIndex >= 0 ? value.slice(0, bracketIndex + 1) : value);
  }

  return value.split(':')[0] ?? '';
}

function getHostnameFromUrl(value: string): string {
  try {
    return new URL(value).hostname;
  } catch {
    return '';
  }
}

function getHostFromUrl(value: string): string {
  try {
    return new URL(value).host;
  } catch {
    return '';
  }
}

function isValidAbsoluteUrl(value: string): boolean {
  try {
    new URL(value);
    return true;
  } catch {
    return false;
  }
}

export function isLocalHostname(value: string): boolean {
  const normalized = stripIpv6Brackets(value).toLowerCase();
  return normalized === 'localhost' || normalized === '127.0.0.1' || normalized === '::1';
}

export function resolveAppOrigin(browserLocation?: BrowserLocationLike): string {
  const fallbackOrigin = browserLocation?.origin ?? '';
  return trimTrailingSlash(explicitAppUrl ?? fallbackOrigin);
}

export function resolvePartyKitHost(browserLocation?: BrowserLocationLike): string {
  if (explicitPartyKitHost) return explicitPartyKitHost;

  const browserHostname = browserLocation?.hostname ?? '';
  if (!browserHostname) {
    return `localhost:${DEFAULT_PARTYKIT_PORT}`;
  }

  return `${browserHostname}:${DEFAULT_PARTYKIT_PORT}`;
}

export function buildJoinUrl(pin: string, browserLocation?: BrowserLocationLike): string {
  const appOrigin = resolveAppOrigin(browserLocation);
  if (!appOrigin || !isValidAbsoluteUrl(appOrigin)) return '';

  try {
    const url = new URL('/play', `${appOrigin}/`);
    url.searchParams.set('pin', pin);
    return url.toString();
  } catch {
    return '';
  }
}

export function getRuntimeNetworkConfig(browserLocation?: BrowserLocationLike) {
  const appOrigin = resolveAppOrigin(browserLocation);
  const partyHost = resolvePartyKitHost(browserLocation);
  const appHostname = getHostnameFromUrl(appOrigin);
  const partyHostname = getHostnameFromHost(partyHost);
  const issues: string[] = [];

  if (explicitAppUrl && !isValidAbsoluteUrl(explicitAppUrl)) {
    issues.push('NEXT_PUBLIC_APP_URL must be a full URL like http://192.168.1.25:3000.');
  }

  if (appOrigin && isLocalHostname(appHostname)) {
    issues.push(
      explicitAppUrl
        ? 'NEXT_PUBLIC_APP_URL points to localhost, so other phones will not be able to open the join page.'
        : 'This host page is using localhost. Open /host with your laptop Wi‑Fi IP or set NEXT_PUBLIC_APP_URL.'
    );
  }

  if (partyHost && isLocalHostname(partyHostname)) {
    issues.push(
      explicitPartyKitHost
        ? 'NEXT_PUBLIC_PARTYKIT_HOST points to localhost, so phones will try to connect to themselves.'
        : 'Realtime is targeting localhost. Phones on Wi‑Fi need your laptop IP or a configured NEXT_PUBLIC_PARTYKIT_HOST.'
    );
  }

  return {
    appOrigin,
    appHost: getHostFromUrl(appOrigin) || browserLocation?.host || '',
    partyHost,
    hasExplicitAppUrl: Boolean(explicitAppUrl),
    hasExplicitPartyKitHost: Boolean(explicitPartyKitHost),
    issues,
    hasLanWarning: issues.length > 0,
  };
}
