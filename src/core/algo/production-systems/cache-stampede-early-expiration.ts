/**
 * cache-stampede-early-expiration.ts - Probabilistic Early Expiration
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * When a hot cache entry expires, every request at that instant misses and
 * stampedes the backend. Probabilistic early expiration, popularized as
 * XFetch, refreshes the entry slightly before it expires with a probability
 * that rises as the deadline approaches. The formula recomputes when
 *
 *     now - delta * beta * ln(u) >= expiry,   u uniform in (0, 1),
 *
 * where delta is the recompute cost and beta tunes how early refresh begins.
 * A single-flight lock lets one request recompute while the others wait, so
 * the herd at the expiry instant shrinks. This module compares the naive and
 * early-expiration policies over the same deterministic request stream.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps * arrivals) for both policies
 *   Space: O(steps) for the per-step counters
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row zero is the naive policy and row one is early expiration.
 *   - A cell shows how many requests wanted a recompute in that step.
 *   - Cells above one are red: those extra requests wait on the lock.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

export interface StampedePolicyStats {
    perStep: number[];
    refreshes: number;
    waiters: number;
    peakWaiters: number;
}

export interface StampedeResult {
    naive: StampedePolicyStats;
    xfetch: StampedePolicyStats;
    steps: number;
    arrivals: number;
    ttl: number;
    beta: number;
    delta: number;
}

/** Small deterministic generator shared by both policies. */
function lcg(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state / 0x100000000;
    };
}

/** Run both policies over identical uniform draws. */
export function simulateStampede(
    steps: number,
    arrivals: number,
    ttl: number,
    beta: number,
    delta: number,
    seed: number,
): StampedeResult {
    const random = lcg(seed);
    const draws: number[][] = [];
    for (let t = 0; t < steps; t += 1) {
        draws.push(Array.from({ length: arrivals }, () => 0.0005 + 0.999 * random()));
    }

    const policy = (early: boolean): StampedePolicyStats => {
        let expiry = ttl;
        let refreshes = 0;
        let waiters = 0;
        let peakWaiters = 0;
        const perStep: number[] = [];
        for (let t = 0; t < steps; t += 1) {
            let want = 0;
            for (const u of draws[t] ?? []) {
                const trigger = early
                    ? t - delta * beta * Math.log(u) >= expiry
                    : t >= expiry;
                if (trigger) want += 1;
            }
            if (want > 0) {
                refreshes += 1;
                waiters += want - 1;
                expiry = t + ttl;
            }
            peakWaiters = Math.max(peakWaiters, Math.max(0, want - 1));
            perStep.push(want);
        }
        return { perStep, refreshes, waiters, peakWaiters };
    };

    return { naive: policy(false), xfetch: policy(true), steps, arrivals, ttl, beta, delta };
}

/** Two-row grid of per-step herd sizes. */
function makeCells(
    result: StampedeResult,
    upto: number,
    finalState: boolean,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    const rows = [result.naive.perStep, result.xfetch.perStep];
    for (let row = 0; row < 2; row += 1) {
        for (let col = 0; col < result.steps; col += 1) {
            const want = rows[row]?.[col] ?? 0;
            const shown = finalState || col <= upto;
            let state: EntityState = "idle";
            if (shown) {
                if (want > 1) {
                    state = "error";
                } else if (col === upto && !finalState) {
                    state = "comparing";
                } else if (want === 1) {
                    state = "active";
                } else {
                    state = "visited";
                }
            }
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: shown ? (want === 0 ? "-" : String(want)) : "-",
                value: want,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, policy: row === 0 ? "naive" : "xfetch" },
            });
        }
    }
    return cells;
}

