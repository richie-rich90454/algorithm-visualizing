/**
 * imai-iri-polyline-simplification.ts - Imai-Iri Polyline Simplification
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A polyline with n points is approximated by a shorter chain of segments.
 * A segment from point i to point j is allowed when every point i..j lies
 * within a tolerance of the line through p_i and p_j. The DP finds the fewest
 * segments:
 *
 *   dp[0] = 0
 *   dp[j] = min over i < j with allowed(i, j) of dp[i] + 1
 *
 * This is the exact version of the greedy Douglas-Peucker idea: it minimizes
 * the segment count instead of accepting whatever the recursion produces.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^3)
 *   Space: O(n^2) for the displayed error matrix, O(n) for the DP alone
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows 0..n-2 are start points and columns are end points; each cell shows
 *     the maximum deviation of points i..j from the line p_i p_j.
 *   - The last row holds dp values.
 *   - The current pair is YELLOW (comparing), a valid predecessor is PURPLE
 *     (active), and improved dp entries are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every segment with j = i+1 is trivially valid, so a solution exists.
 *   - dp is nondecreasing in the number of points in the best case, but some
 *     endpoints can be unreachable when no valid segment ends there.
 *   - Reconstructing from dp follows the recorded best start of each endpoint.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface SimplificationInput {
    points: number[][];
    tolerance: number;
}

const DEFAULT_POINTS = [
    [0, 0],
    [1, 2],
    [2, 1],
    [3, 3],
    [4, 2],
    [5, 4],
    [6, 3],
];
const DEFAULT_TOLERANCE = 0.8;

/** Perpendicular distance from p to the infinite line through a and b. */
function pointLineDistance(p: number[], a: number[], b: number[]): number {
    const px = p[0] ?? 0;
    const py = p[1] ?? 0;
    const ax = a[0] ?? 0;
    const ay = a[1] ?? 0;
    const bx = b[0] ?? 0;
    const by = b[1] ?? 0;
    const dx = bx - ax;
    const dy = by - ay;
    const length = Math.hypot(dx, dy);
    if (length === 0) return Math.hypot(px - ax, py - ay);
    return Math.abs(dy * (px - ax) - dx * (py - ay)) / length;
}

/** Largest deviation of points i..j from the chord p_i p_j. */
function segmentError(points: number[][], i: number, j: number): number {
    const a = points[i] ?? [0, 0];
    const b = points[j] ?? [0, 0];
    let worst = 0;
    for (let k = i; k <= j; k += 1) {
        worst = Math.max(worst, pointLineDistance(points[k] ?? [0, 0], a, b));
    }
    return worst;
}

function makeCells(
    labels: string[][],
    values: number[][],
    states: Map<string, EntityState>,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < labels.length; row += 1) {
        const rowLabels = labels[row];
        if (!rowLabels) continue;
        for (let col = 0; col < rowLabels.length; col += 1) {
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: rowLabels[col] ?? ".",
                value: values[row]?.[col] ?? 0,
                state: states.get(`${row},${col}`) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        }
    }
    return cells;
}

