/**
 * zero-optimizer-sharding.ts - ZeRO Memory Sharding for Data Parallelism
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Data parallelism replicates the whole model on every rank: parameters,
 * gradients, and optimizer states. ZeRO removes that redundancy in stages.
 * Stage 1 shards the optimizer states (master weights, momentum, variance),
 * stage 2 also shards the gradients, and stage 3 also shards the parameters.
 * Each rank owns one slice and reconstructs what it needs on demand: parameters
 * are all-gathered before the forward pass and gradients are reduce-scattered
 * after the backward pass. Memory per rank drops roughly by the number of
 * sharded components divided by the rank count.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(P) local work per rank plus collective communication
 *   Space: O(P / R) per rank at stage 3 for P parameters and R ranks
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Grid rows are ranks and columns are parameters.
 *   - A cell lists the components a rank owns for that parameter:
 *     P (parameter), G (gradient), O (optimizer state).
 *   - ACTIVE marks the rank touched by the current step; meta reports the
 *     per-rank memory and the parameter vector.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_PARAMS = [0.5, -0.4, 0.3, -0.2, 0.1, 0.6, -0.5, 0.2];
const OPTIMIZER_SLOTS = 3;

function shardCount(total: number, ranks: number, sharded: boolean): number {
    return sharded ? total / ranks : total;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { ranks?: number; stage?: number; learningRate?: number; params?: number[]; targets?: number[] } | null) ?? {};
    const ranks = typeof task.ranks === "number" && Number.isInteger(task.ranks) && task.ranks > 0
        ? Math.min(task.ranks, 8)
        : 4;
    const stage = typeof task.stage === "number" && Number.isInteger(task.stage)
        ? Math.max(0, Math.min(3, task.stage))
        : 3;
    const learningRate = typeof task.learningRate === "number" && Number.isFinite(task.learningRate)
        ? task.learningRate
        : 0.1;
    const params = Array.isArray(task.params) && task.params.length > 0
        ? task.params.map((value) => (Number.isFinite(value) ? value : 0))
        : [...DEFAULT_PARAMS];
    const targets = Array.isArray(task.targets) && task.targets.length === params.length
        ? task.targets.map((value) => (Number.isFinite(value) ? value : 0))
        : params.map(() => 0);
    const count = params.length;

    const gradients = params.map((value, index) => value - (targets[index] ?? 0));
    const updated = params.map((value, index) => value - learningRate * (value - (targets[index] ?? 0)));

    const paramSharded = stage >= 3;
    const gradSharded = stage >= 2;
    const optimizerSharded = stage >= 1;

    const owns = (rank: number, parameter: number, component: "P" | "G" | "O"): boolean => {
        const sharded = component === "P" ? paramSharded : component === "G" ? gradSharded : optimizerSharded;
        return !sharded || parameter % ranks === rank;
    };

    const memoryPerRank =
        shardCount(count, ranks, paramSharded) +
        shardCount(count, ranks, gradSharded) +
        shardCount(OPTIMIZER_SLOTS * count, ranks, optimizerSharded);
    const baselineMemory = count * (1 + 1 + OPTIMIZER_SLOTS);

    let step = 0;
    let activeRank = -1;
    let operation = "init";
    let visible = params.map(() => false);

    const cells = (): VisualEntity[] => {
        const entities: VisualEntity[] = [];
        for (let rank = 0; rank < ranks; rank += 1) {
            for (let parameter = 0; parameter < count; parameter += 1) {
                const components = (["P", "G", "O"] as const).filter((component) => owns(rank, parameter, component));
                const label = components.length > 0 ? components.join("") : "-";
                let state: EntityState = components.length > 0 ? "sorted" : "idle";
                if (rank === activeRank) state = "active";
                if (rank === activeRank && components.length === 0) state = "comparing";
                entities.push({
                    id: `cell-${rank}-${parameter}`,
                    type: "cell",
                    label,
                    value: components.length,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: rank, col: parameter, components: label },
                });
            }
        }
        return entities;
    };

    const meta = (line: number) => ({
        rows: ranks,
        cols: count,
        ranks,
        stage,
        parameterCount: count,
        memoryPerRank,
        baselineMemory,
        totalMemory: memoryPerRank * ranks,
        shardedParameters: paramSharded,
        shardedGradients: gradSharded,
        shardedOptimizer: optimizerSharded,
        paramsBefore: params,
        gradients,
        paramsAfter: updated,
        learningRate,
        operation,
        visibleParams: visible.filter(Boolean).length,
        line,
    });

    const emit = (description: string, codeLineNumber: number): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: cells(),
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: meta(codeLineNumber),
        };
        step += 1;
        return frame;
    };

    yield emit(`Stage ${stage} over ${ranks} data-parallel ranks and ${count} parameters.`, 0);

    if (stage >= 1) {
        activeRank = -1;
        operation = "shard-optimizer";
        yield emit(`Stage 1: optimizer states are split across ranks, ${(OPTIMIZER_SLOTS * count / ranks).toFixed(2)} slots per rank.`, 1);
    }
    if (stage >= 2) {
        operation = "shard-gradients";
        yield emit(`Stage 2: gradients are split too, ${(count / ranks).toFixed(2)} gradient slots per rank.`, 2);
    }
    if (stage >= 3) {
        operation = "shard-parameters";
        yield emit(`Stage 3: parameters are split as well, ${(count / ranks).toFixed(2)} parameter slots per rank.`, 3);
    }

    activeRank = 0;
    operation = "all-gather-forward";
    visible = params.map(() => true);
    yield emit(`Forward pass: all-gather parameter shards so every layer sees the full ${count}-parameter vector.`, 4);

    operation = "backward";
    yield emit(`Backward pass: each rank computes gradients for the parameters it processed; gradient vector ${gradients.map((g) => g.toFixed(2)).join(", ")}.`, 5);

    if (stage >= 2) {
        operation = "reduce-scatter";
        visible = params.map((_, index) => index % ranks === activeRank);
        yield emit(`Reduce-scatter: sum the full gradients and leave each rank with its own ${(count / ranks).toFixed(2)}-slot shard.`, 6);
    }

    if (stage >= 1) {
        operation = "optimizer-step";
        yield emit(`Optimizer step: rank ${activeRank} updates only the master weights, momentum, and variance it owns.`, 7);
    }

    operation = "all-gather-after";
    visible = params.map(() => true);
    yield emit(`All-gather the updated shards: ${updated.map((value) => value.toFixed(3)).join(", ")}.`, 8);

    activeRank = -1;
    operation = "done";
    yield emit(
        `Done: ${memoryPerRank.toFixed(2)} memory slots per rank versus ${baselineMemory} when fully replicated.`,
        9,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Every data-parallel rank already runs the same model, so keeping a full copy of the parameters, gradients, and optimizer states everywhere is wasteful. ZeRO notices that each rank only needs its own slice of the optimizer work. It shards that state, then uses collectives to rebuild the full parameters just in time for the forward pass and to scatter gradients back after the backward pass. The math of the training step is unchanged; only the ownership of the bytes changes.",
        invariants: [
            "Every parameter, gradient, and optimizer slot is owned by exactly one rank once its component is sharded.",
            "The all-gathered parameter vector equals the concatenation of the rank shards in rank order.",
            "The optimizer update applied to each shard is the same update a replicated rank would apply.",
            "Memory per rank is non-increasing as the stage increases.",
        ],
        correctness:
            "Sharding only changes where a value lives, not the value itself. Before the forward pass every rank obtains the full parameter vector by gathering the shards. Gradients are summed by reduce-scatter, so each rank's shard equals the corresponding entry of the full gradient. Each rank then applies the same elementwise optimizer update to its own entries, and the final all-gather reassembles exactly the vector a replicated implementation would produce.",
        complexityRationale:
            "With P parameters and R ranks, stage 3 stores P/R parameters, P/R gradients, and 3P/R optimizer slots per rank, so memory is 5P/R instead of 5P. Local computation stays O(P/R) per rank; the cost moves into all-gather and reduce-scatter communication, which is O(P) data per collective.",
        uses: [
            "Training large language models on clusters of memory-limited accelerators",
            "Combining with pipeline and tensor parallelism in 3D parallelism",
            "Reducing optimizer memory without changing the model math",
        ],
        references: [
            "Rajbhandari et al., ZeRO: Memory Optimizations Toward Training Trillion Parameter Models, SC 2020",
            "Ren et al., ZeRO-Offload: Democratizing Billion-Scale Model Training, USENIX ATC 2021",
        ],
        workedExample:
            "With 8 parameters, 4 ranks, and 3 optimizer slots per parameter, full replication needs 40 slots per rank. Stage 1 stores 8 parameters, 8 gradients, and 6 optimizer slots for 22. Stage 2 stores 2 gradients for 16. Stage 3 stores 2 parameters and 2 gradients for 10, a quarter of the original memory.",
    },
    id: "zero-optimizer-sharding",
    name: "ZeRO Optimizer Sharding",
    category: "parallel-distributed",
    complexity: { time: "O(P / R) local", space: "O(P / R)" },
    defaultInput: { ranks: 4, stage: 3, learningRate: 0.1 },
    visualType: "grid",
    run,
    pseudocode: [
        "partition the model state across data-parallel ranks by stage",
        "stage 1 shards only the optimizer states",
        "stage 2 also shards the gradients",
        "stage 3 also shards the parameters",
        "before the forward pass, all-gather the parameters each layer needs",
        "run forward and backward to produce the full gradients",
        "reduce-scatter the gradients so each rank keeps its shard",
        "each rank updates only the optimizer states it owns",
        "all-gather the updated parameter shards for the next step",
        "done: report per-rank memory and the updated parameter vector",
    ],
};

export default module;
