/**
 * Device and browser detection utility.
 *
 * Parses navigator.userAgent to determine:
 * - isMobile / isTablet / isDesktop
 * - browser name and version
 * - OS (iOS, Android, Linux, Windows, macOS)
 * - whether Web Bluetooth is realistically usable
 *
 * Used to adapt the UI for small screens and to surface accurate
 * browser-specific hints (e.g. Chrome on Linux needs BlueZ + flags).
 */

export interface DeviceInfo {
  isMobile: boolean;
  isTablet: boolean;
  isDesktop: boolean;
  isTouch: boolean;
  browser: 'chrome' | 'safari' | 'firefox' | 'edge' | 'opera' | 'unknown';
  browserVersion: string;
  os: 'ios' | 'android' | 'linux' | 'windows' | 'macos' | 'unknown';
  osVersion: string;
  userAgent: string;
}

function parseUserAgent(ua: string): DeviceInfo {
  const lower = ua.toLowerCase();

  // --- OS detection ---
  let os: DeviceInfo['os'] = 'unknown';
  let osVersion = '';

  if (/iphone|ipad|ipod/.test(lower)) {
    os = 'ios';
    const m = ua.match(/OS (\d+)_(\d+)_?(\d+)? like Mac OS X/);
    osVersion = m ? `${m[1]}.${m[2]}${m[3] ? '.' + m[3] : ''}` : '';
  } else if (/android/.test(lower)) {
    os = 'android';
    const m = ua.match(/Android (\d+)(?:\.(\d+))?(?:\.(\d+))?/);
    osVersion = m ? `${m[1]}${m[2] ? '.' + m[2] : ''}${m[3] ? '.' + m[3] : ''}` : '';
  } else if (/windows nt (\d+)\.(\d+)/.test(lower)) {
    os = 'windows';
    const m = ua.match(/Windows NT (\d+)\.(\d+)/);
    osVersion = m ? `${m[1]}.${m[2]}` : '';
  } else if (/macintosh|mac os x/.test(lower)) {
    os = 'macos';
    const m = ua.match(/Mac OS X (\d+)_(\d+)(?:_(\d+))?/);
    osVersion = m ? `${m[1]}.${m[2]}${m[3] ? '.' + m[3] : ''}` : '';
  } else if (/linux/.test(lower)) {
    os = 'linux';
    osVersion = '';
  }

  // --- Browser detection ---
  let browser: DeviceInfo['browser'] = 'unknown';
  let browserVersion = '';

  if (/edg\//.test(lower)) {
    browser = 'edge';
    const m = ua.match(/Edg\/(\d+(?:\.\d+)*)/);
    browserVersion = m ? m[1] : '';
  } else if (/chrome\/|chromium\//.test(lower) && !/edg\//.test(lower)) {
    browser = 'chrome';
    const m = ua.match(/(?:Chrome|Chromium)\/(\d+(?:\.\d+)*)/);
    browserVersion = m ? m[1] : '';
  } else if (/safari\//.test(lower) && !/chrome\/|chromium\/|edg\//.test(lower)) {
    browser = 'safari';
    const m = ua.match(/Version\/(\d+(?:\.\d+)*)/);
    browserVersion = m ? m[1] : '';
  } else if (/firefox\//.test(lower)) {
    browser = 'firefox';
    const m = ua.match(/Firefox\/(\d+(?:\.\d+)*)/);
    browserVersion = m ? m[1] : '';
  } else if (/opr\//.test(lower) || /opera/.test(lower)) {
    browser = 'opera';
    const m = ua.match(/(?:OPR|Opera)\/(\d+(?:\.\d+)*)/);
    browserVersion = m ? m[1] : '';
  }

  // --- Device class ---
  const isMobile =
    /iphone|ipod|android.*mobile|windows phone|iemobile|blackberry/.test(lower) ||
    (os === 'ios' && /mobile/.test(lower));

  const isTablet =
    /ipad/.test(lower) ||
    (os === 'android' && !/mobile/.test(lower)) ||
    (os === 'ios' && !/mobile/.test(lower));

  const isDesktop = !isMobile && !isTablet;

  const isTouch =
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0 ||
    /touch/.test(lower);

  return {
    isMobile,
    isTablet,
    isDesktop,
    isTouch,
    browser,
    browserVersion,
    os,
    osVersion,
    userAgent: ua,
  };
}

let cached: DeviceInfo | null = null;

export function getDeviceInfo(): DeviceInfo {
  if (cached) return cached;
  if (typeof navigator === 'undefined') {
    cached = {
      isMobile: false,
      isTablet: false,
      isDesktop: true,
      isTouch: false,
      browser: 'unknown',
      browserVersion: '',
      os: 'unknown',
      osVersion: '',
      userAgent: '',
    };
    return cached;
  }
  cached = parseUserAgent(navigator.userAgent);
  return cached;
}

export function isMobileDevice(): boolean {
  return getDeviceInfo().isMobile;
}

export function getBluetoothHint(device: DeviceInfo): string | null {
  // Safari and Firefox do not support Web Bluetooth at all.
  if (device.browser === 'safari' || device.browser === 'firefox') {
    return `${device.browser} does not support Web Bluetooth. Use Chrome or Edge.`;
  }

  // Chrome on Linux needs BlueZ + experimental flag.
  if (device.browser === 'chrome' && device.os === 'linux') {
    return 'Chrome on Linux: enable Web Bluetooth at chrome://flags/#enable-experimental-web-platform-features and ensure BlueZ is running.';
  }

  return null;
}
