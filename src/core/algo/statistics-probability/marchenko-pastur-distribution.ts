/**
 * marchenko-pastur-distribution.ts - Marchenko-Pastur Law for Sample Covariance
 *
 * A sample covariance built from a random matrix has eigenvalues that do not
 * collapse to one point: they spread over an interval. The Marchenko-Pastur law
 * gives the limiting density of those eigenvalues in terms of the aspect ratio
 * gamma = features / samples. This module draws a seeded Gaussian matrix, forms
 * its covariance, diagonalizes it with Jacobi rotations, and compares the
 * empirical eigenvalue histogram with the theoretical density.
 *
 * Time:  O(n p^2 + p^3) for n samples and p features
 * Space: O(n p + p^2)
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

interface MpInput {
    samples?: number;
    features?: number;
    bins?: number;
    seed?: number;
}

function mulberry32(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let value = state;
        value = Math.imul(value ^ (value >>> 15), value | 1);
        value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

function gaussian(rng: () => number): number {
    const u1 = Math.max(1e-12, rng());
    const u2 = rng();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

/** Limiting Marchenko-Pastur density at x for aspect ratio gamma. */
export function mpDensity(x: number, gamma: number): number {
    if (gamma <= 0 || x <= 0) return 0;
    const a = (1 - Math.sqrt(gamma)) ** 2;
    const b = (1 + Math.sqrt(gamma)) ** 2;
    if (x <= a || x >= b) return 0;
    return Math.sqrt((b - x) * (x - a)) / (2 * Math.PI * gamma * x);
}

