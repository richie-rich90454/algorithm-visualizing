/**
 * diffusion-map.ts - Diffusion Map Spectral Embedding
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Diffusion maps turn a similarity kernel into a Markov chain and read the
 * geometry of the data from its slow modes. The kernel is row-normalized into
 * a diffusion operator P, the trivial stationary eigenpair is deflated away,
 * and power iteration extracts the first nontrivial eigenvector. Scaling that
 * vector by its eigenvalue gives a coordinate in which points connected by
 * many short random walks stay close together.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * n^2)
 *   Space: O(n^2) for the kernel and Markov matrices
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - One node per sample at (index, current eigenvector component).
 *   - The active node is highlighted during each power iteration.
 *   - Metadata carries the eigenvalue estimate and the diffusion coordinate.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface DiffusionInput {
    points: number[];
    epsilon: number;
    iterations: number;
}

/** Gaussian affinity matrix for one-dimensional points. */
export function kernelMatrix(points: number[], epsilon: number): number[][] {
    return points.map((a) => points.map((b) => Math.exp(-((a - b) * (a - b)) / epsilon)));
}

/** Row-normalize the kernel into a Markov matrix P = D^-1 K. */
export function markovMatrix(kernel: number[][]): number[][] {
    return kernel.map((row) => {
        const total = row.reduce((sum, value) => sum + value, 0);
        return row.map((value) => (total === 0 ? 0 : value / total));
    });
}

/** Stationary distribution proportional to the kernel degrees. */
export function stationaryDistribution(kernel: number[][]): number[] {
    const degrees = kernel.map((row) => row.reduce((sum, value) => sum + value, 0));
    const total = degrees.reduce((sum, value) => sum + value, 0);
    return degrees.map((value) => (total === 0 ? 0 : value / total));
}

export interface PowerStep {
    vector: number[];
    lambda: number;
}

/**
 * Deflated power iteration: M = P - 1 * pi^T removes the stationary mode, so
 * the dominant remaining eigenvalue is the first nontrivial diffusion mode.
 */
export function diffusionSpectrum(
    points: number[],
    epsilon: number,
    iterations: number,
): {
    kernel: number[][];
    markov: number[][];
    stationary: number[];
    steps: PowerStep[];
} {
    const kernel = kernelMatrix(points, epsilon);
    const markov = markovMatrix(kernel);
    const stationary = stationaryDistribution(kernel);
    const n = points.length;
    let vector: number[] = Array.from({ length: n }, (_, index) => (index % 2 === 0 ? 1 : -1));
    let norm = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));
    vector = vector.map((value) => value / Math.max(norm, 1e-15));
    const steps: PowerStep[] = [];
    for (let iteration = 0; iteration < iterations; iteration += 1) {
        const projection = stationary.reduce(
            (sum, weight, index) => sum + weight * (vector[index] ?? 0),
            0,
        );
        const multiplied = markov.map((row, i) => {
            let value = 0;
            for (let j = 0; j < n; j += 1) {
                value += (row[j] ?? 0) * (vector[j] ?? 0);
            }
            value -= (stationary[i] ?? 0) * projection;
            return value;
        });
        norm = Math.sqrt(multiplied.reduce((sum, value) => sum + value * value, 0));
        if (norm < 1e-14) {
            steps.push({ vector: vector.slice(), lambda: 0 });
            break;
        }
        vector = multiplied.map((value) => value / norm);
        const lambda = markov.reduce((sum, row, i) => {
            let entry = 0;
            for (let j = 0; j < n; j += 1) {
                entry += (row[j] ?? 0) * (vector[j] ?? 0);
            }
            return sum + (vector[i] ?? 0) * entry;
        }, 0);
        steps.push({ vector: vector.slice(), lambda });
    }
    return { kernel, markov, stationary, steps };
}

