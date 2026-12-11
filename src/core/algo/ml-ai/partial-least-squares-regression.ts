/**
 * partial-least-squares-regression.ts - Partial Least Squares (PLS1)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Partial least squares regresses a response y on a block X by building a few
 * latent components that maximize the covariance between X and y. The NIPALS
 * iteration alternates between a weight vector w, scores t = X w, loadings p
 * and q, and a deflation of both X and y. Unlike principal components, the
 * directions are chosen with y in view, which often helps when the predictors
 * are many and highly collinear.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(K * n * p) for K components on an n-by-p matrix
 *   Space: O(n * p) for the working residual matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the vector computed at the current stage (w, t, p, q, or y).
 *   - The final frame shows the regression coefficients per predictor.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

type Matrix = number[][];

/** Arithmetic mean of a non-empty vector. */
function mean(values: number[]): number {
    if (values.length === 0) {
        return 0;
    }
    return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/** Subtract column means from every column of a matrix. */
function centerColumns(rows: Matrix): { centered: Matrix; means: number[] } {
    const width = rows[0]?.length ?? 0;
    const means = Array.from({ length: width }, (_, column) =>
        mean(rows.map((row) => row[column] ?? 0)),
    );
    const centered = rows.map((row) => row.map((value, column) => value - (means[column] ?? 0)));
    return { centered, means };
}

/** Solve a small dense linear system with Gauss-Jordan elimination. */
function solveLinear(A: Matrix, b: number[]): number[] {
    const size = b.length;
    const augmented = A.map((row, index) => [...row, b[index] ?? 0]);
    for (let column = 0; column < size; column += 1) {
        let pivot = column;
        for (let row = column + 1; row < size; row += 1) {
            if (Math.abs(augmented[row]?.[column] ?? 0) > Math.abs(augmented[pivot]?.[column] ?? 0)) {
                pivot = row;
            }
        }
        const swap = augmented[column];
        augmented[column] = augmented[pivot] ?? [];
        augmented[pivot] = swap ?? [];
        const pivotRow = augmented[column] ?? [];
        const pivotValue = pivotRow[column] ?? 0;
        if (Math.abs(pivotValue) < 1e-12) {
            continue;
        }
        for (let row = 0; row < size; row += 1) {
            if (row === column) {
                continue;
            }
            const factor = (augmented[row]?.[column] ?? 0) / pivotValue;
            const target = augmented[row] ?? [];
            for (let col = column; col <= size; col += 1) {
                target[col] = (target[col] ?? 0) - factor * (pivotRow[col] ?? 0);
            }
        }
    }
    return Array.from({ length: size }, (_, index) => {
        const diagonal = augmented[index]?.[index] ?? 0;
        return Math.abs(diagonal) > 1e-12 ? (augmented[index]?.[size] ?? 0) / diagonal : 0;
    });
}

/** Build labeled bars for a numeric vector. */
function makeBars(values: number[], prefix: string, active = -1): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `${prefix}${index + 1}=${value.toFixed(3)}`,
        value,
        state: index === active ? ("highlight" as const) : ("idle" as const),
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, value },
    }));
}

