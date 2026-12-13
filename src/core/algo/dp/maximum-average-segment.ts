/**
 * maximum-average-segment.ts - Maximum average subarray of length at least k
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Finds the contiguous segment of length at least k whose average is largest.
 * Dinkelbach's method turns the fractional objective into a sequence of plain
 * maximum-sum problems: for a guess x, shift every value to a[i] - x and ask
 * whether some legal segment has positive sum. If it does, the average of the
 * best such segment is a strictly better guess; if it does not, x is optimal.
 *
 * The shifted check is itself a DP over prefix sums: sweep the right end and
 * keep the smallest prefix seen at least k positions back.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) worst case, O(n) per Dinkelbach iteration
 *   Space: O(n) for the prefix sums
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The bar at the current right end is YELLOW (comparing).
 *   - The bar holding the smallest prefix is BLUE (active).
 *   - The best segment so far is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every guess is the average of some real segment, so the guess never
 *     exceeds the true optimum.
 *   - Each update strictly increases the guess, so the method terminates.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Segment {
    start: number;
    end: number;
    sum: number;
}

function clampInt(value: number, lo: number, hi: number): number {
    if (!Number.isFinite(value)) {
        return lo;
    }
    return Math.min(hi, Math.max(lo, Math.round(value)));
}

function bestSegment(prefix: number[], minLength: number): Segment {
    const n = prefix.length - 1;
    let best: Segment = { start: 0, end: minLength - 1, sum: Number.NEGATIVE_INFINITY };
    let minPrefix = prefix[0] ?? 0;
    let minIndex = 0;
    for (let end = minLength - 1; end < n; end += 1) {
        const candidate = prefix[end - minLength + 1] ?? 0;
        if (candidate < minPrefix) {
            minPrefix = candidate;
            minIndex = end - minLength + 1;
        }
        const sum = (prefix[end + 1] ?? 0) - minPrefix;
        if (sum > best.sum) {
            best = { start: minIndex, end, sum };
        }
    }
    return best;
}

function average(values: number[], start: number, end: number): number {
    let sum = 0;
    for (let index = start; index <= end; index += 1) {
        sum += values[index] ?? 0;
    }
    return sum / (end - start + 1);
}

function makeBars(
    values: number[],
    labels: string[],
    states: Map<number, EntityState>,
): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: labels[index] ?? String(value),
        value,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, value },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { values?: number[]; minLength?: number } | null) ?? {};
    const raw = Array.isArray(task.values)
        ? task.values.map((value) => Number(value)).filter((value) => Number.isFinite(value))
        : [1, 12, -5, -6, 50, 3];
    const values = raw.length > 0 ? raw.slice(0, 24) : [1];
    const n = values.length;
    const minLength = clampInt(task.minLength ?? 4, 1, n);
    let step = 0;

    const initial = values.slice(0, minLength);
    let x = initial.reduce((sum, value) => sum + value, 0) / initial.length;
    let best: Segment = { start: 0, end: minLength - 1, sum: Number.NEGATIVE_INFINITY };
    let witness: Segment = { start: 0, end: minLength - 1, sum: x * minLength };
    let iteration = 0;

    const emit = (
        line: number,
        description: string,
        labels: string[],
        states: Map<number, EntityState>,
        meta: Record<string, number | string | number[]>,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(values, labels, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta,
    });

    yield emit(
        0,
        `Values [${values.join(", ")}] with minimum length ${minLength}; start with x = average of the first ${minLength} values = ${x.toFixed(4)}.`,
        values.map(String),
        new Map<number, EntityState>(),
        { minLength, x },
    );

    const maxIterations = n + 2;
    while (iteration < maxIterations) {
        iteration += 1;
        const prefix: number[] = [0];
        for (let index = 0; index < n; index += 1) {
            prefix.push((prefix[index] ?? 0) + (values[index] ?? 0) - x);
        }
        const shifted = values.map((value) => value - x);
        const labels = shifted.map((value) => value.toFixed(2));

        yield emit(
            1,
            `Iteration ${iteration}: b[i] = a[i] - ${x.toFixed(4)} and prefix sums are built.`,
            labels,
            new Map<number, EntityState>(),
            { iteration, x, prefix },
        );

        let minPrefix = prefix[0] ?? 0;
        let minIndex = 0;
        best = { start: 0, end: minLength - 1, sum: Number.NEGATIVE_INFINITY };
        for (let end = minLength - 1; end < n; end += 1) {
            const candidate = prefix[end - minLength + 1] ?? 0;
            if (candidate < minPrefix) {
                minPrefix = candidate;
                minIndex = end - minLength + 1;
            }
            const sum = (prefix[end + 1] ?? 0) - minPrefix;
            const improved = sum > best.sum;
            if (improved) {
                best = { start: minIndex, end, sum };
            }
            const states = new Map<number, EntityState>();
            states.set(end, "comparing");
            states.set(minIndex, "active");
            if (best.end >= best.start) {
                for (let index = best.start; index <= best.end; index += 1) {
                    states.set(index, "sorted");
                }
            }
            yield emit(
                2,
                `Right end ${end}: smallest prefix is ${minPrefix.toFixed(4)} at index ${minIndex}; candidate sum = ${sum.toFixed(4)}.`,
                labels,
                states,
                { iteration, end, minIndex, minPrefix, sum },
            );
        }

        const segmentStates = new Map<number, EntityState>();
        for (let index = best.start; index <= best.end; index += 1) {
            segmentStates.set(index, "sorted");
        }
        yield emit(
            3,
            `Best legal segment [${best.start}, ${best.end}] has shifted sum ${best.sum.toFixed(4)}.`,
            labels,
            segmentStates,
            { iteration, start: best.start, end: best.end, sum: best.sum },
        );

        if (best.sum <= 1e-12) {
            yield emit(
                4,
                `Best shifted sum ${best.sum.toFixed(4)} is not positive: x = ${x.toFixed(4)} is optimal.`,
                values.map(String),
                segmentStates,
                { iteration, x },
            );
            break;
        }

        const nextX = average(values, best.start, best.end);
        if (nextX <= x + 1e-12) {
            yield emit(
                4,
                `The new average ${nextX.toFixed(4)} does not beat x = ${x.toFixed(4)}: stop.`,
                values.map(String),
                segmentStates,
                { iteration, x },
            );
            break;
        }
        x = nextX;
        witness = best;
        yield emit(
            5,
            `Positive sum: set x to the segment average ${x.toFixed(4)} and repeat.`,
            values.map(String),
            segmentStates,
            { iteration, x },
        );
    }

    const finalStates = new Map<number, EntityState>();
    for (let index = witness.start; index <= witness.end; index += 1) {
        finalStates.set(index, "sorted");
    }
    yield emit(
        6,
        `Done: the maximum average over segments of length at least ${minLength} is ${x.toFixed(6)} on [${witness.start}, ${witness.end}].`,
        values.map(String),
        finalStates,
        { answer: x, start: witness.start, end: witness.end, iterations: iteration },
    );
}

const module: AlgorithmModule = {
    id: "maximum-average-segment",
    name: "Maximum Average Segment (Length at Least k)",
    category: "dynamic-programming",
    complexity: { time: "O(n\u00b2)", space: "O(n)" },
    defaultInput: { values: [1, 12, -5, -6, 50, 3], minLength: 4 },
    visualType: "array",
    run,
    pseudocode: [
        "set up a and k; start with x = average of the first k values",
        "compute b[i] <- a[i] - x and the prefix sums of b",
        "sweep the right end j from k-1 to n-1, tracking the smallest prefix so far",
        "candidate <- prefix[j+1] - minPrefix; keep the best start and end",
        "if the best sum is not positive, stop: x is optimal",
        "otherwise set x to the average of that segment and repeat",
        "done: x is the maximum average over segments of length at least k",
    ],
    education: {
        intuition:
            "Averages are awkward to optimize directly, but sums are easy. Fix a guess x and subtract it from every value. A segment has average above x exactly when its shifted sum is positive. So each guess becomes a yes-or-no question answered by a linear maximum-sum DP, and the best segment from that DP supplies a better guess. Repeating climbs to the true optimum.",
        invariants: [
            "Every guess x is the average of some legal segment, so x never exceeds the optimum.",
            "The smallest prefix kept at the sweep is taken from an index at least k positions before the right end.",
            "The candidate sum equals the best shifted sum of a legal segment ending at the current index.",
        ],
        correctness:
            "For a fixed x, a segment [i, j] has average at least x exactly when its shifted sum is nonnegative. The sweep computes the maximum shifted sum over all segments of length at least k, because for each right end it subtracts the smallest prefix from the allowed window. If that maximum is at most zero, no segment beats x, and since x is itself a segment average, x is optimal. Otherwise the maximizing segment has a strictly larger average, and Dinkelbach's update moves to it. Strict increase plus finitely many segment averages guarantees termination at the optimum.",
        complexityRationale:
            "One Dinkelbach iteration builds prefix sums in O(n) and sweeps them in O(n). Each iteration strictly increases the guess toward one of the at most n(n+1)/2 segment averages, and in practice it converges in a handful of steps; the stated worst case is quadratic. Prefix storage is O(n).",
        uses: [
            "Finding the most profitable window of a minimum size in a price series",
            "Detecting a sustained high-rate region in throughput or latency data",
            "A template for fractional programming with a parametric check",
        ],
        references: [
            "Dinkelbach, 'On nonlinear fractional programming', Management Science (1967)",
            "Kleinberg and Tardos, Algorithm Design, Chapter on linear programming and rounding",
            "Bentley, 'Programming Pearls: Algorithm Design Techniques', Communications of the ACM (1984)",
        ],
        workedExample:
            "For [1, 12, -5, -6, 50, 3] with k = 4, start at x = (1+12-5-6)/4 = 0.5. The best legal segment is [12, -5, -6, 50] with average 12.75. Rechecking at 12.75 gives no positive segment, so the answer is 12.75; the single value 50 is illegal because k = 4.",
    },
};

export default module;