function makeEntities(vector: number[], active: number): VisualEntity[] {
    return vector.map((value, index) => {
        const state: EntityState =
            index === active ? "comparing" : value >= 0 ? "visited" : "sorted";
        return {
            id: `component-${index}`,
            type: "node",
            label: value.toFixed(3),
            value,
            state,
            x: index,
            y: value,
            width: 0,
            height: 0,
            metadata: { index, component: value },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Partial<DiffusionInput> | null) ?? {};
    const points =
        Array.isArray(task.points) && task.points.length >= 4
            ? task.points
            : [0, 0.2, 0.4, 1.2, 1.4, 2.0];
    const epsilon = typeof task.epsilon === "number" && task.epsilon > 0 ? task.epsilon : 0.5;
    const iterations =
        typeof task.iterations === "number"
            ? Math.min(1000, Math.max(1, Math.floor(task.iterations)))
            : 12;
    const spectrum = diffusionSpectrum(points, epsilon, iterations);
    const n = points.length;

    let step = 0;
    const emit = (
        description: string,
        codeLineNumber: number,
        vector: number[],
        active: number,
        lambda: number,
        extra: Record<string, number | string> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeEntities(vector, active),
        edges: [],
        description,
        codeLineNumber,
        layout: "point",
        meta: {
            n,
            epsilon,
            iterations,
            lambda,
            stationary: spectrum.stationary.map((value) => Number(value.toFixed(6))).join(","),
            ...extra,
        },
    });

    const zeros = new Array<number>(n).fill(0);
    yield emit(`Given ${n} points and kernel width epsilon ${epsilon}.`, 0, zeros, -1, 0);
    step += 1;
    yield emit("Formed the Gaussian affinity matrix K.", 1, zeros, -1, 0, {
        kernelRowSum: spectrum.kernel[0]?.reduce((sum, value) => sum + value, 0) ?? 0,
    });
    step += 1;
    yield emit(
        "Computed the degree of every point as a kernel row sum.",
        2,
        spectrum.stationary,
        -1,
        0,
    );
    step += 1;
    yield emit(
        "Normalized rows to obtain the Markov matrix P.",
        3,
        spectrum.markov[0] ?? zeros,
        0,
        0,
    );
    step += 1;

    for (let index = 0; index < spectrum.steps.length; index += 1) {
        const entry = spectrum.steps[index] ?? { vector: zeros, lambda: 0 };
        if (index === 0) {
            yield emit(
                "Stationary distribution pi is proportional to the degrees.",
                4,
                spectrum.stationary,
                -1,
                entry.lambda,
            );
            step += 1;
            yield emit(
                "Deflated the trivial eigenpair with M = P - 1 pi^T.",
                5,
                entry.vector,
                -1,
                entry.lambda,
            );
            step += 1;
            yield emit(
                "Initialized an alternating vector and normalized it.",
                6,
                entry.vector,
                0,
                entry.lambda,
            );
            step += 1;
        }
        yield emit(
            `Power iteration ${index + 1}: v <- M v / ||M v||.`,
            7,
            entry.vector,
            index % n,
            entry.lambda,
        );
        step += 1;
    }

    const last = spectrum.steps[spectrum.steps.length - 1] ?? { vector: zeros, lambda: 0 };
    const secondLast = spectrum.steps[spectrum.steps.length - 2]?.lambda ?? 0;
    yield emit(
        `Stopped after ${spectrum.steps.length} iterations with eigenvalue ${last.lambda.toFixed(6)}${Math.abs(last.lambda - secondLast) < 1e-10 ? " (stabilized)" : " (iteration cap)"}.`,
        8,
        last.vector,
        -1,
        last.lambda,
    );
    step += 1;
    const coordinate = last.vector.map((value) => last.lambda * value);
    yield emit(
        `Done: diffusion coordinate lambda * v with lambda ${last.lambda.toFixed(6)}.`,
        9,
        coordinate,
        -1,
        last.lambda,
        { coordinate: coordinate.map((value) => Number(value.toFixed(6))).join(",") },
    );
}

const module: AlgorithmModule = {
    id: "diffusion-map",
    name: "Diffusion Map",
    category: "ml-ai",
    complexity: { time: "O(iterations * n^2)", space: "O(n^2)" },
    defaultInput: { points: [0, 0.2, 0.4, 1.2, 1.4, 2.0], epsilon: 0.5, iterations: 12 },
    visualType: "point",
    run,
    pseudocode: [
        "given points and kernel width epsilon",
        "form the Gaussian kernel matrix K",
        "compute each degree q(i) as the row sum of K",
        "normalize rows to get the Markov matrix P = D^-1 K",
        "compute the stationary distribution pi proportional to q",
        "deflate the trivial eigenpair by subtracting 1 pi^T",
        "initialize a nonzero vector and iterate v <- M v normalized",
        "estimate the eigenvalue as the Rayleigh quotient of M at v",
        "repeat until the eigenvalue stabilizes",
        "report the diffusion coordinate lambda * v",
    ],
    education: {
        intuition:
            "Run a random walk on the similarity graph. After many steps, the chance of moving between two points depends on how many short paths connect them, which captures the data's shape better than raw distance. The slowest decaying mode of that walk is the most informative coordinate.",
        invariants: [
            "The Markov matrix has nonnegative entries and every row sums to one.",
            "The stationary distribution is a left eigenvector with eigenvalue one.",
            "The deflated operator annihilates the constant vector.",
        ],
        correctness:
            "For a reversible chain the eigenvalues are real and lie in [-1, 1], with the stationary mode equal to one. Subtracting the rank-one stationary projector removes that mode, so power iteration converges to the eigenvector of the largest remaining eigenvalue. The Rayleigh quotient converges to that eigenvalue, and scaling by it gives the one-step diffusion coordinate phi(i) = lambda * v(i).",
        complexityRationale:
            "Each iteration multiplies the dense n by n Markov matrix by a vector, costing O(n^2). Forming the kernel is also O(n^2), and the matrices dominate memory.",
        uses: [
            "Nonlinear dimensionality reduction before clustering",
            "Denoising single-cell expression manifolds",
            "Finding metastable states in molecular dynamics",
        ],
        references: [
            "Coifman and Lafon, Diffusion Maps, Applied and Computational Harmonic Analysis, 2006",
            "Nadler, Lafon, Coifman, and Kevrekidis, Diffusion Maps, Spectral Clustering and Reaction Coordinates of Dynamical Systems, ACHA 2006",
        ],
        workedExample:
            "Six points forming two tight groups at the left and one at the right produce a first nontrivial eigenvector that is nearly constant within each group and changes sign between them. Scaling by the eigenvalue gives coordinates that separate the groups along one axis.",
    },
};

export default module;