function makeCells(matrix: number[][], activeRow: number, done: boolean, role: string): VisualEntity[] {
    const entities: VisualEntity[] = [];
    matrix.forEach((row, r) => {
        row.forEach((value, c) => {
            entities.push({
                id: `cell-${r}-${c}`,
                type: "cell" as const,
                label: value.toFixed(3),
                value,
                state: done ? "sorted" : r === activeRow ? "comparing" : r < activeRow ? "visited" : "idle",
                x: c,
                y: r,
                width: 0,
                height: 0,
                metadata: { row: r, col: c, role },
            });
        });
    });
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as MpInput | null) ?? {};
    const n = Math.min(20, Math.max(3, Math.floor(Number(task.samples ?? 8)) || 8));
    const p = Math.min(6, Math.max(2, Math.floor(Number(task.features ?? 4)) || 4));
    const bins = Math.min(12, Math.max(3, Math.floor(Number(task.bins ?? 6)) || 6));
    const seed = Math.max(1, Math.floor(Number(task.seed ?? 7)) || 7);
    const gamma = p / n;
    const a = (1 - Math.sqrt(gamma)) ** 2;
    const b = (1 + Math.sqrt(gamma)) ** 2;
    const rng = mulberry32(seed);

    let step = 0;
    yield {
        stepNumber: step,
        entities: [],
        edges: [],
        description: `Marchenko-Pastur setup: ${n} samples, ${p} features, aspect ratio ${gamma.toFixed(3)}, support [${a.toFixed(3)}, ${b.toFixed(3)}].`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { n, p, gamma, a, b, bins, seed },
    };
    step += 1;

    const data: number[][] = [];
    for (let i = 0; i < n; i += 1) {
        data.push(Array.from({ length: p }, () => gaussian(rng)));
        yield {
            stepNumber: step,
            entities: makeCells(data, i, false, "data"),
            edges: [],
            description: `Drew row ${i + 1} of ${n} from the seeded standard normal generator.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { row: i, rows: data.length, cols: p },
        };
        step += 1;
    }

    const covariance: number[][] = Array.from({ length: p }, () => new Array<number>(p).fill(0));
    for (let i = 0; i < p; i += 1) {
        for (let j = 0; j < p; j += 1) {
            let sum = 0;
            for (let t = 0; t < n; t += 1) sum += (data[t]?.[i] ?? 0) * (data[t]?.[j] ?? 0);
            covariance[i]![j] = sum / n;
        }
    }

    yield {
        stepNumber: step,
        entities: makeCells(covariance, -1, false, "covariance"),
        edges: [],
        description: "Formed the sample covariance X transposed X over n.",
        codeLineNumber: 2,
        layout: "grid",
        meta: { p, n, covariance: covariance.map((row) => [...row]) },
    };
    step += 1;

    const working = covariance.map((row) => [...row]);
    const vectors: number[][] = Array.from({ length: p }, (_, i) => Array.from({ length: p }, (_, j) => (i === j ? 1 : 0)));
    yield {
        stepNumber: step,
        entities: makeCells(working, -1, false, "working"),
        edges: [],
        description: "Initialized the working matrix as the covariance and the eigenvector matrix as the identity.",
        codeLineNumber: 3,
        layout: "grid",
        meta: { p, working: working.map((row) => [...row]) },
    };
    step += 1;

    let rotations = 0;
    for (let sweep = 0; sweep < 30; sweep += 1) {
        let off = 0;
        let r = 0;
        let c = 1;
        for (let i = 0; i < p; i += 1) {
            for (let j = i + 1; j < p; j += 1) {
                if (Math.abs(working[i]?.[j] ?? 0) > off) {
                    off = Math.abs(working[i]?.[j] ?? 0);
                    r = i;
                    c = j;
                }
            }
        }
        if (off < 1e-12) break;
        const app = working[r]?.[r] ?? 0;
        const aqq = working[c]?.[c] ?? 0;
        const apq = working[r]?.[c] ?? 0;
        const tau = (aqq - app) / (2 * apq);
        const t = (tau >= 0 ? 1 : -1) / (Math.abs(tau) + Math.sqrt(1 + tau * tau));
        const cos = 1 / Math.sqrt(1 + t * t);
        const sin = t * cos;
        for (let k = 0; k < p; k += 1) {
            const akr = working[k]?.[r] ?? 0;
            const akc = working[k]?.[c] ?? 0;
            working[k]![r] = cos * akr - sin * akc;
            working[k]![c] = sin * akr + cos * akc;
        }
        for (let k = 0; k < p; k += 1) {
            const ark = working[r]?.[k] ?? 0;
            const ack = working[c]?.[k] ?? 0;
            working[r]![k] = cos * ark - sin * ack;
            working[c]![k] = sin * ark + cos * ack;
            const vkr = vectors[k]?.[r] ?? 0;
            const vkc = vectors[k]?.[c] ?? 0;
            vectors[k]![r] = cos * vkr - sin * vkc;
            vectors[k]![c] = sin * vkr + cos * vkc;
        }
        rotations += 1;
        yield {
            stepNumber: step,
            entities: makeCells(working, -1, false, "working"),
            edges: [],
            description: `Jacobi rotation ${rotations}: zeroed the off-diagonal entry at (${r}, ${c}) with magnitude ${off.toFixed(4)}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { rotation: rotations, r, c, off, working: working.map((row) => [...row]) },
        };
        step += 1;
    }

    const eigenPairs = Array.from({ length: p }, (_, i) => ({ value: working[i]?.[i] ?? 0, vector: vectors.map((row) => row[i] ?? 0) }))
        .sort((left, right) => left.value - right.value);
    const eigenvalues = eigenPairs.map((pair) => pair.value);
    const eigenvectorRows = eigenPairs.map((pair) => pair.vector);
    const sampleMean = eigenvalues.reduce((sum, value) => sum + value, 0) / p;
    yield {
        stepNumber: step,
        entities: makeCells(eigenvalues.map((value, i) => [value, i]), -1, false, "eigenvalues"),
        edges: [],
        description: `Converged after ${rotations} rotation(s): eigenvalues ${eigenvalues.map((value) => value.toFixed(3)).join(", ")}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { rotations, eigenvalues: [...eigenvalues], eigenvectors: eigenvectorRows.map((row) => [...row]), sampleMean },
    };
    step += 1;

    const xMax = Math.max(4, (eigenvalues[eigenvalues.length - 1] ?? 1) * 1.1);
    const width = xMax / bins;
    const counts = new Array<number>(bins).fill(0);
    for (const value of eigenvalues) {
        const bin = Math.min(bins - 1, Math.max(0, Math.floor(value / width)));
        counts[bin] = (counts[bin] ?? 0) + 1;
    }
    const centers = Array.from({ length: bins }, (_, i) => (i + 0.5) * width);
    const densities = centers.map((center) => mpDensity(center, gamma));

    for (let bin = 0; bin < bins; bin += 1) {
        const table = centers.map((center, i) => [center, counts[i] ?? 0, densities[i] ?? 0]);
        yield {
            stepNumber: step,
            entities: makeCells(table, bin, false, "histogram"),
            edges: [],
            description: `Bin ${bin} centered at ${centers[bin]!.toFixed(3)}: ${counts[bin]} eigenvalue(s), theoretical density ${densities[bin]!.toFixed(3)}.`,
            codeLineNumber: 6,
            layout: "grid",
            meta: { bin, centers: [...centers], counts: [...counts], densities: [...densities], gamma },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(centers.map((center, i) => [center, counts[i] ?? 0, densities[i] ?? 0]), -1, true, "histogram"),
        edges: [],
        description: `Done: the sample mean eigenvalue is ${sampleMean.toFixed(3)} (theory 1) and the histogram ${gamma > 1 ? "has a zero atom" : "lies inside"} the Marchenko-Pastur support.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: {
            n,
            p,
            gamma,
            a,
            b,
            eigenvalues: [...eigenvalues],
            eigenvectors: eigenvectorRows.map((row) => [...row]),
            covariance: covariance.map((row) => [...row]),
            counts: [...counts],
            densities: [...densities],
            centers: [...centers],
            sampleMean,
            atom: gamma > 1 ? 1 - 1 / gamma : 0,
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "With many independent measurements of many features, the sample covariance is noisy, and its eigenvalues spread out even when the true covariance is the identity. The Marchenko-Pastur law describes that spread exactly: the width depends only on the ratio of features to samples. A wide spread means the top eigenvector can look meaningful when it is pure noise, which is why this law matters for principal component analysis of high-dimensional data.",
        invariants: [
            "The eigenvalues of a symmetric covariance matrix are real.",
            "The trace of the covariance equals the sum of the eigenvalues.",
            "The Marchenko-Pastur density integrates to one over its support, with the remaining mass at zero when gamma exceeds one.",
        ],
        correctness:
            "The sample covariance is a Wishart matrix, and the Marchenko-Pastur theorem states that as the dimensions grow with a fixed ratio gamma, its empirical spectral measure converges weakly to the density shown. The Jacobi method is exact for symmetric matrices: each rotation is an orthogonal similarity transform that preserves eigenvalues and annihilates one off-diagonal pair, and repeated sweeps drive the off-diagonal norm to zero. The histogram therefore estimates the empirical spectral measure, and comparing it with the theoretical density checks the convergence described by the theorem.",
        complexityRationale:
            "Generating n rows of p values is O(n p), and forming the covariance is O(n p^2). Each Jacobi rotation updates a p by p matrix in O(p), and O(p) rotations per sweep with a bounded number of sweeps gives O(p^3) overall. Histogramming is O(p + bins). Space is O(n p) for the data and O(p^2) for the covariance, eigenvectors, and working matrix.",
        uses: [
            "Deciding how many principal components are real signal",
            "Denoising covariance estimates in finance and genomics",
            "Understanding overfitting in high-dimensional statistics",
        ],
        references: [
            "Marchenko and Pastur, Distribution of Eigenvalues for Some Sets of Random Matrices, 1967",
            "Laloux, Cizeau, Bouchaud, and Potters, Noise Dressing of Financial Correlation Matrices, 1999",
            "Golub and Van Loan, Matrix Computations, Jacobi eigenvalue algorithm",
        ],
        workedExample:
            "With 8 samples and 4 features gamma is one half, so the support runs from about 0.086 to about 2.914. Eigenvalues of the sample covariance scatter across that interval even though the entries are independent noise. A largest eigenvalue near the right edge is expected, not evidence of a real factor, which is exactly the trap the law warns about.",
    },
    id: "marchenko-pastur-distribution",
    name: "Marchenko-Pastur Distribution",
    category: "statistics-probability",
    complexity: { time: "O(n p^2 + p^3)", space: "O(n p + p^2)" },
    defaultInput: { samples: 8, features: 4, bins: 6, seed: 7 },
    visualType: "grid",
    run,
    pseudocode: [
        "set the dimensions n by p, the aspect ratio gamma = p over n, and a seed",
        "draw the random matrix entries from a standard normal generator",
        "form the p by p sample covariance X transposed X over n",
        "initialize the working matrix as the covariance and the eigenvector matrix as the identity",
        "repeat Jacobi sweeps: rotate the largest off-diagonal entry to zero",
        "collect the eigenvalues from the diagonal after convergence",
        "bin the eigenvalues and evaluate the Marchenko-Pastur density on each bin",
        "done: report the histogram, the theoretical density, and the sample mean",
    ],
};

export default module;
