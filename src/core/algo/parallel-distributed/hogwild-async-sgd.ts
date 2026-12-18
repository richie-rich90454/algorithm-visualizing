/**
 * hogwild-async-sgd.ts - Hogwild Asynchronous SGD
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Hogwild lets several worker threads run stochastic gradient descent on one
 * shared parameter vector without locks. Each worker reads the parameters,
 * computes a gradient from its sample, and writes the update back; a worker
 * may act on a slightly stale copy because others are writing concurrently.
 * On sparse problems the writes rarely collide and training still converges.
 * This module simulates that bounded-staleness behavior deterministically on
 * a small least-squares objective.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(updates * features)
 *   Space: O(updates * features) for the parameter history
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - One bar per parameter shows the shared weight after each update.
 *   - The parameter written by the current update is highlighted.
 *   - The final frame reports the loss and the exact least-squares optimum.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

export interface HogwildEvent {
    update: number;
    worker: number;
    sample: number;
    staleFrom: number;
    gradient: number[];
    params: number[];
    loss: number;
}

export interface HogwildResult {
    events: HogwildEvent[];
    params: number[];
    history: number[][];
    loss: number;
    initialLoss: number;
    optimum: number[];
    optimumLoss: number;
}

function dot(a: number[], b: number[]): number {
    let total = 0;
    for (let i = 0; i < a.length; i += 1) total += (a[i] ?? 0) * (b[i] ?? 0);
    return total;
}

function squaredLoss(features: number[][], labels: number[], params: number[]): number {
    let total = 0;
    for (let i = 0; i < features.length; i += 1) {
        const residual = dot(params, features[i] ?? []) - (labels[i] ?? 0);
        total += residual * residual;
    }
    return total;
}

/** Exact least-squares optimum via the normal equations and Gaussian elimination. */
export function leastSquaresOptimum(features: number[][], labels: number[]): number[] {
    const d = features[0]?.length ?? 0;
    const matrix: number[][] = Array.from({ length: d }, () => new Array<number>(d + 1).fill(0));
    for (let i = 0; i < features.length; i += 1) {
        const x = features[i] ?? [];
        for (let r = 0; r < d; r += 1) {
            for (let c = 0; c < d; c += 1) {
                matrix[r]![c] = (matrix[r]![c] ?? 0) + (x[r] ?? 0) * (x[c] ?? 0);
            }
            matrix[r]![d] = (matrix[r]![d] ?? 0) + (x[r] ?? 0) * (labels[i] ?? 0);
        }
    }
    for (let col = 0; col < d; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < d; row += 1) {
            if (Math.abs(matrix[row]![col] ?? 0) > Math.abs(matrix[pivot]![col] ?? 0)) pivot = row;
        }
        [matrix[col], matrix[pivot]] = [matrix[pivot]!, matrix[col]!];
        const pivotValue = matrix[col]![col] ?? 0;
        if (Math.abs(pivotValue) < 1e-12) continue;
        for (let c = col; c <= d; c += 1) matrix[col]![c] = (matrix[col]![c] ?? 0) / pivotValue;
        for (let row = 0; row < d; row += 1) {
            if (row === col) continue;
            const factor = matrix[row]![col] ?? 0;
            for (let c = col; c <= d; c += 1) {
                matrix[row]![c] = (matrix[row]![c] ?? 0) - factor * (matrix[col]![c] ?? 0);
            }
        }
    }
    return Array.from({ length: d }, (_, i) => matrix[i]![d] ?? 0);
}

