/**
 * index.ts – The algorithm registry.
 *
 * The registry maps kebab-case algorithm ids (e.g. `"bubble-sort"`) to their
 * metadata and a lazy code loader. It is fed by the generated, category-sharded
 * catalog in `./catalog`: the app entry imports only the 20-entry category
 * index, and a category's metadata arrives when that category is opened or
 * search needs it. The sidebar, store, and quiz code all read through the
 * synchronous accessors here once the relevant shard has loaded.
 *
 * This keeps the initial download flat as the catalog grows: adding algorithm
 * number 6,000 does not add a byte to the entry chunk.
 */

import type { AlgorithmModule } from "@/types";
import { CATEGORY_INDEX, type CatalogEntry } from "./catalog";
import type { AlgorithmMeta } from "./manifest";

/** Entries loaded so far, by id. */
const registry = new Map<string, CatalogEntry>();

/** Entries loaded so far, bucketed by category. */
const byCategory = new Map<string, CatalogEntry[]>();

/** Entries in manifest order (sorted by id), rebuilt when a shard lands. */
let sortedEntries: CatalogEntry[] = [];

/** Full module objects already fetched, so reopening is instant. */
const moduleCache = new Map<string, AlgorithmModule>();

/** In-flight or finished shard loads, keyed by category id. */
const shardLoads = new Map<string, Promise<void>>();

/** Categories whose shard has finished loading. */
const loadedShards = new Set<string>();

/** One shared promise for a full-catalog load. */
let catalogPromise: Promise<void> | null = null;

/** Components subscribe to re-render when a shard lands. */
const listeners = new Set<() => void>();

/**
 * Subscribe to catalog changes.
 *
 * @returns An unsubscribe function.
 */
export function onCatalogChange(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

/** Merge a shard's entries into the registry and notify subscribers. */
function register(entries: CatalogEntry[]): void {
    for (const entry of entries) {
        registry.set(entry.id, entry);
        const bucket = byCategory.get(entry.category) ?? [];
        bucket.push(entry);
        byCategory.set(entry.category, bucket);
    }
    // Code-unit order keeps the registry deterministic across locales.
    sortedEntries = [...registry.values()].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    for (const listener of listeners) {
        listener();
    }
}

/**
 * Load one category's metadata and code loaders.
 *
 * Concurrent calls share the same request, and a failed load is retried on
 * the next call instead of being cached forever.
 *
 * @param id The category slug, e.g. `"sorting"`.
 */
export function loadCategory(id: string): Promise<void> {
    const existing = shardLoads.get(id);
    if (existing) {
        return existing;
    }
    const shard = CATEGORY_INDEX.find((category) => category.id === id);
    if (!shard) {
        return Promise.resolve();
    }
    const promise = shard
        .load()
        .then((module) => {
            register(module.ENTRIES);
            loadedShards.add(id);
        })
        .catch((error: unknown) => {
            shardLoads.delete(id);
            throw error;
        });
    shardLoads.set(id, promise);
    return promise;
}

/**
 * Load every category. Used by search, bookmarks, and deep links, which need
 * to resolve an id without knowing its category.
 */
export function ensureCatalog(): Promise<void> {
    catalogPromise ??= Promise.all(CATEGORY_INDEX.map((category) => loadCategory(category.id)))
        .then(() => undefined)
        .catch((error: unknown) => {
            // Do not cache a rejection: the next call retries the failed shards.
            catalogPromise = null;
            throw error;
        });
    return catalogPromise;
}

/** @returns Whether a category's shard has finished loading. */
export function isCategoryLoaded(id: string): boolean {
    return loadedShards.has(id);
}

/** @returns Whether every category shard has finished loading. */
export function isCatalogLoaded(): boolean {
    return loadedShards.size === CATEGORY_INDEX.length;
}

/**
 * Look up an algorithm's metadata by its kebab-case id.
 *
 * @param id The algorithm identifier, e.g. `"bubble-sort"`.
 * @returns The matching metadata, or `null` when unknown or not loaded yet.
 */
export function getAlgorithm(id: string): AlgorithmMeta | null {
    return registry.get(id) ?? null;
}

/**
 * @param category A category slug such as `"sorting"`.
 * @returns The metadata for every loaded algorithm in that category.
 */
export function getCategoryAlgorithms(category: string): AlgorithmMeta[] {
    return byCategory.get(category) ?? [];
}

/**
 * @returns Metadata for every loaded algorithm, in alphabetical id order.
 */
export function getAllAlgorithms(): AlgorithmMeta[] {
    // A copy: callers sort and filter this list, and must not mutate the registry.
    return [...sortedEntries];
}

/**
 * Fetch an algorithm's executable module, caching it for reopen visits.
 *
 * If the algorithm's category has not loaded yet, the catalog is loaded first
 * so a deep link works without the sidebar being touched.
 *
 * @param id The algorithm identifier, e.g. `"bubble-sort"`.
 * @returns The full module (including `run`), or `null` when unknown.
 */
export async function loadAlgorithmModule(id: string): Promise<AlgorithmModule | null> {
    const cached = moduleCache.get(id);
    if (cached) {
        return cached;
    }
    if (!registry.has(id)) {
        await ensureCatalog();
    }
    const entry = registry.get(id);
    if (!entry) {
        return null;
    }
    const module = (await entry.load()).default;
    moduleCache.set(id, module);
    return module;
}

/**
 * Warm the code chunk for an algorithm without running it.
 *
 * Called on hover or focus in the sidebar so the click that follows feels
 * instant. Failures are ignored: a prefetch must never surface an error.
 *
 * @param id The algorithm identifier.
 */
export function prefetchAlgorithm(id: string): void {
    if (moduleCache.has(id) || !registry.has(id)) {
        return;
    }
    void loadAlgorithmModule(id).catch(() => {
        // Prefetch is best-effort; the real load reports its own failure.
    });
}
