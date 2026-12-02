/**
 * localStorage that never throws: it can be unavailable (private mode,
 * blocked site data), and these values are only conveniences.
 */
export function loadSetting<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

export function saveSetting(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore: the setting just won't be remembered.
  }
}