/** The early-expiration generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            steps?: number;
            arrivals?: number;
            ttl?: number;
            beta?: number;
            delta?: number;
            seed?: number;
        } | null) ?? {};
    const steps = Math.max(4, Math.min(60, Math.floor(Number(task.steps ?? 24)) || 24));
    const arrivals = Math.max(1, Math.min(20, Math.floor(Number(task.arrivals ?? 4)) || 4));
    const ttl = Math.max(1, Math.floor(Number(task.ttl ?? 6)) || 6);
    const beta = Number.isFinite(Number(task.beta)) ? Math.max(0, Number(task.beta)) : 1;
    const delta = Number.isFinite(Number(task.delta)) ? Math.max(0.01, Number(task.delta)) : 1;
    const seed = Math.floor(Number(task.seed ?? 7)) || 7;
    const result = simulateStampede(steps, arrivals, ttl, beta, delta, seed);
    const lineFor = (t: number): number => (t === 0 ? 1 : t === 1 ? 2 : t === 2 ? 3 : t === 3 ? 5 : 4);

    yield {
        stepNumber: 0,
        entities: makeCells(result, -1, false),
        edges: [],
        description: `Comparing cache policies over ${steps} step(s) with ${arrivals} request(s) each, ttl ${ttl}, beta ${beta}, and recompute cost ${delta}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: {
            rows: 2,
            cols: steps,
            arrivals,
            ttl,
            beta,
            delta,
            phase: "setup",
        },
    };

    let step = 1;
    for (let t = 0; t < steps; t += 1) {
        const naiveWant = result.naive.perStep[t] ?? 0;
        const xfetchWant = result.xfetch.perStep[t] ?? 0;
        yield {
            stepNumber: step,
            entities: makeCells(result, t, false),
            edges: [],
            description: `Step ${t}: naive wants ${naiveWant} recompute(s), early expiration wants ${xfetchWant}.`,
            codeLineNumber: lineFor(t),
            layout: "grid",
            meta: {
                rows: 2,
                cols: steps,
                step: t,
                arrivals,
                ttl,
                beta,
                delta,
                naiveWant,
                xfetchWant,
                naivePeak: result.naive.peakWaiters,
                xfetchPeak: result.xfetch.peakWaiters,
                phase: "run",
            },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(result, steps, true),
        edges: [],
        description: `Done: naive peaks at ${result.naive.peakWaiters} waiter(s) with ${result.naive.refreshes} refresh(es); early expiration peaks at ${result.xfetch.peakWaiters} with ${result.xfetch.refreshes}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: {
            rows: 2,
            cols: steps,
            arrivals,
            ttl,
            beta,
            delta,
            naivePeak: result.naive.peakWaiters,
            xfetchPeak: result.xfetch.peakWaiters,
            naiveRefreshes: result.naive.refreshes,
            xfetchRefreshes: result.xfetch.refreshes,
            naiveWaiters: result.naive.waiters,
            xfetchWaiters: result.xfetch.waiters,
            phase: "done",
        },
    };
}

/** The probabilistic early expiration module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A popular cache entry expires at one instant, so every request arriving then misses together and hammers the backend. Early expiration is a lottery: as the deadline approaches, each request has a growing chance of refreshing the entry while the old value is still served. The refresh happens a little before the crowd, and a lock keeps it to one worker.",
        invariants: [
            "A refresh always resets the expiry to now plus the time to live.",
            "The early trigger probability increases monotonically as the expiry approaches.",
            "At most one request per step performs the recompute under the single-flight lock.",
        ],
        correctness:
            "With u uniform on (0, 1), -ln(u) is exponential with mean one, so the trigger time is expiry minus delta times beta times an exponential variable. That distribution is concentrated near the expiry but has mass earlier, spreading refreshes over several steps. The naive policy has all arrivals trigger on the same step, producing a herd of size equal to the arrival rate minus the single worker.",
        complexityRationale:
            "Each request performs one logarithm and one comparison, so a step costs O(arrivals) and the whole run O(steps * arrivals). The counters for each step take O(steps) space.",
        uses: [
            "Protecting hot database or API cache entries from stampedes",
            "Smoothing refresh load in CDN and edge caches",
            "Combining with stale-while-revalidate for low-latency reads",
        ],
        references: [
            "Vattani, Chierichetti, and Lowenstein, Optimal Probabilistic Cache Stampede Prevention, VLDB 2015",
            "Facebook Engineering, Scaling Memcache at Facebook, NSDI 2013",
        ],
        workedExample:
            "With ttl six, beta one, and four arrivals per step, the naive policy has four requests wanting a refresh on the expiry step, so three wait. Early expiration starts triggering on earlier steps with probability about exp(-(expiry - t)), so usually only one request wants the refresh and no one waits.",
    },
    id: "cache-stampede-early-expiration",
    name: "Cache Stampede Early Expiration",
    category: "production-systems",
    complexity: { time: "O(steps * arrivals)", space: "O(steps)" },
    defaultInput: { steps: 24, arrivals: 4, ttl: 6, beta: 1, delta: 1, seed: 7 },
    visualType: "grid",
    run,
    pseudocode: [
        "set the TTL, the tuning constant beta, and the recompute cost",
        "for every request compute the remaining time before expiry",
        "naive policy recomputes only when the entry has expired",
        "early-expiration policy recomputes with probability rising as expiry nears",
        "count the requests that want a recompute in each step",
        "single-flight performs one recompute, so the rest wait on the lock",
        "done: compare peak waiters and total refreshes",
    ],
};

export default module;