/** Run lock-free SGD with bounded staleness. */
export function hogwildSgd(
    features: number[][],
    labels: number[],
    updates: number,
    workers: number,
    learningRate: number,
    staleness: number,
): HogwildResult {
    const d = features[0]?.length ?? 0;
    const n = features.length;
    const workerCount = Math.max(1, Math.floor(workers));
    const lag = Math.max(0, Math.floor(staleness));
    let params = new Array<number>(d).fill(0);
    const history: number[][] = [params.slice()];
    const events: HogwildEvent[] = [];
    const initialLoss = squaredLoss(features, labels, params);

    for (let t = 0; t < updates; t += 1) {
        const worker = t % workerCount;
        const sample = (t * 7 + worker * 3) % n;
        const staleFrom = Math.max(0, t - lag);
        const stale = history[staleFrom] ?? params;
        const x = features[sample] ?? [];
        const residual = dot(stale, x) - (labels[sample] ?? 0);
        const gradient = x.map((value) => 2 * residual * value);
        const next = params.map((value, j) => value - learningRate * (gradient[j] ?? 0));
        const nextLoss = squaredLoss(features, labels, next);
        // stop on divergence so an oversized feature cannot push the run to Infinity
        if (!next.every((value) => Number.isFinite(value)) || !Number.isFinite(nextLoss)) {
            break;
        }
        params = next;
        history.push(params.slice());
        events.push({
            update: t,
            worker,
            sample,
            staleFrom,
            gradient,
            params: params.slice(),
            loss: nextLoss,
        });
    }

    const optimum = leastSquaresOptimum(features, labels);
    const finalLoss = squaredLoss(features, labels, params);
    const optimumLoss = squaredLoss(features, labels, optimum);
    return {
        events,
        params,
        history,
        loss: Number.isFinite(finalLoss) ? finalLoss : initialLoss,
        initialLoss,
        optimum,
        optimumLoss: Number.isFinite(optimumLoss) ? optimumLoss : initialLoss,
    };
}

