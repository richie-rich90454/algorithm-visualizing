/**
 * hedged-requests.ts - Hedged Requests
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A tail-latency trick used by large services: send a request to one replica,
 * and if it has not answered after a short hedge delay, send the same request
 * to a second replica. The first answer wins and the slower copy is cancelled.
 * Slow outliers are hidden behind the duplicate while the common fast case
 * still pays for only one call. This module simulates a fixed latency stream
 * and compares the hedged tail with the unhedged tail.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) for n requests including the percentile sort
 *   Space: O(n) for the latency samples
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per request shows its effective latency so far.
 *   - The current request is CYAN, finished ones are green.
 *   - Metadata carries primary, hedge, and effective samples plus percentiles.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface HedgeInput {
    requests?: number;
    hedgeDelay?: number;
    seed?: number;
}

/** Deterministic pseudo-random generator (mulberry32). */
function rng(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = s;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Nearest-rank percentile of an unsorted sample. */
function percentile(values: number[], p: number): number {
    if (values.length === 0) return 0;
    const sorted = [...values].sort((a, b) => a - b);
    const rank = Math.max(1, Math.ceil(p * sorted.length));
    return sorted[Math.min(sorted.length, rank) - 1] ?? 0;
}

function makeBars(effective: number[], current: number): VisualEntity[] {
    return effective.map((value, index) => {
        const state: EntityState =
            index === current ? "comparing" : index < current ? "sorted" : "idle";
        return {
            id: `bar-${index}`,
            type: "bar" as const,
            label: index <= current ? String(value) : "",
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, latency: value },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as HedgeInput | null) ?? {};
    const count = Math.max(1, Math.min(40, Math.floor(Number(task.requests ?? 12)) || 12));
    const hedgeDelay = Math.max(1, Math.floor(Number(task.hedgeDelay ?? 25)) || 25);
    const seed = Math.floor(Number(task.seed ?? 7)) || 7;
    const random = rng(seed);

    const primary: number[] = [];
    const hedge: number[] = [];
    for (let i = 0; i < count; i += 1) {
        primary.push(Math.round(10 + 90 * Math.pow(random(), 4)));
        hedge.push(Math.round(10 + 90 * Math.pow(random(), 4)));
    }
    const effective: number[] = new Array<number>(count).fill(0);

    let step = 0;
    const emit = (
        description: string,
        codeLineNumber: number,
        current: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(effective, current),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: {
            requests: count,
            hedgeDelay,
            effective: effective.slice(0, current + 1),
            primary: primary.slice(0, current + 1),
            hedge: hedge.slice(0, current + 1),
            ...extra,
        },
    });

    yield emit("Start with the latency samples and the hedge delay.", 0, -1);

    for (let i = 0; i < count; i += 1) {
        const p = primary[i] ?? 0;
        const h = hedge[i] ?? 0;
        yield emit(`Request ${i}: send it to the primary replica.`, 1, i, { index: i, primary: p });
        const late = p > hedgeDelay;
        yield emit(
            late
                ? `Request ${i}: the primary is still silent after ${hedgeDelay} ms.`
                : `Request ${i}: the primary answered within ${hedgeDelay} ms.`,
            2,
            i,
            { index: i, late },
        );
        let hedged = false;
        if (late) {
            yield emit(`Request ${i}: send the duplicate to a second replica.`, 3, i, {
                index: i,
                hedge: h,
            });
            hedged = true;
        }
        const winner = hedged ? Math.min(p, h + hedgeDelay) : p;
        yield emit(
            hedged
                ? `Request ${i}: the first response wins at ${winner} ms and the other copy is cancelled.`
                : `Request ${i}: keep the primary response at ${winner} ms.`,
            4,
            i,
            { index: i, winner },
        );
        effective[i] = winner;
        yield emit(`Request ${i}: record an effective latency of ${winner} ms.`, 4, i, {
            index: i,
            winner,
        });
    }

    const hedgedSamples = effective.slice();
    const plainSamples = primary.slice();
    yield emit("Sort the hedged and unhedged samples.", 5, -1, {
        effective: hedgedSamples,
        plain: plainSamples,
        primary: primary.slice(),
        hedge: hedge.slice(),
        p95Hedged: percentile(hedgedSamples, 0.95),
        p95Plain: percentile(plainSamples, 0.95),
    });
    yield emit("Read the 95th and 99th percentile values.", 6, -1, {
        effective: hedgedSamples,
        plain: plainSamples,
        primary: primary.slice(),
        hedge: hedge.slice(),
        p95Hedged: percentile(hedgedSamples, 0.95),
        p99Hedged: percentile(hedgedSamples, 0.99),
        p95Plain: percentile(plainSamples, 0.95),
        p99Plain: percentile(plainSamples, 0.99),
    });

    const saved = effective.filter((value, index) => value < (primary[index] ?? value)).length;
    yield emit(
        `Done: hedging improved ${saved} request(s); p99 is ${percentile(hedgedSamples, 0.99)} ms hedged versus ${percentile(plainSamples, 0.99)} ms unhedged.`,
        7,
        -1,
        {
            saved,
            effective: hedgedSamples,
            plain: plainSamples,
            primary: primary.slice(),
            hedge: hedge.slice(),
            p95Hedged: percentile(hedgedSamples, 0.95),
            p99Hedged: percentile(hedgedSamples, 0.99),
            p95Plain: percentile(plainSamples, 0.95),
            p99Plain: percentile(plainSamples, 0.99),
        },
    );
}

const module: AlgorithmModule = {
    id: "hedged-requests",
    name: "Hedged Requests",
    category: "production-systems",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: { requests: 12, hedgeDelay: 25, seed: 7 },
    visualType: "array",
    run,
    education: {
        intuition:
            "Averages hide the problem: a service can be fast on typical requests and slow on a small tail that ruins a user's page load. Waiting longer for one replica does not help, but asking a second replica in parallel does. The hedge delay is chosen near a high percentile of the healthy latency, so the duplicate is sent only when the first copy is unusually slow, and the first answer wins.",
        invariants: [
            "The effective latency never exceeds the primary latency.",
            "The effective latency equals the minimum of the primary and the hedged start plus the hedge delay.",
            "A duplicate is sent only when the primary has not answered within the hedge delay.",
        ],
        correctness:
            "If the primary answers before the hedge delay, no duplicate is sent and the effective latency is the primary latency. Otherwise the duplicate starts at the hedge delay and finishes at hedgeDelay plus its own latency, so the first response arrives at the minimum of the two completion times. Because the primary's completion time is one of those two values, the effective latency is never larger than it. Cancelling the loser releases the replica and preserves this bound.",
        complexityRationale:
            "Each request performs constant work plus one sort of the sample array, and sorting n samples costs O(n log n). Storing the primary, hedge, and effective samples takes O(n) space.",
        uses: [
            "Reducing tail latency in replicated web services",
            "Masking slow disks or garbage-collection pauses",
            "Improving p99 latency without doubling average load",
        ],
        references: [
            "Dean and Barroso, The Tail at Scale, Communications of the ACM, 2013",
            "Google, The Google File System, section on slow-server mitigation",
        ],
        workedExample:
            "With a hedge delay of 25 ms, a request whose primary takes 20 ms is served once. A request whose primary takes 80 ms sends a duplicate at 25 ms; if that duplicate takes 15 ms it finishes at 40 ms, so the effective latency is 40 instead of 80.",
    },
    pseudocode: [
        "start with the latency samples and the hedge delay",
        "send the request to the primary replica at time zero",
        "check whether the primary has answered within the hedge delay",
        "if not, send a duplicate request to a second replica",
        "take the first response, cancel the slower copy, and record the effective latency",
        "after all requests, sort the hedged and unhedged latencies",
        "read the 95th and 99th percentile values",
        "done: compare the hedged tail with the unhedged tail",
    ],
};

export default module;
