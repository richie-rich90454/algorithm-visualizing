/**
 * sieve-cache.ts - SIEVE Cache Eviction
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * SIEVE is a scan-resistant cache eviction policy. Objects sit in a FIFO list
 * with a single visited bit, and one hand pointer walks from the oldest end
 * toward the newest. A hit only sets the visited bit. On a miss the hand keeps
 * clearing visited bits and skipping those objects; it evicts the first object
 * whose bit is already clear, then a new object enters at the head. Because the
 * hand never moves backward on a hit, popular objects survive a one-time scan
 * that would flush a plain LRU cache.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) amortized for n references   Space: O(capacity)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per cache slot, newest slot first.
 *   - The hand's current object is marked, evictions are red.
 *   - The final frame reports hits, misses, and evictions.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Node {
    key: number;
    visited: boolean;
}

export interface SieveStep {
    ref: number;
    hit: boolean;
    evicted: number | null;
    cleared: number[];
    cache: number[];
    visited: boolean[];
    hand: number | null;
    hits: number;
    misses: number;
}

/** Run SIEVE over a reference string with a fixed capacity. */
export function simulateSieve(references: number[], capacity: number): SieveStep[] {
    const cap = Math.max(1, Math.trunc(capacity));
    const order: Node[] = [];
    let hand: Node | null = null;
    let hits = 0;
    let misses = 0;
    const steps: SieveStep[] = [];

    for (const ref of references) {
        const existing = order.find((node) => node.key === ref);
        const cleared: number[] = [];
        let evicted: number | null = null;
        let hit = false;

        if (existing) {
            existing.visited = true;
            hit = true;
            hits += 1;
        } else {
            misses += 1;
            if (order.length >= cap) {
                if (!hand || !order.includes(hand)) hand = order[order.length - 1] ?? null;
                let guard = 0;
                while (hand && hand.visited && guard <= order.length) {
                    hand.visited = false;
                    cleared.push(hand.key);
                    const index = order.indexOf(hand);
                    hand =
                        index > 0 ? (order[index - 1] ?? null) : (order[order.length - 1] ?? null);
                    guard += 1;
                }
                if (hand) {
                    evicted = hand.key;
                    const index = order.indexOf(hand);
                    order.splice(index, 1);
                    hand =
                        index > 0 ? (order[index - 1] ?? null) : (order[order.length - 1] ?? null);
                }
            }
            order.unshift({ key: ref, visited: false });
        }

        steps.push({
            ref,
            hit,
            evicted,
            cleared,
            cache: order.map((node) => node.key),
            visited: order.map((node) => node.visited),
            hand: hand ? hand.key : null,
            hits,
            misses,
        });
    }
    return steps;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { references?: number[]; capacity?: number } | null) ?? {};
    const references =
        Array.isArray(task.references) && task.references.length > 0
            ? task.references.map((value) => Math.trunc(value))
            : [1, 2, 3, 1, 4, 2, 5, 1, 2, 3, 4, 1];
    const capacity = Math.max(1, Math.trunc(Number(task.capacity ?? 3)));
    const steps = simulateSieve(references, capacity);
    const last = steps[steps.length - 1];

    const entities = (step: SieveStep | null): VisualEntity[] => {
        const out: VisualEntity[] = [];
        for (let slot = 0; slot < capacity; slot += 1) {
            const key = step?.cache[slot];
            const visited = step?.visited[slot] ?? false;
            const isHand = step !== null && step.hand !== null && key === step.hand;
            const isEvicted =
                step !== null && step.evicted !== null && key === step.evicted && slot === 0;
            const state: EntityState =
                key === undefined
                    ? "idle"
                    : isHand
                      ? "pivot"
                      : isEvicted
                        ? "error"
                        : visited
                          ? "active"
                          : "sorted";
            out.push({
                id: `slot-${slot}`,
                type: "cell",
                label: key === undefined ? "empty" : `${key}${visited ? "*" : ""}`,
                value: key ?? 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: slot, visited, hand: isHand },
            });
        }
        return out;
    };

    let frameStep = 0;
    const push = (
        codeLineNumber: number,
        description: string,
        step: SieveStep | null,
        extra: Record<string, number | boolean | string | number[] | boolean[]> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: frameStep,
            entities: entities(step),
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                capacity,
                rows: 1,
                cols: capacity,
                hits: step?.hits ?? 0,
                misses: step?.misses ?? 0,
                evicted: step?.evicted ?? -1,
                hand: step?.hand ?? -1,
                cache: step?.cache ?? [],
                visited: step?.visited ?? [],
                ...extra,
            },
        };
        frameStep += 1;
        return frame;
    };

    yield push(
        0,
        `Start with an empty SIEVE cache of capacity ${capacity} and the hand at the oldest slot.`,
        null,
    );

    for (const step of steps) {
        if (step.hit) {
            yield push(
                1,
                `Reference ${step.ref} hits slot ${step.cache.indexOf(step.ref)}; set its visited bit.`,
                step,
            );
            continue;
        }
        yield push(2, `Reference ${step.ref} misses; start the hand at the oldest object.`, step);
        yield push(
            3,
            step.cleared.length > 0
                ? `Hand cleared visited bits on ${step.cleared.join(", ")} and skipped them.`
                : "Hand found an object whose visited bit was already clear.",
            step,
            { cleared: step.cleared },
        );
        yield push(
            4,
            step.evicted === null
                ? `Insert ${step.ref} at the head; the cache was not yet full.`
                : `Evict ${step.evicted} and insert ${step.ref} at the head.`,
            step,
        );
    }

    yield push(
        5,
        `Done: ${last?.hits ?? 0} hit(s), ${last?.misses ?? 0} miss(es); final cache ${(last?.cache ?? []).join(", ")}.`,
        last ?? null,
        {
            done: true,
            evictions: steps.filter((step) => step.evicted !== null).length,
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Most caches evict the least recently used object, which means one long scan of never-repeated keys can wipe out a useful working set. SIEVE keeps objects in arrival order but gives each a single second-chance bit and a hand that sweeps from old to new. A hit costs one bit set, and the hand lazily clears bits as it looks for a victim, so frequently reused objects survive the scan.",
        invariants: [
            "The cache holds at most capacity distinct keys.",
            "A hit never evicts and never changes membership.",
            "A miss inserts exactly one key and removes at most one key.",
            "The hand only moves toward newer objects and wraps at the oldest.",
        ],
        correctness:
            "Each operation leaves the cache a set of distinct keys of size at most capacity, because a miss removes at most one key before unshifting one. A reference is a hit exactly when the key was present beforehand, which the simulation records directly. The hand scan terminates: every visited object it passes is cleared, so a full cycle leaves all bits clear and the next object examined is evicted.",
        complexityRationale:
            "A hit is constant work apart from locating the key. On a miss the hand advances over each object at most once before clearing it, so the total hand movement across a reference string is amortized linear in the number of references, and the cache uses space proportional to its capacity.",
        uses: [
            "Web and CDN caches that see large one-time scans",
            "Key-value stores needing a simple high-hit-rate policy",
            "Teaching second-chance and clock-like eviction",
        ],
        references: [
            "Li, Leung, Squillace and Zhang, SIEVE is Simpler than LRU, USENIX NSDI 2024",
            "Belady, A study of replacement algorithms for a virtual-storage computer, 1966",
        ],
        workedExample:
            "With capacity three and references 1, 2, 3, 1, 4 the first four fill the cache and mark 1 visited. On 4 the hand starts at 1, clears its bit, skips to 2 and evicts 2, so the visited 1 gets a second chance while the untouched 2 does not.",
    },
    id: "sieve-cache",
    name: "SIEVE Cache Eviction",
    category: "production-systems",
    complexity: { time: "O(n)", space: "O(capacity)" },
    defaultInput: { references: [1, 2, 3, 1, 4, 2, 5, 1, 2, 3, 4, 1], capacity: 3 },
    visualType: "grid",
    run,
    pseudocode: [
        "start with an empty cache and the hand at the oldest slot",
        "on a reference, if the key is cached set its visited bit and count a hit",
        "otherwise count a miss and start the hand at the oldest object",
        "while the hand's object is visited, clear the bit and move the hand toward the newest",
        "evict the hand's object when full and insert the new key at the head",
        "done: report hits, misses, and evictions",
    ],
};

export default module;
