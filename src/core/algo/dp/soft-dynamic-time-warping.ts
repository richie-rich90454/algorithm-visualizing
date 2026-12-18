/**
 * soft-dynamic-time-warping.ts - Soft-DTW
 *
 * A differentiable relaxation of dynamic time warping. Hard DTW takes a
 * minimum over the three predecessor cells; soft-DTW replaces that minimum
 * with a temperature-scaled soft minimum (log-sum-exp). The result is a smooth
 * alignment cost that can be differentiated with respect to the input series,
 * which is what makes it usable as a training loss.
 *
 * Time O(n*m), Space O(n*m) for the table.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Input = { seriesA?: number[]; seriesB?: number[]; gamma?: number };

/** Stable soft minimum: -gamma * ln(sum exp(-x / gamma)). */
function softmin(values: number[], gamma: number): number {
    let best = Infinity;
    for (const value of values) {
        if (value < best) best = value;
    }
    if (!Number.isFinite(best)) return Infinity;
    let sum = 0;
    for (const value of values) {
        if (Number.isFinite(value)) sum += Math.exp(-(value - best) / gamma);
    }
    return best - gamma * Math.log(sum);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const a = (Array.isArray(task.seriesA) ? task.seriesA : [1, 3, 4, 2]).slice(0, 40);
    const b = (Array.isArray(task.seriesB) ? task.seriesB : [1, 2, 4, 3]).slice(0, 40);
    const gamma = typeof task.gamma === "number" && task.gamma > 0 ? task.gamma : 0.5;
    const n = a.length;
    const m = b.length;

    const D: number[][] = Array.from({ length: n + 1 }, () =>
        new Array<number>(m + 1).fill(Infinity),
    );
    D[0][0] = 0;
    let step = 0;

    const entities = (states: Map<string, EntityState>): VisualEntity[] => {
        const out: VisualEntity[] = [];
        for (let i = 0; i <= n; i += 1) {
            for (let j = 0; j <= m; j += 1) {
                const value = D[i]?.[j] ?? Infinity;
                out.push({
                    id: `cell-${i}-${j}`,
                    type: "cell" as const,
                    label: Number.isFinite(value) ? value.toFixed(2) : "inf",
                    value: Number.isFinite(value) ? value : -1,
                    state: states.get(`${i},${j}`) ?? "idle",
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: i, col: j },
                });
            }
        }
        return out;
    };

    const frame = (
        line: number,
        description: string,
        states: Map<string, EntityState> = new Map(),
        extra: Record<string, number> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: entities(states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { rows: n + 1, cols: m + 1, gamma, ...extra },
    });

    yield frame(0, `Soft-DTW between series of length ${n} and ${m} with gamma ${gamma}.`);

    if (n === 0 || m === 0) {
        yield frame(
            5,
            "An empty series aligns with nothing, so the soft alignment cost is 0.",
            new Map(),
            {
                cost: 0,
            },
        );
        return;
    }

    yield frame(
        1,
        "Boundary cells stay infinite except D[0][0], so every alignment starts at (1,1).",
        new Map<string, EntityState>([
            ["0,0", "highlight"],
            ["0,1", "unvisited"],
            ["1,0", "unvisited"],
        ]),
    );

    yield frame(
        4,
        "Each transition is a soft minimum: -gamma * ln of the sum of exponentiated predecessor scores.",
        new Map<string, EntityState>([["1,1", "comparing"]]),
    );

    for (let i = 1; i <= n; i += 1) {
        for (let j = 1; j <= m; j += 1) {
            const cost = ((a[i - 1] ?? 0) - (b[j - 1] ?? 0)) ** 2;
            const predecessorStates = new Map<string, EntityState>([
                [`${i},${j}`, "comparing"],
                [`${i - 1},${j}`, "active"],
                [`${i},${j - 1}`, "active"],
                [`${i - 1},${j - 1}`, "active"],
            ]);
            yield frame(
                2,
                `Cell (${i}, ${j}): cost ${cost.toFixed(2)}; gather the three predecessors.`,
                predecessorStates,
                { i, j, cost },
            );
            const candidates = [
                D[i - 1]?.[j] ?? Infinity,
                D[i]?.[j - 1] ?? Infinity,
                D[i - 1]?.[j - 1] ?? Infinity,
            ];
            const value = cost + softmin(candidates, gamma);
            const row = D[i];
            if (row) row[j] = value;
            yield frame(
                3,
                `D[${i}][${j}] = ${cost.toFixed(2)} + softmin = ${value.toFixed(3)}.`,
                new Map<string, EntityState>([[`${i},${j}`, "sorted"]]),
                { i, j, value },
            );
        }
    }

    yield frame(
        5,
        `Soft alignment cost D[${n}][${m}] = ${(D[n]?.[m] ?? 0).toFixed(3)}.`,
        new Map<string, EntityState>([[`${n},${m}`, "sorted"]]),
        { cost: D[n]?.[m] ?? 0 },
    );
}

