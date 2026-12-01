/**
 * TinyDB parity implementation for MIT App Inventor's `TinyDB` (`Namespace = "NutriCheckDB"`).
 * Persists tag-value pairs in localStorage under `"NutriCheckDB:"` and mirrors reads in an
 * in-memory Map for instant (< 0.1ms) lookups and safe fallback when storage is unavailable.
 */

const DEFAULT_NAMESPACE = 'NutriCheckDB';

function getDefaultStorage() {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    // Restricted storage context (e.g., private browsing or sandboxed iframe)
  }
  return null;
}

export class TinyDB {
  /**
   * @param {string} [namespace='NutriCheckDB']
   * @param {Storage | null} [storage]
   */
  constructor(namespace = DEFAULT_NAMESPACE, storage = getDefaultStorage()) {
    this.namespace = namespace;
    this.prefix = `${namespace}:`;
    this.storage = storage;
    /** @type {Map<string, unknown>} */
    this.cache = new Map();
    this.#hydrateFromStorage();
  }

  #hydrateFromStorage() {
    if (!this.storage) return;
    try {
      for (let i = 0; i < this.storage.length; i += 1) {
        const fullKey = this.storage.key(i);
        if (!fullKey || !fullKey.startsWith(this.prefix)) continue;
        const tag = fullKey.slice(this.prefix.length);
        const raw = this.storage.getItem(fullKey);
        if (raw === null) continue;
        try {
          this.cache.set(tag, JSON.parse(raw));
        } catch {
          this.cache.set(tag, raw);
        }
      }
    } catch {
      // Ignore storage read errors and rely on in-memory cache
    }
  }

  /**
   * Mirrors MIT App Inventor `TinyDB.StoreValue(tag, valueToStore)`.
   * @param {string} tag
   * @param {unknown} valueToStore
   */
  storeValue(tag, valueToStore) {
    const key = String(tag);
    // Deep-clone structured objects/arrays so callers cannot accidentally mutate cached state
    const normalized =
      valueToStore !== null && typeof valueToStore === 'object'
        ? JSON.parse(JSON.stringify(valueToStore))
        : valueToStore;

    this.cache.set(key, normalized);
    if (this.storage) {
      try {
        this.storage.setItem(this.prefix + key, JSON.stringify(normalized));
      } catch {
        // Keep in-memory cache consistent even if quota/storage fails
      }
    }
  }

  /**
   * Mirrors MIT App Inventor `TinyDB.GetValue(tag, valueIfTagNotThere)`.
   * @template T
   * @param {string} tag
   * @param {T} [valueIfTagNotThere='']
   * @returns {T | unknown}
   */
  getValue(tag, valueIfTagNotThere = '') {
    const key = String(tag);
    if (this.cache.has(key)) {
      const val = this.cache.get(key);
      if (val !== null && typeof val === 'object') {
        return JSON.parse(JSON.stringify(val));
      }
      return val;
    }
    if (this.storage) {
      try {
        const raw = this.storage.getItem(this.prefix + key);
        if (raw !== null) {
          const parsed = JSON.parse(raw);
          this.cache.set(key, parsed);
          return parsed !== null && typeof parsed === 'object'
            ? JSON.parse(JSON.stringify(parsed))
            : parsed;
        }
      } catch {
        // Fallback below
      }
    }
    return valueIfTagNotThere;
  }

  /**
   * Mirrors MIT App Inventor `TinyDB.GetTags()`.
   * @returns {string[]}
   */
  getTags() {
    return Array.from(this.cache.keys()).sort((a, b) => a.localeCompare(b));
  }

  /**
   * Mirrors MIT App Inventor `TinyDB.ClearTag(tag)`.
   * @param {string} tag
   */
  clearTag(tag) {
    const key = String(tag);
    this.cache.delete(key);
    if (this.storage) {
      try {
        this.storage.removeItem(this.prefix + key);
      } catch {
        // Ignore
      }
    }
  }

  /**
   * Mirrors MIT App Inventor `TinyDB.ClearAll()` scoped to this namespace.
   */
  clearAll() {
    const tags = Array.from(this.cache.keys());
    this.cache.clear();
    if (this.storage) {
      try {
        for (const tag of tags) {
          this.storage.removeItem(this.prefix + tag);
        }
        // Sweep any keys in storage matching prefix even if not in cache
        const toRemove = [];
        for (let i = 0; i < this.storage.length; i += 1) {
          const k = this.storage.key(i);
          if (k && k.startsWith(this.prefix)) toRemove.push(k);
        }
        for (const k of toRemove) {
          this.storage.removeItem(k);
        }
      } catch {
        // Ignore
      }
    }
  }

  /**
   * Returns sorted `{ tag, value }` entries for the TinyDB Inspector dialog.
   * @returns {Array<{ tag: string, value: unknown }>}
   */
  getSnapshot() {
    return this.getTags().map((tag) => ({
      tag,
      value: this.getValue(tag),
    }));
  }
}

export const dbNutri = new TinyDB(DEFAULT_NAMESPACE);