function makeBars(params: number[], active: number): VisualEntity[] {
    return params.map((value, index) => {
        const state: EntityState = index === active ? "active" : "idle";
        return {
            id: `weight-${index}`,
            type: "bar" as const,
            label: `w${index} = ${value.toFixed(4)}`,
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            features?: number[][];
            labels?: number[];
            updates?: number;
            workers?: number;
            learningRate?: number;
            staleness?: number;
        } | null) ?? {};
    const features =
        Array.isArray(task.features) && task.features.length > 0
            ? task.features.map((row) =>
                  Array.isArray(row) ? row.map((value) => Number(value) || 0) : [],
              )
            : [
                  [1, 0],
                  [0, 1],
                  [1, 1],
                  [2, 1],
                  [1, 2],
                  [2, 2],
              ];
    const labels =
        Array.isArray(task.labels) && task.labels.length === features.length
            ? task.labels.map((value) => Number(value) || 0)
            : [1, 2, 3, 4, 5, 6];
    const updates = Math.min(120, Math.max(1, Math.floor(Number(task.updates ?? 100)) || 100));
    const workers = Math.min(8, Math.max(1, Math.floor(Number(task.workers ?? 4)) || 4));
    const learningRate = Math.max(1e-4, Number(task.learningRate ?? 0.04) || 0.04);
    const staleness = Math.max(0, Math.floor(Number(task.staleness ?? 2)) || 2);
    const result = hogwildSgd(features, labels, updates, workers, learningRate, staleness);
    const base = {
        updates,
        workers,
        learningRate,
        staleness,
        samples: features.length,
        features: features[0]?.length ?? 0,
        loss: result.loss,
        initialLoss: result.initialLoss,
        optimum: result.optimum,
        optimumLoss: result.optimumLoss,
    };

    const zeros = new Array<number>(features[0]?.length ?? 1).fill(0);
    let step = 0;
    yield {
        stepNumber: step++,
        entities: makeBars(zeros, -1),
        edges: [],
        description: `Start from zero weights with loss ${result.initialLoss.toFixed(4)} on ${features.length} samples.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { ...base, update: -1, params: zeros },
    };
    yield {
        stepNumber: step++,
        entities: makeBars(zeros, -1),
        edges: [],
        description: `Split ${updates} updates across ${workers} lock-free workers with staleness ${staleness}.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { ...base, update: -1, params: zeros, workers },
    };

    for (const event of result.events) {
        const partial = {
            ...base,
            update: event.update,
            worker: event.worker,
            sample: event.sample,
            params: event.params,
            gradient: event.gradient,
            loss: event.loss,
        };
        yield {
            stepNumber: step++,
            entities: makeBars(event.params, -1),
            edges: [],
            description: `Update ${event.update}: worker ${event.worker} picks sample ${event.sample}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { ...partial, phase: "sample" },
        };
        if (event.update === 0) {
            yield {
                stepNumber: step++,
                entities: makeBars(event.params, -1),
                edges: [],
                description: `Worker reads the shared weights; the copy is from update ${event.staleFrom}.`,
                codeLineNumber: 3,
                layout: "array",
                meta: { ...partial, staleFrom: event.staleFrom, phase: "read" },
            };
        }
        yield {
            stepNumber: step++,
            entities: makeBars(result.history[event.update] ?? event.params, -1),
            edges: [],
            description: `Gradient from the stale copy is [${event.gradient.map((g) => g.toFixed(3)).join(", ")}].`,
            codeLineNumber: 4,
            layout: "array",
            meta: { ...partial, staleFrom: event.staleFrom, phase: "gradient" },
        };
        yield {
            stepNumber: step++,
            entities: makeBars(event.params, event.update % (features[0]?.length ?? 1)),
            edges: [],
            description: `Apply the scaled gradient without a lock: weights [${event.params.map((p) => p.toFixed(4)).join(", ")}], loss ${event.loss.toFixed(4)}.`,
            codeLineNumber: 5,
            layout: "array",
            meta: { ...partial, staleFrom: event.staleFrom, phase: "update" },
        };
        if (event.update === updates - 1) {
            yield {
                stepNumber: step++,
                entities: makeBars(event.params, -1),
                edges: [],
                description: `${updates} updates exhausted; the shared weights are [${event.params.map((p) => p.toFixed(4)).join(", ")}].`,
                codeLineNumber: 6,
                layout: "array",
                meta: { ...partial, phase: "exhausted" },
            };
        }
    }

    yield {
        stepNumber: step,
        entities: makeBars(result.params, -1),
        edges: [],
        description: `Done: loss ${result.loss.toFixed(4)} versus optimum ${result.optimumLoss.toFixed(4)} at [${result.optimum.map((v) => v.toFixed(3)).join(", ")}].`,
        codeLineNumber: 7,
        layout: "array",
        meta: { ...base, update: updates, params: result.params, done: true },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Several cooks share one recipe card. Each reads it, adjusts a spice based on the dish in front of them, and writes the new amount back. Nobody locks the card, so occasionally a cook adjusts from a slightly old reading. On big sparse recipes the odds of two cooks touching the same line at once are low, and the shared card still converges to a good seasoning.",
        invariants: [
            "Every update reads some snapshot from the recent past and writes the parameters atomically per coordinate.",
            "The parameter history stores the exact shared value after every update.",
            "The gradient of the squared loss at a snapshot is twice the residual times the sample features.",
        ],
        correctness:
            "For a convex least-squares objective the exact optimum solves the normal equations. Each update is a descent step on the gradient computed at a bounded-staleness snapshot, so the expected direction points downhill as long as the learning rate is below the stability limit set by the largest Hessian eigenvalue. The tests recompute every gradient from the stored history and compare the final weights with the exact optimum.",
        complexityRationale:
            "Each update evaluates one sample (O(features)) and touches every parameter, so U updates cost O(U times features). Keeping the history of parameters for staleness lookup costs O(U times features) space.",
        uses: [
            "Lock-free training of sparse linear and logistic models on multicore machines",
            "Shared-memory parallel stochastic gradient descent",
            "Teaching bounded-staleness concurrency models",
        ],
        references: [
            "Recht, Re, Wright, and Niu, Hogwild!: A Lock-Free Approach to Parallelizing Stochastic Gradient Descent, 2011",
            "Niu, Recht, Re, Wright, and Niu, Hogwild! in practice, 2011",
        ],
        workedExample:
            "With feature [2, 2], label 6, and zero weights, the residual is minus six, so the gradient is twice that times the features, [-24, -24]. A learning rate of 0.02 moves both weights up by 0.48, reducing the loss.",
    },
    id: "hogwild-async-sgd",
    name: "Hogwild Async SGD",
    category: "parallel-distributed",
    complexity: { time: "O(updates * features)", space: "O(updates * features)" },
    defaultInput: {
        features: [
            [1, 0],
            [0, 1],
            [1, 1],
            [2, 1],
            [1, 2],
            [2, 2],
        ],
        labels: [1, 2, 3, 4, 5, 6],
        updates: 100,
        workers: 4,
        learningRate: 0.04,
        staleness: 2,
    },
    visualType: "array",
    run,
    pseudocode: [
        "initialize the shared parameter vector to zero",
        "split the data and the update budget across workers",
        "each worker picks a sample without locking",
        "read the shared parameters, possibly a stale copy",
        "compute the gradient of the squared loss at that copy",
        "subtract the scaled gradient from the shared parameters",
        "repeat until the update budget is exhausted",
        "done: report the final parameters and loss",
    ],
};

export default module;
