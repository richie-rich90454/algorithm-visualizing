/**
 * page-cache-readahead.ts - Adaptive Page Cache Readahead
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * When an application reads pages in sequence, the operating system can fetch
 * the next pages before they are asked for. This module models the adaptive
 * policy used by Linux-style page caches: a readahead window starts small,
 * doubles while accesses stay sequential, and shrinks back when an access
 * jumps to a new region. Every miss reads the requested page and prefetches
 * the next window, so later sequential reads become cache hits.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * window) for n accesses, bounded by the maximum window
 *   Space: O(cache size) for the resident pages
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per access shows the requested page number.
 *   - A hit is green, a miss is red, and the current access is highlighted.
 *   - Metadata carries the cache contents, the window, and the hit counts.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface AccessInput {
    accesses?: number[];
    cacheSize?: number;
    maxWindow?: number;
}

/** LRU page cache with a fixed capacity. */
class PageCache {
    private order: number[] = [];

    constructor(private readonly capacity: number) {}

    has(page: number): boolean {
        return this.order.includes(page);
    }

    touch(page: number): void {
        this.order = this.order.filter((entry) => entry !== page);
        this.order.push(page);
    }

    insert(page: number): boolean {
        if (this.has(page)) {
            this.touch(page);
            return false;
        }
        this.order.push(page);
        while (this.order.length > this.capacity) {
            this.order.shift();
        }
        return true;
    }

    contents(): number[] {
        return [...this.order];
    }
}

/** One reference simulation of the documented policy, used by the generator. */
export function simulate(
    accesses: number[],
    cacheSize: number,
    maxWindow: number,
): {
    records: Array<{ page: number; hit: boolean; window: number; prefetched: number[] }>;
    hits: number;
    misses: number;
} {
    const cache = new PageCache(Math.max(1, cacheSize));
    const minWindow = 2;
    const ceiling = Math.max(minWindow, maxWindow);
    let window = minWindow;
    let last = -1;
    let hits = 0;
    let misses = 0;
    const records: Array<{ page: number; hit: boolean; window: number; prefetched: number[] }> = [];

    for (const page of accesses) {
        const hit = cache.has(page);
        const prefetched: number[] = [];
        if (hit) {
            hits += 1;
            cache.touch(page);
        } else {
            misses += 1;
            cache.insert(page);
        }
        if (page === last + 1) {
            window = Math.min(ceiling, window * 2);
        } else {
            window = Math.max(minWindow, Math.floor(window / 2));
        }
        last = page;
        if (!hit) {
            for (let offset = 1; offset <= window; offset += 1) {
                if (cache.insert(page + offset)) {
                    prefetched.push(page + offset);
                }
            }
        }
        records.push({ page, hit, window, prefetched });
    }
    return { records, hits, misses };
}

/** One cell per access, colored by its outcome. */
function makeCells(
    accesses: number[],
    records: Array<{ hit: boolean }>,
    current: number,
): VisualEntity[] {
    return accesses.map((page, index) => {
        let state: EntityState = "idle";
        if (index < records.length) {
            state = records[index]?.hit ? "sorted" : "error";
        }
        if (index === current) {
            state = "comparing";
        }
        return {
            id: `cell-${index}`,
            type: "cell" as const,
            label: `p${page}`,
            value: page,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: index, page },
        };
    });
}

