/**
 * kriging-interpolation.ts – Ordinary kriging
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Predicts values at unsampled locations from nearby measurements. Ordinary
 * kriging assumes a constant but unknown mean and models spatial correlation
 * with a semivariogram gamma(h). For each query it solves one small linear
 * system for weights that sum to one and minimize the prediction variance.
 * The extra Lagrange row enforces the unit-sum constraint, which is exactly
 * what makes ordinary kriging unbiased for an unknown constant mean.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(queries * samples^3) with a dense solve per query
 *   Space: O(samples^2) for the system
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Sample points are GREEN (sorted) and labeled with their values.
 *   - The current query is YELLOW (active); finished queries are BLUE.
 *   - Edges from the query to samples carry semivariances, then weights.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The weights of every query sum to one.
 *   - A query placed on a sample reproduces that sample exactly.
 *   - A constant sample field predicts the same constant everywhere.
 */
import type { AlgorithmModule, MetaValue, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];
type Sample = { point: Pt; value: number };

const DEFAULT_SAMPLES: Sample[] = [
    { point: [1, 1], value: 2 },
    { point: [4, 1], value: 3 },
    { point: [2, 4], value: 5 },
    { point: [5, 4], value: 4 },
    { point: [3, 2.5], value: 3.5 },
];
const DEFAULT_QUERIES: Pt[] = [
    [2, 2],
    [4, 3],
    [1, 4],
];

/** Exponential semivariogram: zero at zero lag, rising toward the sill. */
function semivariance(a: Pt, b: Pt, range: number, sill: number): number {
    const h = Math.hypot(a[0] - b[0], a[1] - b[1]);
    return sill * (1 - Math.exp(-h / range));
}

/** Solve a dense square system with Gauss-Jordan elimination and partial pivoting. */
function solveLinear(matrix: number[][], rhs: number[]): number[] | null {
    const n = rhs.length;
    const a = matrix.map((row, i) => [...row, rhs[i] ?? 0]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let r = col + 1; r < n; r += 1) {
            if (Math.abs(a[r]?.[col] ?? 0) > Math.abs(a[pivot]?.[col] ?? 0)) pivot = r;
        }
        if (Math.abs(a[pivot]?.[col] ?? 0) < 1e-12) return null;
        const tmp = a[col] as number[];
        a[col] = a[pivot] as number[];
        a[pivot] = tmp;
        const pv = a[col]?.[col] ?? 1;
        for (let c = col; c <= n; c += 1) (a[col] as number[])[c] = (a[col]?.[c] ?? 0) / pv;
        for (let r = 0; r < n; r += 1) {
            if (r === col) continue;
            const factor = a[r]?.[col] ?? 0;
            if (Math.abs(factor) < 1e-15) continue;
            for (let c = col; c <= n; c += 1) {
                (a[r] as number[])[c] = (a[r]?.[c] ?? 0) - factor * (a[col]?.[c] ?? 0);
            }
        }
    }
    return a.map((row) => row[n] ?? 0);
}

