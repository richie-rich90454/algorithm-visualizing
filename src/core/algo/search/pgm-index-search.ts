/**
 * pgm-index-search.ts - PGM-Index Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Piecewise Geometric Model index summarizes a sorted array with a small
 * set of straight lines. Each line maps a key to an approximate array
 * position, and the construction guarantees that the error is at most
 * epsilon for every stored key. A query binary-searches the lines by their
 * first key, evaluates the chosen line to predict a position, and then binary
 * searches only the tiny window around that prediction. The result is an exact
 * search whose per-query work depends on epsilon, not on the array length.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) to build in one streaming pass, then
 *          O(log S + log epsilon) per query for S segments
 *   Space: O(S) for the segments, which is far below O(n) on smooth data
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The keys covered by the segment being built are PINK (highlight).
 *   - The predicted position is PURPLE (pivot).
 *   - The binary-search window is YELLOW (comparing).
 *   - The matching key turns GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Exact answers: the piecewise model only narrows the search window.
 *   - The error bound epsilon trades index size against query time.
 *   - Distribution-aware: clustered keys get more segments than uniform ones.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Segment {
    firstKey: number;
    slope: number;
    intercept: number;
    start: number;
    end: number;
}

interface PgmTask {
    keys?: number[];
    query?: number;
    epsilon?: number;
}

const DEFAULT_TASK: PgmTask = {
    keys: [3, 8, 12, 17, 21, 26, 30, 35, 39, 44, 48, 53, 57, 62, 66, 71],
    query: 44,
    epsilon: 2,
};

/**
 * Build the array of bar entities for a frame.
 *
 * @param keys The sorted keys, in display order.
 * @param states Optional index -> state overrides for this frame.
 */
