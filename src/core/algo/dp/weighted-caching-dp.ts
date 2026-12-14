/**
 * weighted-caching-dp.ts - Optimal Offline Caching with Fetch Costs
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A cache holds at most k pages. A request sequence arrives in order. A hit
 * is free; a miss pays that page's fetch cost and may evict one cached page
 * when the cache is full. The task is to choose evictions so the total cost
 * is as small as possible, knowing the whole sequence in advance.
 *
 * Let f(t, S) be the minimum cost from request t onward with cache set S:
 *
 *   f(t, S) = f(t+1, S)                              if q_t is in S
 *   f(t, S) = cost(q_t) + min over e in S of f(t+1, S - e + q_t)   otherwise
 *
 * with f(n, S) = 0.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * 2^p * k) for n requests over p pages
 *   Space: O(n * 2^p)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows are cache sets with at most k pages; columns are request times.
 *   - The state being filled is YELLOW (active).
 *   - The successor chosen by the best eviction is CYAN (path).
 *   - Filled entries are GREEN (sorted); future entries are gray (idle).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - With equal costs the greedy farthest-in-future rule (Belady) is optimal.
 *   - Weighted costs can make a rarely used but expensive page worth keeping.
 *   - The number of reachable cache sets is the sum of C(p, j) for j <= k.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function clampInt(value: unknown, fallback: number, lo: number, hi: number): number {
    const parsed = Math.floor(Number(value));
    if (!Number.isFinite(parsed)) return fallback;
    return Math.max(lo, Math.min(hi, parsed));
}

function popcount(mask: number): number {
    let count = 0;
    for (let bits = mask; bits > 0; bits &= bits - 1) count += 1;
    return count;
}

function members(mask: number, pages: number): number[] {
    const out: number[] = [];
    for (let page = 0; page < pages; page += 1) {
        if ((mask & (1 << page)) !== 0) out.push(page);
    }
    return out;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            pages?: number;
            capacity?: number;
            requests?: number[];
            costs?: number[];
        } | null) ?? {};
    const pages = clampInt(task.pages, 4, 1, 5);
    const capacity = clampInt(task.capacity, 2, 1, pages);
    const requests = (
        task.requests ?? [0, 1, 2, 0, 1, 3, 0, 2]
    )
        .slice(0, 10)
        .map((page) => ((Math.floor(Number(page)) % pages) + pages) % pages);
    const costs = Array.from({ length: pages }, (_, page) =>
        clampInt(task.costs?.[page], page + 2, 1, 20),
    );
    const n = requests.length;

    const masks: number[] = [];
    for (let mask = 0; mask < 1 << pages; mask += 1) {
        if (popcount(mask) <= capacity) masks.push(mask);
    }
    masks.sort((a, b) => popcount(a) - popcount(b) || a - b);
    const rowOf = new Map<number, number>();
    masks.forEach((mask, row) => rowOf.set(mask, row));

    const value: number[][] = Array.from({ length: n + 1 }, () =>
        new Array<number>(1 << pages).fill(0),
    );
    const choice: number[][] = Array.from({ length: n + 1 }, () =>
        new Array<number>(1 << pages).fill(-1),
    );

    let step = 0;
    let cursor = { time: n, mask: 0, row: -1, next: -1 };

    const cells = (): VisualEntity[] =>
        masks.flatMap((mask, row) =>
            Array.from({ length: n + 1 }, (_, time) => {
                const filled =
                    time > cursor.time ||
                    (time === cursor.time &&
                        (time === n || (cursor.row >= 0 && row <= cursor.row)));
                const current = time === cursor.time && row === cursor.row;
                const next = time === cursor.time + 1 && mask === cursor.next;
                const state: EntityState = current
                    ? "active"
                    : next
                      ? "path"
                      : filled
                        ? "sorted"
                        : "idle";
                const computed = filled ? value[time]?.[mask] : undefined;
                return {
                    id: `cell-${row}-${time}`,
                    type: "cell" as const,
                    label: computed === undefined ? "·" : String(computed),
                    value: computed ?? "·",
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col: time, time, mask },
                };
            }),
        );

    const frame = (
        line: number,
        description: string,
        extra: Record<string, number | string | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: cells(),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            pages,
            capacity,
            requests: [...requests],
            costs: [...costs],
            time: cursor.time,
            mask: cursor.mask,
            cached: members(cursor.mask, pages),
            ...extra,
        },
    });

    yield frame(0, `Prepare ${n} requests over ${pages} pages with a cache of size ${capacity}.`, {
        total: 0,
    });

    cursor = { time: n, mask: 0, row: -1, next: -1 };
    yield frame(1, "At the end of the sequence no further cost is possible, so every state is 0.");

    for (let time = n - 1; time >= 0; time -= 1) {
        const requested = requests[time] as number;
        cursor = { time, mask: 0, row: -1, next: -1 };
        yield frame(2, `Work backward to request ${time}.`, { requested });
        yield frame(3, `Request ${time} asks for page ${requested}, which costs ${costs[requested]}.`, {
            requested,
        });

        for (const mask of masks) {
            cursor = { time, mask, row: rowOf.get(mask) ?? -1, next: -1 };
            const cached = (mask & (1 << requested)) !== 0;
            if (cached) {
                const nextCost = value[time + 1]?.[mask] ?? 0;
                value[time]![mask] = nextCost;
                yield frame(4, `Page ${requested} is cached in {${members(mask, pages).join(",")}}: cost stays ${nextCost}.`, {
                    requested,
                    hit: 1,
                });
                continue;
            }

            yield frame(5, `Page ${requested} is missing; compare every legal eviction.`, {
                requested,
                hit: 0,
            });

            let best = Number.POSITIVE_INFINITY;
            let bestEvict = -1;
            let bestNext = -1;
            if (popcount(mask) < capacity) {
                bestNext = mask | (1 << requested);
                best = (value[time + 1]?.[bestNext] ?? 0) + costs[requested]!;
            } else {
                for (const evict of members(mask, pages)) {
                    const nextMask = (mask & ~(1 << evict)) | (1 << requested);
                    const candidate = (value[time + 1]?.[nextMask] ?? 0) + costs[requested]!;
                    if (candidate < best) {
                        best = candidate;
                        bestEvict = evict;
                        bestNext = nextMask;
                    }
                }
            }
            value[time]![mask] = best;
            choice[time]![mask] = bestEvict;
            cursor = { time, mask, row: rowOf.get(mask) ?? -1, next: bestNext };
            yield frame(6, `Best is ${best} after fetching ${requested}${bestEvict >= 0 ? ` and evicting ${bestEvict}` : ""}.`, {
                requested,
                best,
                evicted: bestEvict,
            });
        }
    }

    cursor = { time: 0, mask: 0, row: rowOf.get(0) ?? -1, next: -1 };
    yield frame(7, `Minimum total cost starting with an empty cache is ${value[0]?.[0] ?? 0}.`, {
        answer: value[0]?.[0] ?? 0,
        total: value[0]?.[0] ?? 0,
    });
}

const module: AlgorithmModule = {
    id: "weighted-caching-dp",
    name: "Weighted Offline Caching",
    category: "dynamic-programming",
    complexity: { time: "O(n * 2^p * k)", space: "O(n * 2^p)" },
    defaultInput: {
        pages: 4,
        capacity: 2,
        requests: [0, 1, 2, 0, 1, 3, 0, 2],
        costs: [5, 3, 4, 2],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "collect the request sequence and the fetch cost of every page",
        "for every cache set S set f[n][S] <- 0",
        "for time t from n-1 down to 0",
        "let q be the page requested at time t",
        "if q is in S, set f[t][S] <- f[t+1][S]",
        "otherwise pay cost[q] and choose an eviction e, or none if there is room",
        "set f[t][S] <- cost[q] + min over e of f[t+1][S - e + q]",
        "report f[0][empty] as the minimum total cost",
    ],
    education: {
        intuition:
            "Looking forward, the only thing that matters about the past is which pages are currently cached. That makes the cache contents a complete state. On a hit nothing is paid and nothing changes; on a miss the page must be fetched, and if the cache is full one resident page has to go. Trying every eviction and keeping the cheapest continuation gives the optimal policy.",
        invariants: [
            "f(t, S) is the minimum cost from request t onward given cache S.",
            "Every entry is finite because a miss can always fetch the requested page.",
            "The final row is zero for every cache set.",
        ],
        correctness:
            "Condition on the first request t. If q_t is cached, the only sensible action is to keep the cache and pay nothing, so f(t,S) equals f(t+1,S). If q_t is not cached, the fetch cost is unavoidable and the only decision is which page to evict, or none when there is room. Every possible decision leads to one successor state, so the minimum over successors is exactly the best continuation. Induction backward from t = n proves all entries, and f(0, empty) is the answer.",
        complexityRationale:
            "There are n+1 time layers and at most 2^p cache sets per layer. A miss examines at most k evictions, so each layer costs O(2^p * k) and the total is O(n * 2^p * k). Storing the full table for display takes O(n * 2^p) space.",
        uses: [
            "Offline analysis of cache replacement policies",
            "Planning prefetches and content delivery in a CDN",
            "Battery and memory constrained systems where fetch costs differ",
            "A teaching example of state-space dynamic programming",
        ],
        references: [
            "Belady, L. A., 'A Study of Replacement Algorithms for a Virtual-Storage Computer', IBM Systems Journal, 1966",
            "Borodin, A. and El-Yaniv, R., Online Computation and Competitive Analysis, Cambridge University Press, 1998",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 15",
        ],
        workedExample:
            "With pages {0,1,2,3}, costs 5, 3, 4, 2, cache size 2, and requests 0,1,2,0,1,3,0,2: fetch 0 and 1, fetch 2 and evict 1, hit 0, fetch 1 and evict 2, fetch 3 and evict 1, hit 0, then fetch 2 and evict 0. The total is 5+3+4+3+2+4 = 21, and the dynamic program confirms no eviction plan is cheaper.",
    },
};

export default module;