/** The adaptive readahead generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as AccessInput | null) ?? {};
    const accesses =
        Array.isArray(task.accesses) && task.accesses.length > 0
            ? task.accesses.map((page) => Math.max(0, Math.floor(Number(page)) || 0))
            : [1, 2, 3, 4, 5, 6, 30, 31, 32, 33, 34, 50, 51];
    const cacheSize =
        typeof task.cacheSize === "number" ? Math.max(1, Math.floor(task.cacheSize)) : 8;
    const maxWindow =
        typeof task.maxWindow === "number" ? Math.max(2, Math.floor(task.maxWindow)) : 8;
    const { records } = simulate(accesses, cacheSize, maxWindow);
    const seen: Array<{ hit: boolean }> = [];
    const cache = new PageCache(cacheSize);
    let window = 2;
    let last = -1;
    let hits = 0;
    let misses = 0;
    let prefetchedTotal = 0;
    let useful = 0;
    const prefetchedSet = new Set<number>();
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(accesses, seen, -1),
        edges: [],
        description: `Page cache with ${cacheSize} slots starts empty; the readahead window starts at 2 pages.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: {
            rows: 1,
            cols: accesses.length,
            window,
            cache: [] as number[],
            hits,
            misses,
            prefetched: 0,
            useful: 0,
        },
    };
    step += 1;

    for (let i = 0; i < accesses.length; i += 1) {
        const page = accesses[i] ?? 0;
        const hit = cache.has(page);
        yield {
            stepNumber: step,
            entities: makeCells(accesses, seen, i),
            edges: [],
            description: `Request ${i}: page ${page} from the application.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: {
                rows: 1,
                cols: accesses.length,
                window,
                cache: cache.contents(),
                hits,
                misses,
                prefetched: prefetchedTotal,
                useful,
            },
        };
        step += 1;

        if (hit) {
            hits += 1;
            if (prefetchedSet.has(page)) {
                useful += 1;
                prefetchedSet.delete(page);
            }
            cache.touch(page);
            seen.push({ hit: true });
            yield {
                stepNumber: step,
                entities: makeCells(accesses, seen, i),
                edges: [],
                description: `Page ${page} is already resident: cache hit.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: {
                    rows: 1,
                    cols: accesses.length,
                    window,
                    cache: cache.contents(),
                    hits,
                    misses,
                    prefetched: prefetchedTotal,
                    useful,
                },
            };
            step += 1;
        } else {
            misses += 1;
            cache.insert(page);
            seen.push({ hit: false });
            yield {
                stepNumber: step,
                entities: makeCells(accesses, seen, i),
                edges: [],
                description: `Page ${page} is absent: cache miss, read it from disk.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: {
                    rows: 1,
                    cols: accesses.length,
                    window,
                    cache: cache.contents(),
                    hits,
                    misses,
                    prefetched: prefetchedTotal,
                    useful,
                },
            };
            step += 1;
        }

        const sequential = page === last + 1;
        const nextWindow = sequential
            ? Math.min(maxWindow, window * 2)
            : Math.max(2, Math.floor(window / 2));
        if (nextWindow !== window) {
            window = nextWindow;
            yield {
                stepNumber: step,
                entities: makeCells(accesses, seen, i),
                edges: [],
                description: sequential
                    ? `Sequential access detected: double the window to ${window} pages.`
                    : `Random jump detected: shrink the window to ${window} pages.`,
                codeLineNumber: sequential ? 4 : 5,
                layout: "grid",
                meta: {
                    rows: 1,
                    cols: accesses.length,
                    window,
                    cache: cache.contents(),
                    hits,
                    misses,
                    prefetched: prefetchedTotal,
                    useful,
                },
            };
            step += 1;
        }
        last = page;

        if (!hit) {
            const prefetched: number[] = [];
            for (let offset = 1; offset <= window; offset += 1) {
                if (cache.insert(page + offset)) {
                    prefetched.push(page + offset);
                }
            }
            prefetched.forEach((entry) => prefetchedSet.add(entry));
            prefetchedTotal += prefetched.length;
            yield {
                stepNumber: step,
                entities: makeCells(accesses, seen, i),
                edges: [],
                description: `Prefetch pages ${prefetched.join(", ") || "(none new)"} into the cache for the next window.`,
                codeLineNumber: 6,
                layout: "grid",
                meta: {
                    rows: 1,
                    cols: accesses.length,
                    window,
                    cache: cache.contents(),
                    hits,
                    misses,
                    prefetched: prefetchedTotal,
                    useful,
                },
            };
            step += 1;
        }
    }

    yield {
        stepNumber: step,
        entities: makeCells(accesses, seen, -1),
        edges: [],
        description: `Done: ${hits} hit(s), ${misses} miss(es), ${prefetchedTotal} prefetched page(s), ${useful} useful prefetch(es).`,
        codeLineNumber: 7,
        layout: "grid",
        meta: {
            rows: 1,
            cols: accesses.length,
            window,
            cache: cache.contents(),
            hits,
            misses,
            prefetched: prefetchedTotal,
            useful,
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Sequential file reads are predictable, so the page cache can fetch ahead and hide disk latency. The trick is choosing how far ahead: too little wastes the opportunity, too much pollutes the cache with pages that may never be used. An adaptive window doubles while accesses march forward and shrinks on a jump, tracking the workload without any configuration.",
        invariants: [
            "The cache never holds more pages than its capacity.",
            "The readahead window stays between two and the configured maximum.",
            "A page is only prefetched after a miss on an earlier page.",
            "Every access is either one hit or one miss.",
        ],
        correctness:
            "The policy only prefetches pages immediately after a page that was actually requested, so it never invents accesses. Prefetched pages enter the same LRU cache as demanded pages, so a later request for one is served as a hit and the hit counter credits it as useful. The window update depends only on whether the new page continues the previous one, which is exactly the sequential-versus-random signal. The companion test compares the frame stream with an independent simulation and checks the counters add up.",
        complexityRationale:
            "Each access performs one cache lookup and at most one window of insertions, so the work is bounded by n times the maximum window. The cache holds at most the configured capacity, giving constant space relative to the input length.",
        uses: [
            "File system and block device readahead",
            "Streaming and log-processing workloads",
            "Database sequential scans and index leaf reads",
        ],
        references: [
            "Bach, The Design of the UNIX Operating System, 1986",
            "Wu, Hyun, and Yoo, Linux kernel readahead source, mm/readahead.c",
        ],
        workedExample:
            "With a window of two, requesting page 10 prefetches 11 and 12. Requests for 11 and 12 then hit, and each sequential access doubles the window to 4 and then 8. A jump to page 50 halves it back to 4, so a random workload stops polluting the cache with long prefetches.",
    },
    id: "page-cache-readahead",
    name: "Adaptive Page Cache Readahead",
    category: "production-systems",
    complexity: { time: "O(n * window)", space: "O(cache size)" },
    defaultInput: {
        accesses: [1, 2, 3, 4, 5, 6, 30, 31, 32, 33, 34, 50, 51],
        cacheSize: 8,
        maxWindow: 8,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "start with an empty page cache and a readahead window of two pages",
        "for each page requested by the application",
        "if the page is cached, serve it as a hit",
        "otherwise read it from disk and count a miss",
        "if the access continues the previous sequence, double the window up to the maximum",
        "otherwise shrink the window back toward the minimum",
        "prefetch the next window of pages into the cache",
        "done: report hits, misses, and the final window size",
    ],
};

export default module;