/** Run the PLS1 NIPALS iteration. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (
        input as { X?: Matrix; y?: number[]; components?: number } | null
    ) ?? {};
    const X: Matrix = task.X ?? [
        [1, 1],
        [2, 1],
        [3, 2],
        [4, 3],
        [5, 5],
    ];
    const y: number[] = task.y ?? [1, 2, 3, 5, 8];
    const requested = typeof task.components === "number" ? Math.floor(task.components) : 2;

    const n = X.length;
    const p = X[0]?.length ?? 0;
    const maxComponents = Math.max(0, Math.min(requested, p, Math.max(0, n - 1)));

    const { centered: X0 } = centerColumns(X);
    const yMean = mean(y);
    const yCentered = y.map((value) => value - yMean);
    const totalSS = yCentered.reduce((sum, value) => sum + value * value, 0);

    let Xc: Matrix = X0.map((row) => [...row]);
    let yc: number[] = [...yCentered];

    const weights: number[][] = [];
    const loadings: number[][] = [];
    const qValues: number[] = [];
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeBars(yCentered, "r"),
        edges: [],
        description: `Centered X (${n} x ${p}) and y; building up to ${maxComponents} PLS component(s).`,
        codeLineNumber: 0,
        layout: "array",
        meta: { components: maxComponents, yMean, totalSS },
    };
    step += 1;

    for (let k = 0; k < maxComponents; k += 1) {
        yield {
            stepNumber: step,
            entities: makeBars(yc, "r"),
            edges: [],
            description: `Component ${k + 1} of ${maxComponents}: start a NIPALS iteration on the deflated matrices.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { component: k + 1, remainingSS: yc.reduce((sum, value) => sum + value * value, 0) },
        };
        step += 1;

        const w = new Array<number>(p).fill(0);
        for (let f = 0; f < p; f += 1) {
            let dot = 0;
            for (let i = 0; i < n; i += 1) {
                dot += (Xc[i]?.[f] ?? 0) * (yc[i] ?? 0);
            }
            w[f] = dot;
        }
        const wNorm = Math.sqrt(w.reduce((sum, value) => sum + value * value, 0));
        if (wNorm < 1e-12) {
            break;
        }
        for (let f = 0; f < p; f += 1) {
            w[f] = (w[f] ?? 0) / wNorm;
        }
        yield {
            stepNumber: step,
            entities: makeBars(w, "w"),
            edges: [],
            description: `Weights w = X-transpose y normalized to unit length.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { component: k + 1, w: [...w] },
        };
        step += 1;

        const t = new Array<number>(n).fill(0);
        for (let i = 0; i < n; i += 1) {
            let score = 0;
            for (let f = 0; f < p; f += 1) {
                score += (Xc[i]?.[f] ?? 0) * (w[f] ?? 0);
            }
            t[i] = score;
        }
        const tt = t.reduce((sum, value) => sum + value * value, 0);
        if (tt < 1e-12) {
            break;
        }
        yield {
            stepNumber: step,
            entities: makeBars(t, "t"),
            edges: [],
            description: `Scores t = X w with sum of squares ${tt.toFixed(4)}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { component: k + 1, t: [...t], tt },
        };
        step += 1;

        const pLoad = new Array<number>(p).fill(0);
        for (let f = 0; f < p; f += 1) {
            let dot = 0;
            for (let i = 0; i < n; i += 1) {
                dot += (Xc[i]?.[f] ?? 0) * (t[i] ?? 0);
            }
            pLoad[f] = dot / tt;
        }
        yield {
            stepNumber: step,
            entities: makeBars(pLoad, "p"),
            edges: [],
            description: `X loadings p = X-transpose t / (t-transpose t).`,
            codeLineNumber: 4,
            layout: "array",
            meta: { component: k + 1, p: [...pLoad] },
        };
        step += 1;

        let yt = 0;
        for (let i = 0; i < n; i += 1) {
            yt += (yc[i] ?? 0) * (t[i] ?? 0);
        }
        const q = yt / tt;
        yield {
            stepNumber: step,
            entities: makeBars([q], "q"),
            edges: [],
            description: `y loading q = y-transpose t / (t-transpose t) = ${q.toFixed(4)}.`,
            codeLineNumber: 5,
            layout: "array",
            meta: { component: k + 1, q },
        };
        step += 1;

        for (let i = 0; i < n; i += 1) {
            const row = Xc[i] ?? [];
            for (let f = 0; f < p; f += 1) {
                row[f] = (row[f] ?? 0) - (t[i] ?? 0) * (pLoad[f] ?? 0);
            }
            Xc[i] = row;
            yc[i] = (yc[i] ?? 0) - q * (t[i] ?? 0);
        }
        yield {
            stepNumber: step,
            entities: makeBars(yc, "r"),
            edges: [],
            description: `Deflated X and y by removing the component; residual y has sum of squares ${yc.reduce((sum, value) => sum + value * value, 0).toFixed(4)}.`,
            codeLineNumber: 6,
            layout: "array",
            meta: { component: k + 1, residualSS: yc.reduce((sum, value) => sum + value * value, 0) },
        };
        step += 1;

        weights.push([...w]);
        loadings.push([...pLoad]);
        qValues.push(q);
        yield {
            stepNumber: step,
            entities: makeBars(qValues, "q"),
            edges: [],
            description: `Stored w, p, and q for components 1 to ${k + 1}.`,
            codeLineNumber: 7,
            layout: "array",
            meta: { component: k + 1, stored: k + 1 },
        };
        step += 1;
    }

    const k = qValues.length;
    const coefficients = new Array<number>(p).fill(0);
    if (k > 0) {
        const A: Matrix = Array.from({ length: k }, (_, a) =>
            Array.from({ length: k }, (_, b) => {
                let sum = 0;
                for (let f = 0; f < p; f += 1) {
                    sum += (loadings[a]?.[f] ?? 0) * (weights[b]?.[f] ?? 0);
                }
                return sum;
            }),
        );
        const z = solveLinear(A, qValues);
        for (let f = 0; f < p; f += 1) {
            let sum = 0;
            for (let a = 0; a < k; a += 1) {
                sum += (weights[a]?.[f] ?? 0) * (z[a] ?? 0);
            }
            coefficients[f] = sum;
        }
    }

    const residualSS = yc.reduce((sum, value) => sum + value * value, 0);
    const r2 = totalSS > 0 ? Math.max(0, Math.min(1, 1 - residualSS / totalSS)) : 0;

    yield {
        stepNumber: step,
        entities: makeBars(coefficients, "b"),
        edges: [],
        description: `Done with ${k} component(s): coefficients ${coefficients.map((value) => value.toFixed(3)).join(", ")}; R-squared ${r2.toFixed(4)}.`,
        codeLineNumber: 8,
        layout: "array",
        meta: {
            components: k,
            coefficients: [...coefficients],
            r2,
            residualSS,
            totalSS,
            weights: weights.map((row) => [...row]),
            loadings: loadings.map((row) => [...row]),
            q: [...qValues],
        },
    };
}

/** The PLS1 regression module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "When predictors are collinear, ordinary least squares can be unstable. PLS looks for a few directions in X that covary strongly with y, projects the data onto them, and regresses on those scores. Each component is peeled off (deflated) before the next one is found, so later components explain what the earlier ones missed. The response guides the search, which is what separates PLS from principal components.",
        invariants: [
            "The weight vector w has unit length at every component.",
            "The scores t are orthogonal across components after deflation.",
            "After k components, X and y have been projected onto the orthogonal complement of the first k score directions.",
        ],
        correctness:
            "NIPALS computes the leading singular triplet of the cross-covariance matrix X-transpose y. Deflating by t p-transpose removes exactly the rank-one part explained by that triplet, so the next iteration finds the leading direction of the residual. Repeating K times gives the first K Krylov-like directions, and the regression coefficients W (P-transpose W)^-1 q reproduce the fitted values sum_k q_k t_k.",
        complexityRationale:
            "Each component forms X-transpose y, X w, and the two loadings, each costing O(n * p) work, and the deflation is another O(n * p). With K components the total is O(K * n * p), and the residual matrix dominates memory at O(n * p).",
        uses: [
            "Chemometrics, where spectra have many collinear wavelengths",
            "Process monitoring and soft sensing in manufacturing",
            "Genomics and other small-sample, wide-predictor regression tasks",
        ],
        references: [
            "Wold, Estimation of Principal Components and Related Models by Iterative Least Squares, 1966",
            "Geladi, Kowalski, Partial Least-Squares Regression: A Tutorial, Analytica Chimica Acta, 1986",
            "Rosipal, Kramer, Overview and Recent Advances in Partial Least Squares, 2006",
        ],
        workedExample:
            "For the five points X = ((1,1),(2,1),(3,2),(4,3),(5,5)) and y = (1,2,3,5,8), centering gives X-transpose y roughly (20, 17), so the first weight points almost equally along both predictors. The first score is dominated by the second column, and after deflation the second component corrects the leftover curvature. Two components already explain most of the variance of y.",
    },
    id: "partial-least-squares-regression",
    name: "Partial Least Squares Regression",
    category: "ml-ai",
    complexity: { time: "O(K * n * p)", space: "O(n * p)" },
    defaultInput: {
        X: [
            [1, 1],
            [2, 1],
            [3, 2],
            [4, 3],
            [5, 5],
        ],
        y: [1, 2, 3, 5, 8],
        components: 2,
    },
    visualType: "array",
    run,
    pseudocode: [
        "center X and y by subtracting their column means",
        "for each component k = 1 to K",
        "compute weight vector w = X-transpose y, then normalize",
        "compute score vector t = X w",
        "compute X loading p = X-transpose t / (t-transpose t)",
        "compute y loading q = y-transpose t / (t-transpose t)",
        "deflate X = X - t p-transpose and y = y - q t",
        "store w, p, and q for component k",
        "done: form regression coefficients and report R-squared",
    ],
};

export default module;
