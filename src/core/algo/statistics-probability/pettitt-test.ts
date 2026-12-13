/**
 * pettitt-test.ts - Pettitt's Rank-Based Change Point Test
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Pettitt's test looks for a single shift in the location of a sequence without
 * assuming normality. For every candidate split it forms the Mann-Whitney
 * statistic U_t: the number of cross pairs where the left value is larger,
 * minus the number where it is smaller. The split with the largest absolute
 * value is the estimated change point, and a closed-form approximation turns
 * that maximum into a p-value.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) - each split updates U in O(n) from the previous one
 *   Space: O(n) for the series, bars, and the recorded U trail
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per observation shows its value.
 *   - The candidate split is marked; both sides are colored as the ranks are
 *     compared. The running maximum is pinned as a pivot.
 *   - meta carries U at each split and the best statistic so far.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface PettittInput {
    series?: number[];
}

/** Sign of a - b: +1 when a is larger, -1 when smaller, 0 on ties. */
function pairSign(a: number, b: number): number {
    if (a > b) {
        return 1;
    }
    if (a < b) {
        return -1;
    }
    return 0;
}

/** Build one bar per observation with the candidate split marked. */
function makeBars(series: number[], split: number, best: number): VisualEntity[] {
    return series.map((value, index) => {
        let state: EntityState = "idle";
        if (index === split || index === split - 1) {
            state = "comparing";
        } else if (best >= 0 && index === best) {
            state = "pivot";
        } else if (index < split) {
            state = "visited";
        }
        return {
            id: `bar-${index}`,
            type: "bar" as const,
            label: `t=${index}: ${value.toFixed(2)}`,
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, value, leftOfSplit: index < split },
        };
    });
}

/** Pettitt's change point generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as PettittInput | null) ?? {};
    const series = Array.isArray(task.series)
        ? task.series.filter((value): value is number => typeof value === "number" && Number.isFinite(value))
        : [1.2, 1.5, 1.1, 1.8, 1.4, 4.9, 5.3, 5.0, 5.6, 5.2];
    const n = series.length;

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars(series, 0, -1),
        edges: [],
        description: `Pettitt's test over ${n} observations; looking for one location shift.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { n, series: [...series] },
    };
    step += 1;

    let u = 0;
    let maxAbs = 0;
    let changePoint = -1;
    const trail: number[] = [];

    for (let t = 1; t < n; t += 1) {
        yield {
            stepNumber: step,
            entities: makeBars(series, t, changePoint),
            edges: [],
            description: `Candidate split after index ${t - 1}: compare the first ${t} values with the remaining ${n - t}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { t, u, maxAbs, changePoint },
        };
        step += 1;

        for (let j = t; j < n; j += 1) {
            u += pairSign(series[t - 1] ?? 0, series[j] ?? 0);
        }
        yield {
            stepNumber: step,
            entities: makeBars(series, t, changePoint),
            edges: [],
            description: `Added the signs of the pairs that start at index ${t - 1}: U = ${u}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { t, u, maxAbs, changePoint },
        };
        step += 1;

        for (let i = 0; i < t - 1; i += 1) {
            u -= pairSign(series[i] ?? 0, series[t - 1] ?? 0);
        }
        trail.push(u);
        yield {
            stepNumber: step,
            entities: makeBars(series, t, changePoint),
            edges: [],
            description: `Removed the signs of the pairs that end at index ${t - 1}: U = ${u}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { t, u, maxAbs, changePoint, trail: [...trail] },
        };
        step += 1;

        if (Math.abs(u) > maxAbs) {
            maxAbs = Math.abs(u);
            changePoint = t;
        }
        yield {
            stepNumber: step,
            entities: makeBars(series, t, changePoint),
            edges: [],
            description: `Largest statistic so far |U| = ${maxAbs}; ${changePoint > 0 ? `best split after index ${changePoint - 1}` : "no split favored yet"}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { t, u, maxAbs, changePoint, trail: [...trail] },
        };
        step += 1;
    }

    const denominator = n * n * n + n * n;
    const pValue = maxAbs > 0 && denominator > 0 ? Math.min(1, 2 * Math.exp((-6 * maxAbs * maxAbs) / denominator)) : 1;

    const split = changePoint >= 0 ? changePoint : 0;
    const where = changePoint > 0 ? `after index ${changePoint - 1}` : "none detected";

    yield {
        stepNumber: step,
        entities: makeBars(series, split, split),
        edges: [],
        description: `Largest statistic K = ${maxAbs} at split ${split}; approximate p-value ${pValue.toFixed(6)}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { n, maxAbs, changePoint: split, pValue, denominator },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(series, split, split),
        edges: [],
        description: `Done: change point ${where}, K = ${maxAbs}, p = ${pValue.toFixed(6)}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { n, maxAbs, changePoint: split, pValue, trail: [...trail] },
    };
}

/** Pettitt's change point test module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "If a series shifts upward halfway through, then most pairs that straddle the shift have a larger value on the right. Pettitt's statistic counts those straddling pairs with a sign, so a large positive value near the true split is evidence that the location changed there. Ranks make the argument insensitive to the shape of the distribution.",
        invariants: [
            "U_t counts every cross pair exactly once with sign +1, -1, or 0.",
            "The incremental update removes the pairs that end at the new index and adds the pairs that start there, so it equals the direct double sum.",
            "The reported change point always maximizes |U_t| over the admissible splits.",
        ],
        correctness:
            "For a split t, U_t is the Mann-Whitney statistic of the two segments centered at zero. Its expectation is zero under the null that both segments share one distribution. The incremental recurrence keeps U_t exactly equal to the definition for every t, so taking the maximum identifies the split with the strongest evidence of a location shift, and the exponential tail approximation converts that maximum to a p-value.",
        complexityRationale:
            "There are n - 1 splits and each update touches at most n pairs, so the total work is O(n^2). Only the series, the display bars, and the U trail are kept, which is O(n) space.",
        uses: [
            "Detecting a regime change in hydrology, climate, or sensor records",
            "Quality control when a process drifts at an unknown time",
            "Distribution-free screening before fitting a segmented model",
        ],
        references: [
            "A. N. Pettitt, A Non-Parametric Approach to the Change-Point Problem, Applied Statistics, 1979",
            "Brodsky and Darkhovsky, Nonparametric Methods in Change-Point Problems, 1993",
        ],
        workedExample:
            "For [1, 1, 5, 5] the split after index 1 gives cross pairs (1,5), (1,5), (1,5), (1,5): all four signs are -1, so U = -4. No other split reaches |U| = 4, so the change point is reported there with a small p-value.",
    },
    id: "pettitt-test",
    name: "Pettitt Change Point Test",
    category: "statistics-probability",
    complexity: { time: "O(n^2)", space: "O(n)" },
    defaultInput: { series: [1.2, 1.5, 1.1, 1.8, 1.4, 4.9, 5.3, 5.0, 5.6, 5.2] },
    visualType: "array",
    run,
    pseudocode: [
        "read the series of n observations",
        "for each candidate split t from 1 to n - 1",
        "add the sign of each pair whose left index is t - 1",
        "remove the sign of each pair whose right index is t - 1",
        "record |U| and keep the split with the largest value",
        "compute the approximate p-value 2 exp(-6 K^2 / (n^3 + n^2))",
        "done: report the change point, K, and the p-value",
    ],
};

export default module;