function node(id: string, p: Pt, state: VisualEntity["state"], label: string, metadata: Record<string, number | string | boolean> = {}): VisualEntity {
    return {
        id,
        type: "node" as const,
        label,
        value: [p[0], p[1]],
        state,
        x: p[0] * 45,
        y: p[1] * 45,
        width: 0,
        height: 0,
        metadata,
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { samples?: Sample[]; queries?: Pt[]; range?: number; sill?: number } | null) ?? {};
    const samples = task.samples ?? DEFAULT_SAMPLES;
    const queries = task.queries ?? DEFAULT_QUERIES;
    const range = typeof task.range === "number" && task.range > 0 ? task.range : 2.5;
    const sill = typeof task.sill === "number" && task.sill > 0 ? task.sill : 1;

    const queryStates: Array<"unvisited" | "active" | "visited"> = queries.map(() => "unvisited");
    const queryValues: Array<string> = queries.map(() => "?");
    const edgeLabels = new Map<string, string>();
    const weightsByQuery: number[][] = [];
    const predictions: number[] = [];
    let step = 0;

    const snapshot = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = samples.map((s, j) => node(`s-${j}`, s.point, "sorted", String(s.value), { index: j }));
        queries.forEach((q, i) => {
            entities.push(
                node(`q-${i}`, q, queryStates[i] === "active" ? "active" : queryStates[i] === "visited" ? "visited" : "unvisited", queryValues[i] ?? "?", { index: i }),
            );
        });
        const edges = [...edgeLabels.entries()].map(([id, label]) => {
            const [query, sample] = id.split(":").map(Number) as [number, number];
            return {
                id: `edge-${query}-${sample}`,
                sourceId: `q-${query}`,
                targetId: `s-${sample}`,
                label,
                state: (queryStates[query] === "active" ? "comparing" : "path") as VisualFrame["edges"][number]["state"],
                directed: false,
            };
        });
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "point",
            meta: { samples: samples.length, queries: queries.length, range, sill, ...meta },
        };
    };

    yield snapshot("Start from sample points with known values.", 0);

    for (let qi = 0; qi < queries.length; qi += 1) {
        const query = queries[qi] as Pt;
        queryStates[qi] = "active";
        yield snapshot(`Query ${qi} at (${query[0]}, ${query[1]}).`, 1, { query: qi });

        const gamma0 = samples.map((s) => semivariance(s.point, query, range, sill));
        samples.forEach((_, j) => {
            edgeLabels.set(`${qi}:${j}`, gamma0[j]!.toFixed(3));
        });
        yield snapshot(`Compute the query-to-sample semivariances.`, 2, {
            query: qi,
            gamma0: gamma0.map((g) => Number(g.toFixed(6))),
        });

        const n = samples.length;
        const matrix: number[][] = Array.from({ length: n + 1 }, () => Array.from({ length: n + 1 }, () => 0));
        const rhs: number[] = Array.from({ length: n + 1 }, () => 0);
        for (let i = 0; i < n; i += 1) {
            for (let j = 0; j < n; j += 1) {
                (matrix[i] as number[])[j] = semivariance((samples[i] as Sample).point, (samples[j] as Sample).point, range, sill);
            }
            (matrix[i] as number[])[n] = 1;
            (matrix[n] as number[])[i] = 1;
            rhs[i] = gamma0[i] ?? 0;
        }
        rhs[n] = 1;
        yield snapshot("Assemble the kriging system with a Lagrange row.", 3, {
            query: qi,
            matrix: matrix.map((row) => row.map((v) => Number(v.toFixed(6)))),
            rhs: rhs.map((v) => Number(v.toFixed(6))),
        });

        const solution = solveLinear(matrix, rhs) ?? Array.from({ length: n + 1 }, () => 0);
        const weights = solution.slice(0, n);
        const mu = solution[n] ?? 0;
        weights.forEach((w, j) => edgeLabels.set(`${qi}:${j}`, w.toFixed(3)));
        weightsByQuery.push(weights);
        yield snapshot("Solve for the sample weights and the Lagrange multiplier.", 4, {
            query: qi,
            weights: weights.map((w) => Number(w.toFixed(6))),
            mu: Number(mu.toFixed(6)),
        });

        const prediction = weights.reduce((sum, w, j) => sum + w * ((samples[j] as Sample).value), 0);
        const variance = Math.max(0, weights.reduce((sum, w, j) => sum + w * (gamma0[j] ?? 0), 0) + mu);
        predictions.push(prediction);
        queryValues[qi] = prediction.toFixed(2);
        queryStates[qi] = "visited";
        yield snapshot(`Predict ${prediction.toFixed(3)} at query ${qi}.`, 5, {
            query: qi,
            prediction: Number(prediction.toFixed(6)),
            variance: Number(variance.toFixed(6)),
        });
    }

    yield snapshot("Done: predictions honor the spatial correlation.", 6, {
        predictions: predictions.map((v) => Number(v.toFixed(6))),
        weights: weightsByQuery.map((row) => row.map((w) => Number(w.toFixed(6)))),
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Nearby measurements matter more than distant ones, and the semivariogram says how fast that trust decays with distance. Ordinary kriging searches for the weighted average that is unbiased no matter what the unknown overall level is, and among all such averages it picks the one with the smallest expected squared error. The weights come from one linear system that mixes sample-to-sample and sample-to-query correlations.",
        invariants: [
            "The weights of every query sum to one because of the Lagrange row.",
            "The semivariogram is zero at zero distance and increases toward the sill.",
            "The kriging variance is nonnegative for a valid semivariogram model.",
        ],
        correctness:
            "Minimizing the prediction variance subject to the unit-sum constraint gives the Lagrangian, whose stationarity conditions are exactly the kriging system. The unit-sum constraint makes the error a weighted average of zero-mean deviations, so the estimator is unbiased for any constant mean. At a sample location the semivariance vector equals the corresponding matrix column, so the sample's own weight is one and the prediction reproduces its value exactly. For a constant field every weighted average with unit sum equals that constant.",
        complexityRationale:
            "Each query builds an (n+1) x (n+1) matrix from the n samples and solves it with a dense elimination in O(n^3) time. Across q queries that is O(q n^3), and the system needs O(n^2) space.",
        uses: [
            "Interpolating soil, temperature, and pollution from sparse sensors",
            "Estimating ore grades and reservoir properties in geostatistics",
            "Filling gaps in spatial data while reporting uncertainty",
        ],
        references: [
            "Matheron, Principles of Geostatistics, Economic Geology (1963)",
            "Cressie, Statistics for Spatial Data, Wiley (1993)",
            "Krige, A Statistical Approach to Some Mine Valuation Problems, Journal of the Chemical, Metallurgical and Mining Society (1951)",
        ],
        workedExample:
            "With two samples of values 2 and 4 at equal distance from a query, symmetry gives equal weights 0.5 and 0.5, so the prediction is 3. Moving the query next to the first sample raises its weight and pulls the prediction toward 2, while the Lagrange row keeps the two weights summing to one.",
    },
    id: "kriging-interpolation",
    name: "Ordinary Kriging",
    category: "geometry",
    complexity: { time: "O(queries * samples^3)", space: "O(samples^2)" },
    defaultInput: { samples: DEFAULT_SAMPLES, queries: DEFAULT_QUERIES, range: 2.5, sill: 1 },
    visualType: "point",
    run,
    pseudocode: [
        "start from sample points with known values",
        "for each query point",
        "compute semivariances between the query and every sample",
        "assemble the kriging system with a Lagrange row",
        "solve for the sample weights and the Lagrange multiplier",
        "predict as the weight-summed sample value",
        "done: predictions honor the spatial correlation",
    ],
};

export default module;
