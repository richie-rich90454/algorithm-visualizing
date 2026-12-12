/**
 * belady-optimal-cache.ts – Belady's Optimal Cache Replacement
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Belady's algorithm is the optimal offline page-replacement policy: when the
 * cache is full and a miss occurs, evict the page whose next request is
 * farthest in the future (never evicting a page that is never used again, if a
 * better victim exists). Because it knows the whole reference string in
 * advance, it achieves the minimum possible number of misses, which makes it
 * the gold standard for judging online policies such as LRU and FIFO.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n·k) for n requests and cache size k
 *   Space: O(k)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 holds the cache slots.
 *   - Row 1 shows the reference string with the current request highlighted.
 *   - A hit turns the slot GREEN (sorted); an evicted slot flashes RED
 *     (swapped); a freshly loaded page is BLUE (active).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Optimal only because the future is known; it is not implementable online.
 *   - Useful as a benchmark and as a teaching contrast to LRU.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * The cache slots and the reference tape, drawn as two grid rows.
 *
 * @param cache The pages currently cached.
 * @param capacity The number of slots.
 * @param references The full reference string.
 * @param cursor The index of the current request.
 * @param slotStates Per-slot state overrides.
 * @returns Cell entities for both rows.
 */
function makeCells(
    cache: number[],
    capacity: number,
    references: number[],
    cursor: number,
    slotStates: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let slot = 0; slot < capacity; slot += 1) {
        const page = cache[slot];
        cells.push({
            id: `slot-${slot}`,
            type: "cell",
            label: page === undefined ? "–" : String(page),
            value: page ?? "",
            state: slotStates.get(slot) ?? (page === undefined ? "unvisited" : "idle"),
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: slot, slot },
        });
    }
    references.forEach((page, index) => {
        cells.push({
            id: `ref-${index}`,
            type: "cell",
            label: String(page),
            value: page,
            state: index === cursor ? "active" : index < cursor ? "visited" : "unvisited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 1, col: index, index },
        });
    });
    return cells;
}

/**
 * The Belady cache generator.
 *
 * @param input `{ references, capacity }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { references?: number[]; capacity?: number } | null) ?? {};
    const references = task.references ?? [1, 2, 3, 4, 1, 2, 5, 1, 2, 3, 4, 5];
    const capacity = Math.max(1, task.capacity ?? 3);

    const cache: number[] = [];
    let hits = 0;
    let misses = 0;
    let step = 0;

    // Frame 0: empty cache, full tape.
    yield {
        stepNumber: step,
        entities: makeCells(cache, capacity, references, -1),
        edges: [],
        description: `Belady's optimal cache with ${capacity} slots – the whole reference string is known in advance.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { hits, misses, capacity },
    };
    step += 1;

    for (let index = 0; index < references.length; index += 1) {
        const page = references[index] ?? 0;
        const slot = cache.indexOf(page);

        yield {
            stepNumber: step,
            entities: makeCells(cache, capacity, references, index),
            edges: [],
            description: `Request ${index + 1}: page ${page}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { hits, misses, capacity },
        };
        step += 1;

        if (slot !== -1) {
            hits += 1;
            yield {
                stepNumber: step,
                entities: makeCells(cache, capacity, references, index, new Map([[slot, "sorted"]])),
                edges: [],
                description: `Request ${page} hit in slot ${slot} (hits ${hits}, misses ${misses}).`,
                codeLineNumber: 2,
                layout: "grid",
                meta: { hits, misses, capacity },
            };
            step += 1;
            continue;
        }

        misses += 1;

        // Find the victim whose next use is farthest away.
        let victim = -1;
        let victimNext = -1;
        if (cache.length >= capacity) {
            for (let s = 0; s < cache.length; s += 1) {
                const cached = cache[s] ?? 0;
                let next = references.length;
                for (let j = index + 1; j < references.length; j += 1) {
                    if (references[j] === cached) {
                        next = j;
                        break;
                    }
                }
                if (next > victimNext) {
                    victimNext = next;
                    victim = s;
                }
            }
        }

        const evicted = victim === -1 ? undefined : cache[victim];
        if (victim !== -1) {
            cache.splice(victim, 1);
            yield {
                stepNumber: step,
                entities: makeCells(cache, capacity, references, index, new Map([[victim, "swapped"]])),
                edges: [],
                description: `Request ${page} missed – evicting ${evicted}, whose next use is farthest away.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { hits, misses, capacity },
            };
            step += 1;
        }

        cache.push(page);
        yield {
            stepNumber: step,
            entities: makeCells(
                cache,
                capacity,
                references,
                index,
                new Map([[cache.length - 1, "active"]]),
            ),
            edges: [],
            description: `Loaded ${page} into the cache (hits ${hits}, misses ${misses}).`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { hits, misses, capacity },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(cache, capacity, references, references.length - 1),
        edges: [],
        description: `Done: ${hits} hits and ${misses} misses – the minimum possible for this reference string.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { hits, misses, capacity },
    };
}

/** The Belady cache module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "If you knew the future, the best time to evict a page is when it will not be needed for the longest time. Belady's algorithm does exactly that: on a miss it discards the cached page whose next request is farthest away, freeing a slot for the page that is needed now.",
        invariants: [
            "The cache holds at most k distinct pages.",
            "Every eviction decision uses only requests after the current position.",
            "After each request the requested page is in the cache.",
        ],
        correctness:
            "Exchange argument: consider an optimal policy that evicts q while Belady evicts p, where p's next use is later than q's. Swap the roles of p and q in the optimal schedule up to the next use of q. The swapped schedule has no more misses, because p is not needed before q would have been. Repeating the exchange turns an optimal policy into Belady's decisions without increasing misses.",
        complexityRationale:
            "Each of the n requests scans the k cached pages for the hit test and, on a miss, scans up to k pages times the remaining string to find next uses, giving O(n·k) with a precomputed next-use table (and O(n·k) even without one here). Only k pages are stored.",
        uses: [
            "Benchmarking online cache policies such as LRU, FIFO, and LFU",
            "Teaching the gap between offline optimality and practical policies",
            "Evaluating buffer-pool sizing in database systems",
        ],
        references: [
            "Belady, A Study of Replacement Algorithms for a Virtual-Storage Computer (1966)",
            "Mattson, Gecsei, Slutz, and Traiger, Evaluation Techniques for Storage Hierarchies (1970)",
        ],
        workedExample:
            "With 3 slots and references 1,2,3,4,1,2,5: after 1,2,3 the cache is full. Request 4 misses; the next uses of 1 and 2 are soon while 3 is not needed again, so 3 is evicted. Request 5 later evicts 4, since 1 and 2 are requested before 4 is. Belady ends with 5 misses, the minimum.",
    },
    id: "belady-optimal-cache",
    name: "Belady's Optimal Cache",
    category: "data-structures",
    complexity: { time: "O(n·k)", space: "O(k)" },
    defaultInput: { references: [1, 2, 3, 4, 1, 2, 5, 1, 2, 3, 4, 5], capacity: 3 },
    visualType: "grid",
    run,
    pseudocode: [
        "start with an empty cache of k slots and a hit/miss tally",
        "for each requested page p in the reference string:",
        "if p is cached: record a hit and continue",
        "otherwise record a miss; if the cache is full, evict the page used farthest in the future",
        "load p into the freed slot",
        "done: report hits and misses, the minimum for this reference string",
    ],
};

export default module;