const module: AlgorithmModule = {
    id: "soft-dynamic-time-warping",
    name: "Soft Dynamic Time Warping",
    category: "dynamic-programming",
    complexity: { time: "O(n·m)", space: "O(n·m)" },
    defaultInput: { seriesA: [1, 3, 4, 2], seriesB: [1, 2, 4, 3], gamma: 0.5 },
    visualType: "grid",
    run,
    pseudocode: [
        "set up the cost c(i,j) = (a_i - b_j)^2 and the table D with D[0][0] <- 0",
        "mark D[i][0] and D[0][j] as infinity for i,j > 0 so alignments start at (1,1)",
        "for each cell (i,j), gather the finite predecessors D[i-1][j], D[i][j-1], D[i-1][j-1]",
        "D[i][j] <- c(i,j) + softmin_gamma of the predecessor scores",
        "softmin_gamma(x) = -gamma * ln(sum exp(-x/gamma)), computed with a stable log-sum-exp",
        "answer <- D[n][m], the smooth minimum cost over every monotone alignment",
    ],
    education: {
        intuition:
            "Dynamic time warping finds the cheapest way to align two series that may run at different speeds. Soft-DTW keeps the same alignment graph but replaces the hard minimum at each cell with a soft minimum. Instead of committing to one predecessor, it blends all of them with weights that depend on a temperature gamma, which makes the final cost a smooth function of the inputs.",
        invariants: [
            "D[i][j] is the soft minimum cost of aligning the first i entries of A with the first j entries of B.",
            "Only cells (i,j) with i,j >= 1 contribute alignment cost; the axes are forbidden except as the origin.",
            "As gamma approaches zero, softmin approaches the ordinary minimum, so soft-DTW approaches DTW.",
        ],
        correctness:
            "Every monotone alignment from (1,1) to (i,j) ends with one of three moves: from (i-1,j), (i,j-1), or (i-1,j-1). The hard recurrence partitions alignments by that last move and takes the cheapest. The soft recurrence weights each group by exp(-cost/gamma) instead of keeping only the cheapest, so by induction it equals -gamma times the log of the sum of exp(-cost/gamma) over all alignments. That is exactly the soft minimum of the alignment costs.",
        complexityRationale:
            "There are n*m interior cells and each one combines three predecessors with a constant amount of arithmetic, giving O(n*m) time. The full table is kept for display and for gradient computation, so space is O(n*m); a rolling pair of rows would reduce it to O(m).",
        uses: [
            "Training sequence models with a differentiable alignment loss",
            "Speech and gesture recognition where the two signals differ in speed",
            "Clustering time series with a smooth distance",
            "Learning from demonstrations with variable-length trajectories",
        ],
        references: [
            "Cuturi and Blondel, Soft-DTW: a Differentiable Loss Function for Time-Series, ICML 2017",
            "Sakoe and Chiba, Dynamic Programming Algorithm Optimization for Spoken Word Recognition, IEEE 1978",
        ],
        workedExample:
            "With A = 1,3,4,2 and B = 1,2,4,3 and gamma = 0.5, cell (1,1) has cost 0 and only the origin as predecessor, so D[1][1] = 0. Cell (1,2) has cost (3-2)^2 = 1 and predecessors D[0][2] = inf, D[1][1] = 0, D[0][1] = inf, so D[1][2] = 1. Interior cells blend all three predecessors with weights exp(-score/0.5). The final cell is the smooth cost of every monotone alignment, not just the best one.",
    },
};

export default module;
