/**
 * parallel-binary-search.ts – Parallel Binary Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Many monotone queries can be answered together. Given an array of
 * non-negative updates and a list of targets, each query asks for the first
 * prefix length whose running sum reaches its target. Instead of running one
 * binary search per query, every round groups the queries by their midpoint,
 * sweeps the array once accumulating the prefix sum, and resolves a whole
 * group whenever the sweep reaches its midpoint. Each round costs O(n + q),
 * and there are O(log n) rounds.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O((n + q) log n)
 *   Space: O(n + q)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The bar under the sweep is YELLOW.
 *   - Prefix positions already swept are PINK.
 *   - Resolved ranges are summarized in the frame metadata.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Requires non-negative updates so the prefix sum is monotone.
 *   - Answers each query with the smallest prefix length, or n if unreachable.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function makeBars(values: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: String(value),
        value,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { values?: number[]; queries?: number[] } | null) ?? {};
    const values = Array.isArray(task.values) ? task.values.map(Number) : [3, 1, 4, 1, 5, 9, 2, 6];
    const queries = Array.isArray(task.queries) ? task.queries.map(Number) : [5, 10, 20];
    const n = values.length;

    const lo = queries.map(() => 0);
    const hi = queries.map(() => n);
    let active = queries.map((_, index) => index);
    let step = 0;
    let round = 0;

    const snapshot = (): Array<Record<string, number>> =>
        queries.map((target, index) => ({
            query: index,
            target,
            lo: lo[index] as number,
            hi: hi[index] as number,
            mid: lo[index]! < hi[index]! ? Math.floor((lo[index]! + hi[index]!) / 2) : -1,
        }));

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(values, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { round, queries: snapshot(), ...extra },
    });

    yield frame(
        new Map(),
        `Parallel binary search over ${n} updates and ${queries.length} queries.`,
        0,
    );

    yield frame(
        new Map(),
        `Initialized every query with lo = 0 and hi = ${n} (the whole prefix range).`,
        1,
    );

    for (;;) {
        active = active.filter((index) => lo[index]! < hi[index]!);
        if (active.length === 0) break;
        round += 1;

        yield frame(
            new Map(),
            `Round ${round}: ${active.length} query(ies) still have lo < hi.`,
            2,
        );

        const buckets = new Map<number, number[]>();
        for (const index of active) {
            const mid = Math.floor((lo[index]! + hi[index]!) / 2);
            const bucket = buckets.get(mid) ?? [];
            bucket.push(index);
            buckets.set(mid, bucket);
        }
        const midList = [...buckets.keys()].sort((a, b) => a - b);
        yield frame(
            new Map(midList.map((mid) => [mid, "highlight"] as [number, EntityState])),
            `Grouped the queries by midpoint: ${midList.map((mid) => `${mid}→[${(buckets.get(mid) ?? []).join(",")}]`).join("  ")}.`,
            3,
            { mids: midList, grouped: midList.map((mid) => (buckets.get(mid) ?? []).length) },
        );

        let prefix = 0;
        for (let t = 0; t < n; t += 1) {
            const bucket = buckets.get(t) ?? [];
            if (bucket.length > 0) {
                const states = new Map<number, EntityState>();
                for (let p = 0; p < t; p += 1) states.set(p, "highlight");
                states.set(t, "comparing");
                yield frame(states, `Sweep reaches t = ${t} with prefix sum ${prefix}.`, 4, {
                    sweep: t,
                    prefix,
                    checking: bucket,
                });

                const left = bucket.filter((index) => prefix < (queries[index] as number));
                const right = bucket.filter((index) => prefix >= (queries[index] as number));
                yield frame(
                    states,
                    `Compare prefix ${prefix} with targets: ${bucket
                        .map((index) => `q${index}=${queries[index]}`)
                        .join(", ")}.`,
                    5,
                    { sweep: t, prefix, checking: bucket, reached: right, below: left },
                );

                for (const index of bucket) {
                    if (prefix >= (queries[index] as number)) hi[index] = t;
                    else lo[index] = t + 1;
                }
                yield frame(
                    states,
                    `Updated ranges: ${bucket.map((index) => `q${index}→[${lo[index]},${hi[index]})`).join(", ")}.`,
                    6,
                    { sweep: t, prefix, updated: bucket },
                );
            }
            prefix += values[t] as number;
        }
    }

    yield frame(
        new Map(),
        `Done: ${queries.map((target, index) => `${target}→${lo[index]}`).join(", ")}.`,
        7,
        { answers: queries.map((_, index) => lo[index] as number) },
    );
}

const module: AlgorithmModule = {
    id: "parallel-binary-search",
    name: "Parallel Binary Search",
    category: "searching",
    complexity: { time: "O((n + q) log n)", space: "O(n + q)" },
    defaultInput: { values: [3, 1, 4, 1, 5, 9, 2, 6], queries: [5, 10, 20] },
    visualType: "array",
    run,
    pseudocode: [
        "given updates A[0..n−1] and queries with target values",
        "set lo[q] ← 0 and hi[q] ← n for every query",
        "while some query still has lo < hi:",
        "   group queries by mid ← ⌊(lo+hi)/2⌋",
        "   sweep t from 0 to n−1, accumulating prefix ← prefix + A[t]",
        "   at each grouped mid, compare prefix with that query's target",
        "   set hi ← mid if prefix ≥ target, otherwise lo ← mid+1",
        "done: lo[q] is the first prefix length reaching each target (or n)",
    ],
    education: {
        intuition:
            "A single binary search guesses a midpoint and keeps half the range. With many queries, all of those guesses can share one pass over the data: sweep the array once, and whenever the sweep reaches a query's midpoint, decide that query's half. The next round repeats on the narrowed ranges.",
        invariants: [
            "For every query, the answer lies in the half-open range [lo, hi].",
            "At sweep position t the accumulated value equals the sum of A[0..t−1].",
            "A query is resolved only after its midpoint's prefix sum has been observed.",
        ],
        correctness:
            "The prefix sum is monotone because every update is non-negative. At a query's midpoint the comparison decides which half can still contain the first prefix reaching the target, preserving the invariant that the answer stays inside [lo, hi]. Ranges shrink strictly each round, so eventually lo equals hi and equals the true answer, or the answer is n when the target exceeds the total.",
        complexityRationale:
            "Each round sweeps n updates and touches each active query once, so a round costs O(n + q). Every round halves each surviving range, giving O(log n) rounds, for O((n + q) log n) total time and O(n + q) space for the ranges and the display.",
        uses: [
            "Offline processing of many threshold or prefix queries",
            "Competitive programming problems that share one sweep across queries",
            "Batch calibration where many sensors reuse one pass of data",
        ],
        references: [
            "Alekseev, V. B., On Parallel Binary Search, Moscow University Computational Mathematics and Cybernetics (1980s)",
            "Pisinger, D., A Minimal Algorithm for the Multiple-Choice Knapsack Problem, European Journal of Operational Research (1995)",
        ],
        workedExample:
            "With A = [3, 1, 4, 1, 5, 9, 2, 6] the prefixes are 0, 3, 4, 8, 9, 14, 23, 25, 31. A query for 10 starts with [0, 8), probes 4 where the prefix is 9, moves lo to 5, probes 6 where the prefix is 23, and settles on 5.",
    },
};

export default module;
