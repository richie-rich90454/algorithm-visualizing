/**
 * parameter-server.ts - Parameter Server Training Architecture
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A parameter server splits a model's parameters across server shards while
 * workers compute gradients on local data. In each round every worker pulls
 * the current parameters, evaluates a local gradient, and pushes it back.
 * The server averages the pushed gradients and applies one learning-rate
 * step to every parameter. Workers may hold different local targets, but the
 * averaged gradient points at the shared objective, so the parameters
 * converge to the common target.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(rounds * workers * dimensions)
 *   Space: O(dimensions) on the server plus O(workers * dimensions) gradients
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per parameter dimension, labeled with its current value.
 *   - Bars are highlighted while their gradient is computed or applied.
 *   - Shard ownership is recorded in each bar's metadata.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Task {
    targets?: number[];
    workers?: number;
    shards?: number;
    rounds?: number;
    learningRate?: number;
}

/** Build the parameter bars for the current vector. */
function makeBars(parameters: number[], shards: number, state: EntityState): VisualEntity[] {
    return parameters.map((value, index) => ({
        id: `param-${index}`,
        type: "bar" as const,
        label: `x${index}=${value.toFixed(3)}`,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, shard: index % Math.max(1, shards) },
    }));
}

/** The parameter server generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const targets =
        Array.isArray(task.targets) && task.targets.length > 0
            ? task.targets.map((v) => Number(v) || 0)
            : [1, -1, 2];
    const workers = Math.max(1, Math.min(8, Math.floor(task.workers ?? 3)));
    const shards = Math.max(1, Math.min(8, Math.floor(task.shards ?? 2)));
    const rounds = Math.max(1, Math.min(60, Math.floor(task.rounds ?? 10)));
    const learningRate = Math.max(0.01, Math.min(1.5, Number(task.learningRate ?? 0.35)));
    const dimensions = targets.length;

    const parameters = new Array<number>(dimensions).fill(0.5);
    const objective = (v: number[]): number =>
        0.5 * v.reduce((sum, value, i) => sum + (value - (targets[i] ?? 0)) ** 2, 0);

    const localTarget = (worker: number, dimension: number): number => {
        const centered = worker - (workers - 1) / 2;
        const shape = (dimension % 3) - 1;
        return (targets[dimension] ?? 0) + centered * shape * 0.25;
    };

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars(parameters, shards, "idle"),
        edges: [],
        description: `Server holds ${dimensions} parameter(s) across ${shards} shard(s); ${workers} worker(s) are attached.`,
        codeLineNumber: 0,
        layout: "array",
        meta: {
            parameters: [...parameters],
            targets: [...targets],
            workers,
            shards,
            round: 0,
            loss: objective(parameters),
        },
    };
    step += 1;

    for (let round = 1; round <= rounds; round += 1) {
        yield {
            stepNumber: step,
            entities: makeBars(parameters, shards, "idle"),
            edges: [],
            description: `Round ${round}: workers pull parameters ${parameters.map((v) => v.toFixed(3)).join(", ")}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: {
                parameters: [...parameters],
                targets: [...targets],
                workers,
                shards,
                round,
                loss: objective(parameters),
            },
        };
        step += 1;

        const gradients: number[][] = [];
        for (let w = 0; w < workers; w += 1) {
            gradients.push(parameters.map((value, d) => value - localTarget(w, d)));
        }
        yield {
            stepNumber: step,
            entities: makeBars(parameters, shards, "comparing"),
            edges: [],
            description: `Each of ${workers} worker(s) computed ${dimensions} local gradient component(s).`,
            codeLineNumber: 2,
            layout: "array",
            meta: {
                parameters: [...parameters],
                targets: [...targets],
                workers,
                shards,
                round,
                gradients,
                loss: objective(parameters),
            },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeBars(parameters, shards, "comparing"),
            edges: [],
            description: `Workers push ${workers * dimensions} gradient value(s) to the owning shards.`,
            codeLineNumber: 2,
            layout: "array",
            meta: {
                parameters: [...parameters],
                targets: [...targets],
                workers,
                shards,
                round,
                pushed: workers * dimensions,
                loss: objective(parameters),
            },
        };
        step += 1;

        const average = new Array<number>(dimensions).fill(0);
        for (let d = 0; d < dimensions; d += 1) {
            for (let w = 0; w < workers; w += 1)
                average[d] = (average[d] ?? 0) + (gradients[w]?.[d] ?? 0) / workers;
        }
        yield {
            stepNumber: step,
            entities: makeBars(parameters, shards, "comparing"),
            edges: [],
            description: `Server averages the gradients to ${average.map((v) => v.toFixed(3)).join(", ")}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: {
                parameters: [...parameters],
                targets: [...targets],
                workers,
                shards,
                round,
                averageGradient: average,
                loss: objective(parameters),
            },
        };
        step += 1;

        for (let d = 0; d < dimensions; d += 1)
            parameters[d] = (parameters[d] ?? 0) - learningRate * (average[d] ?? 0);
        yield {
            stepNumber: step,
            entities: makeBars(parameters, shards, "sorted"),
            edges: [],
            description: `Apply a step of ${learningRate}: parameters are now ${parameters.map((v) => v.toFixed(3)).join(", ")}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: {
                parameters: [...parameters],
                targets: [...targets],
                workers,
                shards,
                round,
                learningRate,
                loss: objective(parameters),
            },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeBars(parameters, shards, "sorted"),
            edges: [],
            description: `Round ${round} of ${rounds} complete with loss ${objective(parameters).toExponential(2)}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: {
                parameters: [...parameters],
                targets: [...targets],
                workers,
                shards,
                round,
                rounds,
                loss: objective(parameters),
            },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeBars(parameters, shards, "sorted"),
        edges: [],
        description: `Done: final parameters ${parameters.map((v) => v.toFixed(4)).join(", ")} with loss ${objective(parameters).toExponential(2)}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: {
            parameters: [...parameters],
            targets: [...targets],
            workers,
            shards,
            round: rounds,
            loss: objective(parameters),
        },
    };
}

/** The parameter server module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Big models do not fit comfortably on one machine, so the parameters are split across server shards while many workers train in parallel. Workers only need the current values to compute gradients; the server only needs the gradients to take the next step. The star-shaped exchange keeps every worker synchronized on a shared objective even when each sees different local data.",
        invariants: [
            "Every parameter dimension belongs to exactly one shard, computed as dimension modulo shard count.",
            "Each round applies one averaged gradient, not one gradient per worker.",
            "The parameter vector has a fixed length throughout the run.",
        ],
        correctness:
            "The averaged gradient equals the gradient of the shared quadratic objective because the worker-specific target offsets are symmetric around the true target and cancel in the mean. A gradient step with learning rate below two contracts the error by the factor one minus the rate, so the parameters converge to the common target. Sharding changes only where a value is stored, not the arithmetic performed on it.",
        complexityRationale:
            "Each round touches every dimension once per worker for the gradients and once for the update, so the cost is O(rounds * workers * dimensions). The server stores O(dimensions) parameters and the round's gradients take O(workers * dimensions) space.",
        uses: [
            "Distributed training of large machine-learning models",
            "Federated learning with sharded model state",
            "Asynchronous and stale-gradient variants in production clusters",
            "Teaching push-pull synchronization patterns",
        ],
        references: [
            "Smola and Narayanamurthy, An Architecture for Parallel Topic Models, VLDB 2010",
            "Li et al., Parameter Server for Distributed Machine Learning, NeurIPS workshop 2013",
        ],
        workedExample:
            "With targets 1, -1, 2 and three workers, each worker offsets a dimension by minus 0.25, zero, or plus 0.25. Averaging their gradients cancels the offsets and leaves the gradient of the true objective, so the shared parameters move toward 1, -1, 2 regardless of the local disagreement.",
    },
    id: "parameter-server",
    name: "Parameter Server",
    category: "parallel-distributed",
    complexity: { time: "O(rounds * workers * dimensions)", space: "O(workers * dimensions)" },
    defaultInput: { targets: [1, -1, 2], workers: 3, shards: 2, rounds: 10, learningRate: 0.35 },
    visualType: "array",
    run,
    pseudocode: [
        "initialize the parameters on the server shards",
        "each worker pulls the current parameters",
        "workers push gradients back to the server",
        "the server updates every parameter by a learning-rate step",
        "repeat until the round budget is spent",
        "done: report the final parameters",
    ],
};

export default module;
