/**
 * s3-fifo-cache.ts - S3-FIFO Cache Replacement
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * S3-FIFO splits a cache into a small FIFO queue and a main FIFO queue and
 * keeps a ghost queue of recently evicted keys. New keys enter the small
 * queue. A key that is requested again gains a frequency count. When space is
 * needed, the tail of the small queue is either demoted to main (if it was
 * used) or evicted into the ghost queue. The main queue applies the same rule.
 * A request for a key still in the ghost queue is promoted straight to main,
 * which lets a one-time scan of cold keys pass through without displacing the
 * working set.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * capacity) for n requests
 *   Space: O(capacity) for the three queues and the frequency map
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per request: green for a hit, red for a miss.
 *   - The current request is yellow while it is processed.
 *   - Queue contents and frequencies are reported in the frame metadata.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Build one bar per request, colored by its decision so far. */
function makeBars(requests: number[], decisions: boolean[], current: number): VisualEntity[] {
    return requests.map((key, index) => {
        let state: EntityState = "idle";
        if (index < decisions.length) state = decisions[index] ? "sorted" : "error";
        if (index === current) state = "comparing";
        return {
            id: `request-${index}`,
            type: "bar" as const,
            label: `${key}`,
            value: key,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, key },
        };
    });
}

/** The S3-FIFO cache generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { capacity?: number; requests?: number[] } | null) ?? {};
    const capacity = Math.max(1, Math.min(12, Math.floor(task.capacity ?? 3)));
    const requests =
        Array.isArray(task.requests) && task.requests.length > 0
            ? task.requests.map((r) => Math.floor(r))
            : [1, 2, 3, 1, 1, 1, 1, 4, 2, 1, 5, 2, 6, 1, 2];
    const smallLimit = Math.max(1, Math.floor(capacity * 0.2));
    const ghostLimit = capacity;

    const small: number[] = [];
    const main: number[] = [];
    const ghost: number[] = [];
    const frequency = new Map<number, number>();
    const decisions: boolean[] = [];
    let hits = 0;
    let misses = 0;
    let step = 0;

    const meta = (extra: Record<string, number | string | boolean | number[]> = {}) => ({
        capacity,
        smallLimit,
        small: [...small],
        main: [...main],
        ghost: [...ghost],
        frequency: Object.fromEntries(frequency),
        hits,
        misses,
        ...extra,
    });

    yield {
        stepNumber: step,
        entities: makeBars(requests, decisions, -1),
        edges: [],
        description: `S3-FIFO cache with capacity ${capacity}: small holds ${smallLimit} slot(s), the rest goes to main.`,
        codeLineNumber: 0,
        layout: "array",
        meta: meta(),
    };
    step += 1;

    for (let i = 0; i < requests.length; i += 1) {
        const key = requests[i] ?? 0;
        yield {
            stepNumber: step,
            entities: makeBars(requests, decisions, i),
            edges: [],
            description: `Request ${i}: key ${key} arrives; small [${small.join(", ")}], main [${main.join(", ")}].`,
            codeLineNumber: 1,
            layout: "array",
            meta: meta({ requestIndex: i, key }),
        };
        step += 1;

        const inSmall = small.includes(key);
        const inMain = main.includes(key);
        if (inSmall || inMain) {
            hits += 1;
            decisions.push(true);
            frequency.set(key, Math.min(3, (frequency.get(key) ?? 0) + 1));
            yield {
                stepNumber: step,
                entities: makeBars(requests, decisions, i),
                edges: [],
                description: `Key ${key} is cached in ${inSmall ? "small" : "main"}: hit, frequency now ${frequency.get(key)}.`,
                codeLineNumber: 1,
                layout: "array",
                meta: meta({ requestIndex: i, key, result: "hit" }),
            };
            step += 1;
        } else {
            misses += 1;
            decisions.push(false);
            yield {
                stepNumber: step,
                entities: makeBars(requests, decisions, i),
                edges: [],
                description: `Key ${key} is not cached: miss.`,
                codeLineNumber: 1,
                layout: "array",
                meta: meta({ requestIndex: i, key, result: "miss" }),
            };
            step += 1;

            if (ghost.includes(key)) {
                ghost.splice(ghost.indexOf(key), 1);
                main.unshift(key);
                frequency.set(key, 0);
                yield {
                    stepNumber: step,
                    entities: makeBars(requests, decisions, i),
                    edges: [],
                    description: `Key ${key} was in the ghost queue, so it re-enters at the head of main.`,
                    codeLineNumber: 1,
                    layout: "array",
                    meta: meta({ requestIndex: i, key, inserted: "main" }),
                };
            } else {
                small.unshift(key);
                frequency.set(key, 0);
                yield {
                    stepNumber: step,
                    entities: makeBars(requests, decisions, i),
                    edges: [],
                    description: `Key ${key} enters the head of small with frequency zero.`,
                    codeLineNumber: 1,
                    layout: "array",
                    meta: meta({ requestIndex: i, key, inserted: "small" }),
                };
            }
            step += 1;
        }

        while (small.length + main.length > capacity) {
            yield {
                stepNumber: step,
                entities: makeBars(requests, decisions, i),
                edges: [],
                description: `Cache holds ${small.length + main.length} keys over capacity ${capacity}; eviction starts.`,
                codeLineNumber: 2,
                layout: "array",
                meta: meta({ requestIndex: i, key }),
            };
            step += 1;

            if (small.length > smallLimit || main.length === 0) {
                const victim = small.pop() ?? 0;
                const f = frequency.get(victim) ?? 0;
                if (f > 0) {
                    frequency.set(victim, f - 1);
                    main.unshift(victim);
                } else {
                    frequency.delete(victim);
                    ghost.push(victim);
                    if (ghost.length > ghostLimit) ghost.shift();
                }
                yield {
                    stepNumber: step,
                    entities: makeBars(requests, decisions, i),
                    edges: [],
                    description: `Small tail ${victim} has frequency ${f}: ${f > 0 ? "demote to main" : "evict to ghost"}.`,
                    codeLineNumber: 3,
                    layout: "array",
                    meta: meta({ requestIndex: i, key, victim, victimFreq: f }),
                };
            } else {
                const victim = main.pop() ?? 0;
                const f = frequency.get(victim) ?? 0;
                if (f > 0) {
                    frequency.set(victim, f - 1);
                    main.unshift(victim);
                } else {
                    frequency.delete(victim);
                }
                yield {
                    stepNumber: step,
                    entities: makeBars(requests, decisions, i),
                    edges: [],
                    description: `Main tail ${victim} has frequency ${f}: ${f > 0 ? "reinsert with lower frequency" : "evict"}.`,
                    codeLineNumber: 4,
                    layout: "array",
                    meta: meta({ requestIndex: i, key, victim, victimFreq: f }),
                };
            }
            step += 1;
        }
    }

    yield {
        stepNumber: step,
        entities: makeBars(requests, decisions, -1),
        edges: [],
        description: `Done: ${hits} hit(s), ${misses} miss(s); small [${small.join(", ")}], main [${main.join(", ")}], ghost [${ghost.join(", ")}].`,
        codeLineNumber: 5,
        layout: "array",
        meta: meta({ hitRate: requests.length === 0 ? 0 : hits / requests.length }),
    };
}

/** The S3-FIFO cache module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Most caches see a mix of a hot working set and a stream of keys touched once. S3-FIFO lets new keys sit briefly in a small FIFO, remembers which ones were used, and moves the survivors to a main FIFO. Cold keys are pushed out of the small queue first, and a ghost list remembers them so that a returning key can skip the probation line.",
        invariants: [
            "The number of cached keys never exceeds the configured capacity.",
            "Every key sits in at most one of the small, main, or ghost queues.",
            "A cached key's frequency is at most three and only grows on a hit.",
        ],
        correctness:
            "Each request is classified by membership in small or main before any insertion, so hit and miss counts are exact. On a miss the key is added exactly once, and the eviction loop runs until the cache is within capacity, so the size invariant holds. Because the ghost queue only stores keys that already left the cache, promoting a ghost hit cannot duplicate a live entry. The simulation is deterministic, so replaying a trace reproduces the same decisions.",
        complexityRationale:
            "Each request scans the queues for membership and may run several eviction iterations, each bounded by the frequency budget, so a request costs O(capacity) in the worst case and n requests cost O(n * capacity). The three queues together hold O(capacity) keys.",
        uses: [
            "Web and CDN object caches with scan-heavy traffic",
            "Storage buffers that must resist one-time sequential reads",
            "Teaching modern FIFO-based eviction policies",
        ],
        references: [
            "Yang et al., FIFO Queues are All You Need for Cache Eviction, SOSP 2023",
            "Belady, A Study of Replacement Algorithms for a Virtual-Storage Computer, 1966",
        ],
        workedExample:
            "With capacity three, the trace 4, 2, 2, 2, 2, 7, 1, 7, 1, 2, 2, 6, 3, 4, 7, 4 revisits a few keys often. Repeated hits raise their frequency, cold keys are discarded into the ghost queue, and a later request for a ghost key is promoted directly into main.",
    },
    id: "s3-fifo-cache",
    name: "S3-FIFO Cache",
    category: "production-systems",
    complexity: { time: "O(n * capacity)", space: "O(capacity)" },
    defaultInput: { capacity: 3, requests: [4, 2, 2, 2, 2, 7, 1, 7, 1, 2, 2, 6, 3, 4, 7, 4] },
    visualType: "array",
    run,
    pseudocode: [
        "start with empty small, main, and ghost queues",
        "for each requested key; if the key is cached count a hit and raise its frequency; otherwise count a miss; if the key waits in the ghost queue move it to main; otherwise insert it at the head of small",
        "while the cache holds more than its capacity",
        "take the tail of small and demote or evict it",
        "or take the tail of main and demote or evict it",
        "done: report hits, misses, and the final queues",
    ],
};

export default module;
