/**
 * shuffle-sharding.ts - Shuffle Sharding for Blast-Radius Isolation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Instead of giving each tenant a fixed slice of workers, shuffle sharding
 * assigns every tenant its own random subset of k workers out of n. Two
 * tenants then share a worker only with probability about k/n, so a single
 * worker failure affects a small, scattered set of tenants rather than one
 * contiguous block. The approach trades some capacity efficiency for much
 * smaller correlated failures.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(tenants * shardSize) expected for the assignments
 *   Space: O(tenants * shardSize) for the stored shards
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per tenant shows its shard size and assigned workers.
 *   - The tenant being assigned is yellow.
 *   - Tenants hit by the failed worker turn red.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Deterministic linear congruential generator. */
function makeRandom(seed: number): () => number {
    let state = seed;
    return () => {
        state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff;
        return state / 0x7fffffff;
    };
}

/** Choose k distinct workers for one tenant. */
function drawShard(random: () => number, workers: number, size: number): number[] {
    const chosen = new Set<number>();
    while (chosen.size < Math.min(size, workers)) {
        chosen.add(Math.floor(random() * workers) % workers);
    }
    return [...chosen].sort((a, b) => a - b);
}

/** Probability that two independent shards of size k share at least one worker. */
function overlapProbability(workers: number, size: number): number {
    const k = Math.min(size, workers);
    if (workers - k < k) return 1;
    let miss = 1;
    for (let i = 0; i < k; i += 1) {
        miss *= (workers - k - i) / (workers - i);
    }
    return 1 - miss;
}

function makeBars(
    shards: number[][],
    state: EntityState,
    active: number,
    affected: Set<number>,
): VisualEntity[] {
    return shards.map((shard, index) => ({
        id: `tenant-${index}`,
        type: "bar" as const,
        label: `T${index}:{${shard.join(",")}}`,
        value: shard.length,
        state: index === active ? "active" : affected.has(index) ? "error" : state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { tenant: index, shard: shard.join(",") },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            workers?: number;
            shardSize?: number;
            tenants?: number;
            failedWorker?: number;
            seed?: number;
        } | null) ?? {};
    const workers = Math.max(2, Math.min(16, Math.floor(task.workers ?? 8)));
    const shardSize = Math.max(1, Math.min(workers, Math.floor(task.shardSize ?? 2)));
    const tenants = Math.max(2, Math.min(12, Math.floor(task.tenants ?? 4)));
    const random = makeRandom(task.seed ?? 12345);

    const shards: number[][] = Array.from({ length: tenants }, () => []);
    const affected = new Set<number>();
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeBars(shards, "idle", -1, affected),
        edges: [],
        description: `Assigning ${shardSize} of ${workers} workers to each of ${tenants} tenants.`,
        codeLineNumber: 0,
        layout: "array",
        meta: {
            workers,
            shardSize,
            tenants,
            overlapProbability: overlapProbability(workers, shardSize),
        },
    };
    step += 1;

    for (let tenant = 0; tenant < tenants; tenant += 1) {
        shards[tenant] = drawShard(random, workers, shardSize);
        yield {
            stepNumber: step,
            entities: makeBars(shards, "visited", tenant, affected),
            edges: [],
            description: `Tenant ${tenant} draws shard {${shards[tenant].join(",")}}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { tenant, shard: shards[tenant].join(",") },
        };
        step += 1;
    }

    const failedWorker = Math.floor(task.failedWorker ?? shards[0]?.[0] ?? 0) % workers;
    for (let tenant = 0; tenant < tenants; tenant += 1) {
        if (shards[tenant].includes(failedWorker)) affected.add(tenant);
    }
    yield {
        stepNumber: step,
        entities: makeBars(shards, "idle", -1, affected),
        edges: [],
        description: `Worker ${failedWorker} fails, so every tenant whose shard contains it is marked.`,
        codeLineNumber: 2,
        layout: "array",
        meta: { failedWorker, affected: [...affected].join(",") },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(shards, "idle", -1, affected),
        edges: [],
        description: `Blast radius: ${affected.size} of ${tenants} tenants are affected by one worker failure.`,
        codeLineNumber: 3,
        layout: "array",
        meta: { affectedCount: affected.size, tenants },
    };
    step += 1;

    const contiguousAffected = new Set<number>();
    for (let tenant = 0; tenant < tenants; tenant += 1) {
        const block: number[] = [];
        for (let j = 0; j < shardSize; j += 1) block.push((tenant * shardSize + j) % workers);
        if (block.includes(failedWorker)) contiguousAffected.add(tenant);
    }
    yield {
        stepNumber: step,
        entities: makeBars(shards, "idle", -1, affected),
        edges: [],
        description: `Contiguous shards would put ${contiguousAffected.size} tenants behind the same failed worker.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { contiguousAffected: contiguousAffected.size, shuffleAffected: affected.size },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(shards, "sorted", -1, affected),
        edges: [],
        description: `Done: shuffle sharding scatters the failure across ${affected.size} tenant(s).`,
        codeLineNumber: 5,
        layout: "array",
        meta: { tenants, affectedCount: affected.size, failedWorker },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Give every tenant a random handful of workers instead of a fixed block. Because the subsets are drawn independently, two tenants rarely share a worker, so one crashed worker takes down a few scattered tenants rather than an entire neighborhood. The overlap probability depends only on the shard size and the worker count.",
        invariants: [
            "Each tenant holds exactly shardSize distinct workers.",
            "A tenant is affected by a failure exactly when its shard contains the failed worker.",
            "The expected fraction of tenants sharing a worker with any fixed tenant is about shardSize/workers.",
        ],
        correctness:
            "For two independent shards of size k from n workers, the probability of no overlap is the product over i of (n-k-i)/(n-i), so the overlap probability is one minus that product. A failed worker hits exactly the tenants whose shard contains it, and independence bounds the expected number of such tenants by the number of workers times the overlap probability.",
        complexityRationale:
            "Drawing k distinct workers per tenant takes expected O(k) samples when k is small relative to n, so all assignments cost O(tenants * k). Storing the shards costs the same.",
        uses: [
            "Limiting blast radius in multi-tenant cloud services",
            "Partitioning capacity in cell-based architectures",
            "Reducing correlated failures in distributed queues",
        ],
        references: [
            "Roshan, Shuffle Sharding, 2018",
            "AWS, Shuffle Sharding in Route 53",
            "Wikipedia, Shuffle sharding",
        ],
        workedExample:
            "With 8 workers and shards of size 2, two tenants share a worker with probability 1 - (6/8)(5/7) = 0.464. A single failed worker is expected to touch only a fraction of tenants close to 2/8, instead of a whole contiguous block.",
    },
    id: "shuffle-sharding",
    name: "Shuffle Sharding",
    category: "production-systems",
    complexity: { time: "O(tenants * shardSize)", space: "O(tenants * shardSize)" },
    defaultInput: { workers: 8, shardSize: 2, tenants: 4, seed: 12345 },
    visualType: "array",
    run,
    pseudocode: [
        "read the worker count, shard size, and tenant count",
        "for each tenant draw a random subset of workers as its shard",
        "when a worker fails, mark every tenant assigned to it",
        "count the affected tenants to measure the blast radius",
        "compare with contiguous shards where neighbors fail together",
        "done: report assignments and the affected count",
    ],
};

export default module;