function makeBars(keys: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return keys.map((value, index) => ({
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

/**
 * The PGM-Index generator.
 *
 * @param input The task: sorted keys, a query key, and the error bound.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as PgmTask | null) ?? DEFAULT_TASK;
    const rawKeys =
        Array.isArray(task.keys) && task.keys.length > 0
            ? task.keys
            : (DEFAULT_TASK.keys as number[]);
    const keys = [...rawKeys].sort((a, b) => a - b);
    const n = keys.length;
    const epsilon =
        typeof task.epsilon === "number" && task.epsilon >= 0 ? Math.floor(task.epsilon) : 2;
    const query = typeof task.query === "number" ? task.query : (DEFAULT_TASK.query as number);

    let step = 0;
    let comparisons = 0;

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(keys, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { epsilon, comparisons, ...extra },
    });

    yield frame(
        new Map(),
        `Sorted keys of length ${n}; building a piecewise model with error ≤ ${epsilon}.`,
        0,
    );
    step += 1;

    const segments: Segment[] = [];
    let start = 0;

    /** Close the segment anchored at `start` and covering through `end`. */
    const closeSegment = (end: number, slope: number): void => {
        const x0 = keys[start] as number;
        const y0 = start;
        segments.push({ firstKey: x0, slope, intercept: y0 - slope * x0, start, end });
    };

    // Streaming "shrinking cone" construction: keep the slope interval that
    // fits every point so far within epsilon.
    let low = Number.NEGATIVE_INFINITY;
    let high = Number.POSITIVE_INFINITY;
    for (let index = start + 1; index < n; index += 1) {
        const x = keys[index] as number;
        const y = index;
        const x0 = keys[start] as number;
        const y0 = start;
        if (x === x0) {
            if (Math.abs(y - y0) > epsilon) {
                closeSegment(index - 1, 0);
                start = index;
                low = Number.NEGATIVE_INFINITY;
                high = Number.POSITIVE_INFINITY;
            }
            continue;
        }
        const nextLow = Math.max(low, (y - y0 - epsilon) / (x - x0));
        const nextHigh = Math.min(high, (y - y0 + epsilon) / (x - x0));
        if (nextLow > nextHigh) {
            const slope = Number.isFinite(low) && Number.isFinite(high) ? (low + high) / 2 : 0;
            closeSegment(index - 1, slope);
            start = index;
            low = Number.NEGATIVE_INFINITY;
            high = Number.POSITIVE_INFINITY;
            continue;
        }
        low = nextLow;
        high = nextHigh;
    }
    closeSegment(n - 1, Number.isFinite(low) && Number.isFinite(high) ? (low + high) / 2 : 0);

    for (const segment of segments) {
        const states = new Map<number, EntityState>();
        for (let index = segment.start; index <= segment.end; index += 1) {
            states.set(index, "highlight");
        }
        yield frame(
            states,
            `Segment [${segment.start}..${segment.end}] anchored at key ${segment.firstKey} with slope ${segment.slope.toFixed(3)}.`,
            1,
            { segmentStart: segment.start, segmentEnd: segment.end },
        );
        step += 1;
    }

    // Locate the last segment whose first key is <= the query.
    let chosen = 0;
    let lo = 0;
    let hi = segments.length - 1;
    while (lo <= hi) {
        const mid = lo + Math.floor((hi - lo) / 2);
        const first = (segments[mid] as Segment).firstKey;
        comparisons += 1;
        if (first <= query) {
            chosen = mid;
            lo = mid + 1;
        } else {
            hi = mid - 1;
        }
    }
    const segment = segments[chosen] as Segment;

    const segmentStates = new Map<number, EntityState>();
    for (let index = segment.start; index <= segment.end; index += 1) {
        segmentStates.set(index, "highlight");
    }
    yield frame(
        segmentStates,
        `Query ${query} falls in segment ${chosen} (first key ${segment.firstKey}).`,
        2,
        {
            segment: chosen,
        },
    );
    step += 1;

    const predicted = Math.max(
        0,
        Math.min(n - 1, Math.round(segment.intercept + segment.slope * query)),
    );
    yield frame(
        new Map([[predicted, "pivot"]]),
        `The model predicts position ${predicted} for key ${query}.`,
        3,
        {
            predicted,
        },
    );
    step += 1;

    const windowLo = Math.max(0, predicted - epsilon - 1);
    const windowHi = Math.min(n - 1, predicted + epsilon + 1);
    const windowStates = new Map<number, EntityState>();
    for (let index = windowLo; index <= windowHi; index += 1) {
        windowStates.set(index, "comparing");
    }
    windowStates.set(predicted, "pivot");
    yield frame(
        windowStates,
        `Exact search is confined to [${windowLo}..${windowHi}] around the prediction.`,
        4,
        {
            windowLo,
            windowHi,
        },
    );
    step += 1;

    let left = windowLo;
    let right = windowHi;
    let found = -1;
    while (left <= right) {
        const mid = left + Math.floor((right - left) / 2);
        const value = keys[mid] as number;
        comparisons += 1;
        yield frame(
            new Map<number, EntityState>([
                [mid, "comparing"],
                [predicted, "pivot"],
            ]),
            `Binary search: compare key ${value} at position ${mid} with ${query}.`,
            5,
            { mid },
        );
        step += 1;
        if (value === query) {
            found = mid;
            break;
        }
        if (value < query) {
            left = mid + 1;
        } else {
            right = mid - 1;
        }
    }

    yield frame(
        found >= 0 ? new Map([[found, "sorted"]]) : new Map(),
        found >= 0
            ? `Found ${query} at position ${found} after ${comparisons} comparisons.`
            : `${query} is absent from the array.`,
        6,
        { found, result: found },
    );
}

/** The PGM-Index module, registered with the engine. */
const module: AlgorithmModule = {
    id: "pgm-index-search",
    name: "PGM-Index Search",
    category: "searching",
    complexity: { time: "O(log S + log ε) per query", space: "O(S)" },
    defaultInput: DEFAULT_TASK,
    visualType: "array",
    run,
    pseudocode: [
        "for each (key, position) in sorted data: grow the segment while one line fits within error ε",
        "when no line fits: close (firstKey, slope) and start a new segment at the previous point",
        "query q: binary search the segment first keys to find the segment covering q",
        "predict p ← round(intercept + slope × q), clamped to [0, n-1]",
        "set the search window [p-ε-1, p+ε+1]",
        "binary search the window for q",
        "done: return the index if found, otherwise report q absent",
    ],
    education: {
        intuition:
            "A sorted array is a monotone staircase of points: key on the x-axis, position on the y-axis. A straight line can follow a surprisingly long stretch of that staircase within a few positions of error. Store one line per stretch, find the right line for a query, and the exact position must be within epsilon of the line's guess. Only that small window needs a real binary search.",
        invariants: [
            "Segments cover the array in order and each segment's line is within epsilon of every position it covers.",
            "The chosen segment is the last one whose first key is at most the query.",
            "For a stored key, the true index always lies inside the searched window.",
        ],
        correctness:
            "The construction only accepts a point while the slope interval consistent with the error bound is non-empty, so every stored point satisfies |line(key) - position| <= epsilon. A query key between two stored keys has its insertion position between their positions, so it is within epsilon + 1 of the prediction. The window is therefore guaranteed to contain the answer if it exists, and the final binary search is exact.",
        complexityRationale:
            "The streaming construction touches each key once, O(n). Query time is a binary search over S segment first keys plus a binary search over a window of size 2*epsilon + 3, O(log S + log epsilon). Only the segment table is stored, and on smooth distributions S is much smaller than n.",
        uses: [
            "Learned index structures inside database storage engines",
            "Fast predecessor and lookup queries in read-only sorted files",
            "Approximate rank estimation in analytics workloads",
        ],
        references: [
            "P. Ferragina and G. Vinciguerra, The PGM-index: a fully-dynamic compressed learned index with provable worst-case bounds, PVLDB 2020",
            "T. Kraska et al., The Case for Learned Index Structures, SIGMOD 2018",
        ],
        workedExample:
            "On [0, 10, 20, ..., 90] with epsilon 1, one line of slope 0.1 fits every point exactly, so S = 1 and a query for 45 predicts position 4-5 and searches only [3..6].",
    },
};

export default module;
