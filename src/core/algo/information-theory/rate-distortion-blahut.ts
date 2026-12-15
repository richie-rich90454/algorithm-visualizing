/**
 * rate-distortion-blahut.ts - Rate-Distortion Function by Blahut's Algorithm
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The rate-distortion function R(D) is the fewest bits per source symbol a
 * code needs to reproduce the source with average distortion at most D. It is
 * the minimum of the mutual information I(X; Y) over all test channels
 * q(y | x) whose expected distortion is D. Blahut's algorithm alternates the
 * two halves of that minimization for a fixed Lagrange multiplier s:
 *
 *   q_j        = sum_i p_i q(j | i)
 *   A_i        = sum_j q_j exp(s d(i, j))
 *   q(j | i)  <- q_j exp(s d(i, j)) / A_i
 *
 * After enough iterations the channel sits at a point (D, R) on the curve,
 * with D the expected distortion and R the mutual information.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T · n · m) for T iterations over n inputs and m outputs
 *   Space: O(n · m) for the test channel
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Grid rows are source symbols, columns are reproduction symbols; each
 *     cell shows q(j | i).
 *   - The last row shows the marginal q_j.
 *   - The row being updated is YELLOW (comparing); converged rows are GREEN.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    source?: unknown;
    distortion?: unknown;
    slope?: unknown;
    iterations?: unknown;
}

const DEFAULT_SOURCE = [0.5, 0.5];
const DEFAULT_DISTORTION = [
    [0, 1],
    [1, 0],
];

function normalize(input: unknown): { source: number[]; distortion: number[][]; slope: number; iterations: number } {
    const task = (input as Task | null) ?? {};
    const source = Array.isArray(task.source)
        ? (task.source as unknown[]).map(Number).filter((value) => Number.isFinite(value) && value >= 0)
        : [...DEFAULT_SOURCE];
    const cleanedSource = source.length > 0 ? source.slice(0, 6) : [...DEFAULT_SOURCE];
    const total = cleanedSource.reduce((sum, value) => sum + value, 0) || 1;
    const normalizedSource = cleanedSource.map((value) => value / total);
    const n = normalizedSource.length;
    const rawDistortion = Array.isArray(task.distortion) ? task.distortion : DEFAULT_DISTORTION;
    const distortion: number[][] = [];
    for (let i = 0; i < n; i += 1) {
        const row = Array.isArray(rawDistortion[i]) ? (rawDistortion[i] as unknown[]) : [];
        const values = row.map(Number).filter((value) => Number.isFinite(value) && value >= 0);
        distortion.push(values.length > 0 ? values : new Array<number>(n).fill(i === 0 ? 0 : 1));
    }
    const m = Math.max(...distortion.map((row) => row.length));
    for (const row of distortion) while (row.length < m) row.push(row[0] ?? 0);
    const slope = Number.isFinite(Number(task.slope)) ? Number(task.slope) : -1;
    const iterations = Number.isFinite(Number(task.iterations)) ? Math.round(Math.max(1, Math.min(60, Number(task.iterations)))) : 25;
    return { source: normalizedSource, distortion, slope, iterations };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { source, distortion, slope, iterations } = normalize(input);
    const n = source.length;
    const m = distortion[0]!.length;
    const q: number[][] = Array.from({ length: n }, () => new Array<number>(m).fill(1 / m));
    const qj = new Array<number>(m).fill(0);
    const a = new Array<number>(n).fill(0);
    let iteration = 0;
    let current = -1;
    let distortionValue = 0;
    let rate = 0;
    let step = 0;

    const factor = (i: number, j: number): number => Math.exp(Math.max(-50, Math.min(50, slope * (distortion[i]?.[j] ?? 0))));

    const frame = (description: string, line: number, extra: Record<string, MetaValue> = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let row = 0; row < n + 1; row += 1) {
            for (let col = 0; col < m; col += 1) {
                const marginal = row === n;
                const value = marginal ? qj[col]! : q[row]![col]!;
                const state: EntityState = marginal ? "highlight" : row === current ? "comparing" : iteration > 0 ? "sorted" : "idle";
                entities.push({
                    id: `q-${row}-${col}`,
                    type: "cell",
                    label: value.toFixed(4),
                    value,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col, marginal },
                });
            }
        }
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                source: [...source],
                slope,
                iteration,
                q: q.map((row) => [...row]),
                qj: [...qj],
                a: [...a],
                distortion: Number(distortionValue.toFixed(9)),
                rate: Number(rate.toFixed(9)),
                ...extra,
            },
        };
    };

    yield frame(`Read ${n} input symbol(s), ${m} reproduction symbol(s), and slope s = ${slope}.`, 0);

    for (const row of q) row.fill(1 / m);
    yield frame("Initialize the test channel uniformly: q(j | i) = 1/m.", 1);

    for (iteration = 1; iteration <= iterations; iteration += 1) {
        current = -1;
        yield frame(`Iteration ${iteration} of ${iterations}.`, 2);

        qj.fill(0);
        for (let i = 0; i < n; i += 1) {
            for (let j = 0; j < m; j += 1) qj[j] = (qj[j] ?? 0) + (source[i] ?? 0) * (q[i]![j] ?? 0);
        }
        yield frame(`Marginals q_j = {${qj.map((value) => value.toFixed(4)).join(", ")}}.`, 3);

        for (let i = 0; i < n; i += 1) {
            current = i;
            a[i] = qj.reduce((sum, marginal, j) => sum + marginal * factor(i, j), 0);
            yield frame(`A_${i} = sum over j of q_j exp(s d(${i},j)) = ${a[i]!.toFixed(6)}.`, 4);

            for (let j = 0; j < m; j += 1) {
                q[i]![j] = ((qj[j] ?? 0) * factor(i, j)) / (a[i] || 1);
            }
            yield frame(`Rescale row ${i} as q_j exp(s d(${i},j)) / A_${i}.`, 5);
        }
        current = -1;
    }

    qj.fill(0);
    for (let i = 0; i < n; i += 1) {
        for (let j = 0; j < m; j += 1) qj[j] = (qj[j] ?? 0) + (source[i] ?? 0) * (q[i]![j] ?? 0);
    }

    distortionValue = 0;
    for (let i = 0; i < n; i += 1) {
        for (let j = 0; j < m; j += 1) distortionValue += (source[i] ?? 0) * (q[i]![j] ?? 0) * (distortion[i]?.[j] ?? 0);
    }
    yield frame(`Expected distortion D = sum p_i q(j|i) d(i,j) = ${distortionValue.toFixed(6)}.`, 6);

    rate = 0;
    for (let i = 0; i < n; i += 1) {
        for (let j = 0; j < m; j += 1) {
            const value = q[i]![j] ?? 0;
            const marginal = qj[j] ?? 0;
            if (value > 0 && marginal > 0) rate += (source[i] ?? 0) * value * Math.log2(value / marginal);
        }
    }
    yield frame(`Mutual information R = sum p_i q(j|i) log2(q(j|i) / q_j) = ${rate.toFixed(6)} bits.`, 7);

    yield frame(`Done: the point (D, R) = (${distortionValue.toFixed(4)}, ${rate.toFixed(4)}) lies on the rate-distortion curve.`, 8);
}

const module: AlgorithmModule = {
    id: "rate-distortion-blahut",
    name: "Rate-Distortion Function (Blahut)",
    category: "information-theory",
    complexity: { time: "O(T·n·m)", space: "O(n·m)" },
    defaultInput: { source: [...DEFAULT_SOURCE], distortion: DEFAULT_DISTORTION.map((row) => [...row]), slope: -1, iterations: 25 },
    visualType: "grid",
    run,
    pseudocode: [
        "read the source distribution p, the distortion matrix d, and the slope s",
        "initialize the test channel q(j | i) <- 1/m",
        "repeat for a fixed number of iterations",
        "  q_j <- sum over i of p_i q(j | i)",
        "  A_i <- sum over j of q_j exp(s d(i, j))",
        "  q(j | i) <- q_j exp(s d(i, j)) / A_i",
        "D <- sum over i, j of p_i q(j | i) d(i, j)",
        "R <- sum over i, j of p_i q(j | i) log2(q(j | i) / q_j)",
        "done: report the point (D, R) on the curve",
    ],
    education: {
        intuition:
            "Compression trades fidelity for bits: allow more distortion and fewer bits suffice. The curve of best trade-offs is the lower boundary of mutual information subject to a distortion budget. Blahut's trick is to fix the slope of that boundary, which turns the constrained problem into an unconstrained minimization over channels, and the minimizer has the closed-form update shown above. Sweeping the slope traces the whole curve.",
        invariants: [
            "Every row of q is a probability distribution summing to one.",
            "The marginals q_j sum to one.",
            "For the binary symmetric source with Hamming distortion, R equals 1 - H_b(D).",
            "The slope of the curve at the reported point satisfies dR/dD = -s.",
        ],
        correctness:
            "For a fixed s, the Lagrangian is I(q) - s D(q). Its stationary conditions give q(j|i) proportional to b_j exp(s d(i,j)), and substituting the marginal yields the iterative map. The map is the Blahut-Arimoto fixed-point iteration, which decreases the Lagrangian at every step and converges to its global minimum because mutual information is convex in q for fixed marginals. At the fixed point the reported (D, R) is the point of the curve whose tangent slope is s, so the curve is recovered by sweeping s.",
        complexityRationale:
            "Each iteration recomputes the m marginals from n rows, evaluates n row sums of m terms, and rescales n·m entries, all O(n·m). Doing this T times is O(T·n·m). The channel matrix of n·m reals is the only stored state.",
        uses: [
            "Designing quantizers and lossy codecs",
            "Setting bitrate targets for video and audio",
            "Teaching the trade-off between compression and fidelity",
            "Analyzing the information limits of sensor data",
        ],
        references: [
            "T. M. Cover and J. A. Thomas, Elements of Information Theory, Chapter 10",
            "R. E. Blahut, Computation of Channel Capacity and Rate-Distortion Functions, IEEE Transactions on Information Theory 18 (1972)",
            "S. Arimoto, An Algorithm for Computing the Capacity of Arbitrary Discrete Memoryless Channels, IEEE Transactions on Information Theory 18 (1972)",
        ],
        workedExample:
            "For a fair coin source with Hamming distortion and slope -1, the channel starts uniform, so D = 0.25 and R = 0. After a few iterations the channel prefers the matching output, D drops below 0.25, and R rises. The final point satisfies R = 1 - H_b(D), for instance D = 0.1 gives R = 1 - 0.469 = 0.531 bits.",
    },
};

export default module;
