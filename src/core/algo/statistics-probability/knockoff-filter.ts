/**
 * knockoff-filter.ts - Model-X Knockoff Filter for FDR Control
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Knockoffs are synthetic features built to be indistinguishable from the
 * originals: swapping any real feature with its knockoff leaves the joint
 * distribution unchanged. A model is then fit on both, and each feature is
 * scored by how much more important it is than its knockoff. Because a null
 * feature and its knockoff are exchangeable, the signs of the scores are
 * symmetric under the null, which lets a data-dependent threshold control the
 * false discovery rate.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n p^2 + p^3) for the covariance, knockoffs, and least squares
 *   Space: O(n p) for the design and its knockoffs
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per feature shows |W| after the augmented fit.
 *   - Positive statistics are green, negative ones red, and features above
 *     the chosen threshold are highlighted.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Matrix = number[][];

/** Deterministic mulberry32 pseudo-random generator. */
function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** One standard normal draw from two uniforms. */
function normal(rng: () => number): number {
    const u1 = Math.max(rng(), 1e-300);
    const u2 = rng();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

/** Solve a dense linear system with partial pivoting. */
function solve(matrix: Matrix, rhs: number[]): number[] {
    const n = rhs.length;
    const a = matrix.map((row, i) => [...row, rhs[i] ?? 0]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(a[row]?.[col] ?? 0) > Math.abs(a[pivot]?.[col] ?? 0)) {
                pivot = row;
            }
        }
        const swap = a[col];
        a[col] = a[pivot] ?? [];
        a[pivot] = swap ?? [];
        const lead = a[col]?.[col] ?? 0;
        if (Math.abs(lead) < 1e-12) {
            continue;
        }
        for (let row = col + 1; row < n; row += 1) {
            const factor = (a[row]?.[col] ?? 0) / lead;
            for (let k = col; k <= n; k += 1) {
                const rowArray = a[row];
                if (rowArray) {
                    rowArray[k] = (rowArray[k] ?? 0) - factor * (a[col]?.[k] ?? 0);
                }
            }
        }
    }
    const x = new Array<number>(n).fill(0);
    for (let row = n - 1; row >= 0; row -= 1) {
        let sum = a[row]?.[n] ?? 0;
        for (let col = row + 1; col < n; col += 1) {
            sum -= (a[row]?.[col] ?? 0) * (x[col] ?? 0);
        }
        const pivot = a[row]?.[row] ?? 0;
        x[row] = Math.abs(pivot) < 1e-12 ? 0 : sum / pivot;
    }
    return x;
}

/** Cholesky factor of a symmetric positive definite matrix. */
function cholesky(matrix: Matrix): Matrix {
    const n = matrix.length;
    const lower: Matrix = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    for (let i = 0; i < n; i += 1) {
        for (let j = 0; j <= i; j += 1) {
            let sum = matrix[i]?.[j] ?? 0;
            for (let k = 0; k < j; k += 1) {
                sum -= (lower[i]?.[k] ?? 0) * (lower[j]?.[k] ?? 0);
            }
            if (i === j) {
                lower[i]![j] = Math.sqrt(Math.max(sum, 0));
            } else {
                lower[i]![j] = (lower[j]?.[j] ?? 1) === 0 ? 0 : sum / (lower[j]?.[j] ?? 1);
            }
        }
    }
    return lower;
}

/** Smallest eigenvalue of a symmetric matrix via Jacobi rotations. */
function smallestEigenvalue(matrix: Matrix): number {
    const n = matrix.length;
    const a = matrix.map((row) => [...row]);
    for (let sweep = 0; sweep < 50; sweep += 1) {
        let off = 0;
        for (let i = 0; i < n; i += 1) {
            for (let j = i + 1; j < n; j += 1) {
                off += (a[i]?.[j] ?? 0) ** 2;
            }
        }
        if (off < 1e-18) {
            break;
        }
        for (let p = 0; p < n; p += 1) {
            for (let q = p + 1; q < n; q += 1) {
                const apq = a[p]?.[q] ?? 0;
                if (Math.abs(apq) < 1e-15) {
                    continue;
                }
                const app = a[p]?.[p] ?? 0;
                const aqq = a[q]?.[q] ?? 0;
                const theta = (aqq - app) / (2 * apq);
                const t =
                    theta === 0
                        ? 1
                        : Math.sign(theta) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
                const c = 1 / Math.sqrt(t * t + 1);
                const s = t * c;
                for (let k = 0; k < n; k += 1) {
                    const akp = a[k]?.[p] ?? 0;
                    const akq = a[k]?.[q] ?? 0;
                    if (a[k]) {
                        a[k]![p] = c * akp - s * akq;
                        a[k]![q] = s * akp + c * akq;
                    }
                }
                for (let k = 0; k < n; k += 1) {
                    const apk = a[p]?.[k] ?? 0;
                    const aqk = a[q]?.[k] ?? 0;
                    if (a[p] && a[q]) {
                        a[p]![k] = c * apk - s * aqk;
                        a[q]![k] = s * apk + c * aqk;
                    }
                }
            }
        }
    }
    let smallest = Infinity;
    for (let i = 0; i < n; i += 1) {
        smallest = Math.min(smallest, a[i]?.[i] ?? Infinity);
    }
    return smallest;
}