/**
 * The polyline simplification generator.
 *
 * @param input `{ points, tolerance }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Partial<SimplificationInput> | null) ?? {};
    const points = (Array.isArray(task.points) ? task.points : DEFAULT_POINTS).slice(0, 40);
    const tolerance = task.tolerance ?? DEFAULT_TOLERANCE;
    const n = points.length;

    const error: number[][] = Array.from({ length: n }, () =>
        new Array<number>(n).fill(Number.NaN),
    );
    const dp = new Array<number>(n).fill(Number.POSITIVE_INFINITY);
    dp[0] = 0;
    const bestStart = new Array<number>(n).fill(-1);

    let step = 0;

    const frame = (
        line: number,
        states: Map<string, EntityState>,
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const labels: string[][] = [];
        const values: number[][] = [];
        for (let i = 0; i < n - 1; i += 1) {
            const rowLabels: string[] = [];
            const rowValues: number[] = [];
            for (let j = 0; j < n; j += 1) {
                const e = error[i]?.[j];
                if (j <= i || e === undefined || !Number.isFinite(e)) {
                    rowLabels.push(".");
                    rowValues.push(0);
                } else {
                    rowLabels.push(e.toFixed(1));
                    rowValues.push(e);
                }
            }
            labels.push(rowLabels);
            values.push(rowValues);
        }
        labels.push(dp.map((v) => (Number.isFinite(v) ? String(v) : ".")));
        values.push(dp.map((v) => (Number.isFinite(v) ? v : 0)));
        return {
            stepNumber: step++,
            entities: makeCells(labels, values, states),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta,
        };
    };

    yield frame(
        0,
        new Map([[`${n - 1},0`, "comparing"]]),
        `dp[0] = 0; every later endpoint starts unreachable. Tolerance ${tolerance}.`,
        { tolerance },
    );

    for (let j = 1; j < n; j += 1) {
        yield frame(
            1,
            new Map([[`${n - 1},${j}`, "active"]]),
            `Endpoint ${j}: find the best start for the last segment.`,
            { end: j },
        );
        yield frame(2, new Map([[`0,${j}`, "active"]]), `Try every start i from 0 to ${j - 1}.`, {
            end: j,
        });

        for (let i = 0; i < j; i += 1) {
            const deviation = segmentError(points, i, j);
            error[i]![j] = deviation;
            yield frame(
                3,
                new Map([[`${i},${j}`, "comparing"]]),
                `Segment ${i}-${j}: the largest deviation is ${deviation.toFixed(3)}.`,
                { start: i, end: j, error: deviation },
            );

            const allowed = deviation <= tolerance;
            const reachable = Number.isFinite(dp[i]);
            yield frame(
                4,
                new Map([[`${i},${j}`, allowed ? "sorted" : "error"]]),
                allowed
                    ? `Deviation ${deviation.toFixed(3)} <= ${tolerance}: the segment is allowed${reachable ? "" : ", but dp[" + i + "] is unreachable"}.`
                    : `Deviation ${deviation.toFixed(3)} > ${tolerance}: the segment is rejected.`,
                { start: i, end: j, error: deviation, allowed },
            );

            if (!allowed || !reachable) continue;
            const candidate = dp[i] + 1;
            const better = candidate < dp[j];
            if (better) {
                dp[j] = candidate;
                bestStart[j] = i;
            }
            yield frame(
                5,
                new Map([
                    [`${i},${j}`, "active"],
                    [`${n - 1},${j}`, better ? "sorted" : "highlight"],
                ]),
                `dp[${i}] + 1 = ${candidate}${better ? `, a new best for endpoint ${j}` : ", no improvement"}.`,
                { start: i, end: j, candidate },
            );
        }
    }

    const answer = dp[n - 1] ?? Number.POSITIVE_INFINITY;
    yield frame(
        5,
        new Map([[`${n - 1},${n - 1}`, "sorted"]]),
        `The fewest segments is dp[${n - 1}] = ${answer}.`,
        { answer },
    );

    const chosen: number[] = [];
    let cursor = n - 1;
    while (cursor > 0) {
        chosen.push(cursor);
        cursor = bestStart[cursor] ?? 0;
    }
    chosen.push(0);
    chosen.reverse();

    for (let index = 1; index < chosen.length; index += 1) {
        const start = chosen[index - 1] ?? 0;
        const end = chosen[index] ?? 0;
        yield frame(
            6,
            new Map([
                [`${start},${end}`, "sorted"],
                [`${n - 1},${end}`, "sorted"],
            ]),
            `Rebuild: segment ${start}-${end} ends the optimal cover of the first ${end + 1} points.`,
            { start, end },
        );
    }

    yield frame(
        7,
        new Map([[`${n - 1},${n - 1}`, "sorted"]]),
        `Done: ${answer} segments cover the polyline within ${tolerance}.`,
        { answer, breakpoints: chosen },
    );
}

/** The Imai-Iri simplification module, registered with the engine. */
const module: AlgorithmModule = {
    id: "imai-iri-polyline-simplification",
    name: "Imai-Iri Polyline Simplification",
    category: "dynamic-programming",
    complexity: { time: "O(n^3)", space: "O(n^2)" },
    defaultInput: { points: DEFAULT_POINTS, tolerance: DEFAULT_TOLERANCE },
    visualType: "grid",
    run,
    pseudocode: [
        "set dp[0] <- 0 and dp[j] <- infinity for j > 0",
        "for end j <- 1 to n-1:",
        "  for start i <- 0 to j-1:",
        "    error <- maximum distance of points i..j from the line p_i p_j",
        "    if error <= tolerance and dp[i] is finite: dp[j] <- min(dp[j], dp[i] + 1)",
        "answer <- dp[n-1]",
        "rebuild the segments by following the best start of each endpoint",
        "done: answer is the minimum number of segments",
    ],
    education: {
        intuition:
            "A segment is judged only by its two endpoints, so once a segment is acceptable the cheapest cover ending at j is one more segment than the cheapest cover ending at i. Trying every possible start and keeping the best score solves the whole chain.",
        invariants: [
            "dp[j] is the fewest segments covering points 0..j with the last segment ending at j.",
            "bestStart[j] is a start that attains dp[j].",
            "A pair (i, j) is used only when its maximum deviation is within tolerance.",
        ],
        correctness:
            "Take an optimal cover of points 0..j. Its last segment starts at some i and is valid, and the part before it covers points 0..i. By induction that part costs at least dp[i], so the cover costs at least dp[i]+1. The DP tries that i, hence it never misses the optimum, and every value it records comes from a real cover.",
        complexityRationale:
            "There are O(n^2) endpoint pairs and each deviation check scans O(n) points, so the time is O(n^3). The error matrix takes O(n^2) space; the DP by itself is O(n).",
        uses: [
            "Map generalization and cartographic line simplification",
            "Compressing GPS traces and sensor paths",
            "Shape matching and CAD curve approximation",
        ],
        references: [
            "Imai and Iri, Polygonal approximations of a curve (1986)",
            "Douglas and Peucker, Algorithms for the reduction of the number of points required to represent a digitized line (1973)",
            "Ramer, An iterative procedure for the polygonal approximation of plane curves (1972)",
        ],
        workedExample:
            "For the seven sample points with tolerance 0.8, the DP needs 4 segments: 0-1, 1-2, 2-5, and 5-6. Endpoint 4 is unreachable on its own, yet point 4 is still covered inside the 2-5 segment.",
    },
};

export default module;