/** Bars for the feature statistics. */
function makeBars(
    w: number[],
    selected: Set<number>,
    threshold: number,
    active: number,
): VisualEntity[] {
    return w.map((value, index) => {
        const state: EntityState =
            index === active
                ? "highlight"
                : selected.has(index)
                  ? "sorted"
                  : value < 0
                    ? "error"
                    : "idle";
        return {
            id: `feature-${index}`,
            type: "bar",
            label: `f${index}:${value.toFixed(2)}`,
            value,
            state,
            x: index,
            y: value,
            width: 1,
            height: Math.abs(value),
            metadata: { index, w: value, selected: selected.has(index), threshold },
        };
    });
}

/** The knockoff filter generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (
            input as {
                n?: number;
                p?: number;
                q?: number;
                seed?: number;
                trueSupport?: number[];
                amplitude?: number;
            } | null
        ) ?? {};
    const n = typeof task.n === "number" ? Math.max(4, task.n) : 30;
    const p = typeof task.p === "number" ? Math.max(1, Math.min(task.p, Math.floor((n - 1) / 2))) : 5;
    const q = typeof task.q === "number" ? task.q : 0.2;
    const seed = typeof task.seed === "number" ? task.seed : 11;
    const support = Array.isArray(task.trueSupport) ? task.trueSupport : [1, 3];
    const amplitude = typeof task.amplitude === "number" ? task.amplitude : 2.5;
    const rng = makeRng(seed);

    const x: Matrix = Array.from({ length: n }, () =>
        Array.from({ length: p }, () => normal(rng)),
    );
    for (let j = 0; j < p; j += 1) {
        const column = x.map((row) => row[j] ?? 0);
        const mean = column.reduce((sum, value) => sum + value, 0) / n;
        const variance = column.reduce((sum, value) => sum + (value - mean) ** 2, 0) / n;
        const scale = Math.sqrt(variance) || 1;
        for (let i = 0; i < n; i += 1) {
            if (x[i]) {
                x[i]![j] = ((x[i]![j] ?? 0) - mean) / scale;
            }
        }
    }
    const yRaw = x.map((row) =>
        row.reduce((sum, value, j) => sum + value * (support.includes(j) ? amplitude : 0), 0) +
        normal(rng),
    );
    const yMean = yRaw.reduce((sum, value) => sum + value, 0) / n;
    const y = yRaw.map((value) => value - yMean);

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars(new Array<number>(p).fill(0), new Set(), 0, -1),
        edges: [],
        description: `Standardized a ${n} by ${p} design and centered the response.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { n, p, q },
    };
    step += 1;

    const sigma: Matrix = Array.from({ length: p }, (_, i) =>
        Array.from({ length: p }, (_, j) => {
            let sum = 0;
            for (let k = 0; k < n; k += 1) {
                sum += (x[k]?.[i] ?? 0) * (x[k]?.[j] ?? 0);
            }
            return sum / n;
        }),
    );
    yield {
        stepNumber: step,
        entities: makeBars(new Array<number>(p).fill(0), new Set(), 0, -1),
        edges: [],
        description: `Estimated the ${p} by ${p} feature covariance.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { sigma },
    };
    step += 1;

    const lambdaMin = smallestEigenvalue(sigma);
    const s = Math.max(lambdaMin, 1e-6);
    yield {
        stepNumber: step,
        entities: makeBars(new Array<number>(p).fill(0), new Set(), 0, -1),
        edges: [],
        description: `Smallest eigenvalue ${lambdaMin.toFixed(4)}; knockoff scale set to ${s.toFixed(4)}.`,
        codeLineNumber: 2,
        layout: "array",
        meta: { lambdaMin, s },
    };
    step += 1;

    const sigmaInverse: Matrix = [];
    for (let j = 0; j < p; j += 1) {
        const unit = new Array<number>(p).fill(0);
        unit[j] = 1;
        const column = solve(sigma, unit);
        for (let i = 0; i < p; i += 1) {
            if (!sigmaInverse[i]) {
                sigmaInverse[i] = new Array<number>(p).fill(0);
            }
            sigmaInverse[i]![j] = column[i] ?? 0;
        }
    }
    const adjustment: Matrix = Array.from({ length: p }, (_, i) =>
        Array.from({ length: p }, (_, j) => (i === j ? 1 : 0) - s * (sigmaInverse[i]?.[j] ?? 0)),
    );
    const covariance: Matrix = Array.from({ length: p }, (_, i) =>
        Array.from({ length: p }, (_, j) => {
            const identity = i === j ? 1 : 0;
            return 2 * s * identity - s * s * (sigmaInverse[i]?.[j] ?? 0);
        }),
    );
    const lower = cholesky(covariance);
    const knockoffs: Matrix = [];
    for (let i = 0; i < n; i += 1) {
        knockoffs.push([]);
        const noise = Array.from({ length: p }, () => normal(rng));
        for (let j = 0; j < p; j += 1) {
            let adjusted = 0;
            for (let k = 0; k < p; k += 1) {
                adjusted += (x[i]?.[k] ?? 0) * (adjustment[k]?.[j] ?? 0);
            }
            let correlated = 0;
            for (let k = 0; k < p; k += 1) {
                correlated += (noise[k] ?? 0) * (lower[j]?.[k] ?? 0);
            }
            (knockoffs[i] as number[]).push(adjusted + correlated);
        }
    }
    yield {
        stepNumber: step,
        entities: makeBars(new Array<number>(p).fill(0), new Set(), 0, -1),
        edges: [],
        description: "Constructed knockoff features with the equicorrelated covariance.",
        codeLineNumber: 3,
        layout: "array",
        meta: { X: x, y, knockoffs },
    };
    step += 1;

    const design: Matrix = x.map((row, i) => [...row, ...(knockoffs[i] ?? [])]);
    const gram: Matrix = Array.from({ length: 2 * p }, (_, i) =>
        Array.from({ length: 2 * p }, (_, j) => {
            let sum = 0;
            for (let k = 0; k < n; k += 1) {
                sum += (design[k]?.[i] ?? 0) * (design[k]?.[j] ?? 0);
            }
            return sum;
        }),
    );
    const rhs = Array.from({ length: 2 * p }, (_, i) => {
        let sum = 0;
        for (let k = 0; k < n; k += 1) {
            sum += (design[k]?.[i] ?? 0) * (y[k] ?? 0);
        }
        return sum;
    });
    const beta = solve(gram, rhs);
    yield {
        stepNumber: step,
        entities: makeBars(
            beta.slice(0, p).map((value) => Math.abs(value)),
            new Set(),
            0,
            -1,
        ),
        edges: [],
        description: "Solved the augmented least-squares problem on features and knockoffs.",
        codeLineNumber: 4,
        layout: "array",
        meta: { beta },
    };
    step += 1;

    const w = Array.from({ length: p }, (_, j) => Math.abs(beta[j] ?? 0) - Math.abs(beta[j + p] ?? 0));
    yield {
        stepNumber: step,
        entities: makeBars(w, new Set(), 0, -1),
        edges: [],
        description: `Feature statistics W: ${w.map((value) => value.toFixed(3)).join(", ")}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { w },
    };
    step += 1;

    let threshold = Infinity;
    let selected = new Set<number>();
    const candidates = [...new Set(w.filter((value) => value > 0).map((value) => Math.abs(value)))].sort(
        (a, b) => a - b,
    );
    for (const candidate of candidates) {
        yield {
            stepNumber: step,
            entities: makeBars(w, selected, candidate, -1),
            edges: [],
            description: `Candidate threshold t = ${candidate.toFixed(4)}.`,
            codeLineNumber: 6,
            layout: "array",
            meta: { candidate, w },
        };
        step += 1;

        const positives = w.filter((value) => value >= candidate).length;
        const negatives = w.filter((value) => value <= -candidate).length;
        const estimate = (1 + negatives) / Math.max(1, positives);
        yield {
            stepNumber: step,
            entities: makeBars(w, selected, candidate, -1),
            edges: [],
            description: `${positives} above and ${negatives} below minus t; estimated FDR ${estimate.toFixed(4)}.`,
            codeLineNumber: 7,
            layout: "array",
            meta: { candidate, positives, negatives, estimate, q },
        };
        step += 1;

        if (estimate <= q) {
            threshold = candidate;
            selected = new Set(w.map((value, index) => (value >= candidate ? index : -1)).filter((index) => index >= 0));
            yield {
                stepNumber: step,
                entities: makeBars(w, selected, threshold, -1),
                edges: [],
                description: `Estimated FDR at most ${q}; locked the threshold at ${threshold.toFixed(4)}.`,
                codeLineNumber: 8,
                layout: "array",
                meta: { candidate, threshold, selected: [...selected] },
            };
            step += 1;
            break;
        }

        yield {
            stepNumber: step,
            entities: makeBars(w, selected, candidate, -1),
            edges: [],
            description: `Estimated FDR exceeds ${q}; continue to the next candidate.`,
            codeLineNumber: 8,
            layout: "array",
            meta: { candidate, threshold: "pending" },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeBars(w, selected, threshold, -1),
        edges: [],
        description:
            threshold === Infinity
                ? "Done: no threshold met the FDR target, so no features were selected."
                : `Done: selected features ${[...selected].join(", ")} at threshold ${threshold.toFixed(4)}.`,
        codeLineNumber: 9,
        layout: "array",
        meta: { threshold: threshold === Infinity ? "none" : threshold, selected: [...selected], w },
    };
}

/** The knockoff filter module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A knockoff is a decoy copy of a feature that carries the same correlation structure but no real signal. Fit a model with both copies: a real feature with true signal beats its decoy, while a null feature and its decoy perform about equally well in either order. Counting the negative scores estimates how many positive scores are false discoveries, so the threshold can adapt to the data.",
        invariants: [
            "Swapping a feature with its knockoff leaves the joint distribution unchanged.",
            "Each W statistic is antisymmetric under that swap.",
            "The estimated FDR is (1 + number of W at most -t) over the number of W at least t.",
        ],
        correctness:
            "For null features the swap leaves the data distribution invariant, so the vector of W statistics is equally likely to be (w) and (w with that coordinate negated). This flip-sign property implies that the knockoff+ threshold controls the false discovery rate at level q in finite samples, without any assumption on the model used to compute W beyond the exchangeability of the knockoffs.",
        complexityRationale:
            "The covariance is a p by p product over n rows, the knockoffs need one n by p Gaussian draw and a Cholesky factor of a p by p matrix, and the augmented least squares solves a 2p by 2p system. All of these are polynomial in n and p, and the design and knockoff matrices dominate memory.",
        uses: [
            "Controlled variable selection in genomics",
            "Feature screening when the number of candidates is large",
            "Any regression where the false discovery rate matters more than raw accuracy",
        ],
        references: [
            "Barber and Candès, Controlling the False Discovery Rate via Knockoffs, Annals of Statistics 2015",
            "Candès et al., Panning for Gold: Model-X Knockoffs for High-Dimensional Controlled Variable Selection, JRSS-B 2018",
        ],
        workedExample:
            "With five standardized features and true signal on features one and three, the real coefficients for those two usually exceed their knockoff twins, giving large positive W. Null features produce scores of either sign, so their negative entries raise the estimated FDR and push the threshold upward until the target is met.",
    },
    id: "knockoff-filter",
    name: "Knockoff Filter",
    category: "statistics-probability",
    complexity: { time: "O(n p^2 + p^3)", space: "O(n p)" },
    defaultInput: { n: 30, p: 5, q: 0.2, seed: 11, trueSupport: [1, 3], amplitude: 2.5 },
    visualType: "array",
    run,
    pseudocode: [
        "standardize the design matrix and read the response",
        "estimate the feature covariance",
        "choose the knockoff scale from the smallest eigenvalue",
        "draw Gaussian noise and construct knockoff features",
        "fit the augmented design on features and knockoffs",
        "record W_j = |beta_j| - |beta knockoff_j|",
        "for each candidate threshold t",
        "count W_j >= t and W_j <= -t and form the FDR estimate",
        "stop at the first t whose estimate is at most q",
        "done: report the selected features",
    ],
};

export default module;
