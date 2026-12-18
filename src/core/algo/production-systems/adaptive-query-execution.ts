/**
 * adaptive-query-execution.ts - Adaptive Query Execution
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A query optimizer builds a plan from statistics that are often stale. With
 * adaptive query execution the engine keeps the plan but revises it at
 * materialization points: once the scan has counted the real rows it can swap
 * a broadcast join for a shuffled sort-merge join (or the reverse), coalesce
 * tiny partitions, and split a skewed one. This module replays that decision on
 * a fixed partition layout so the rewrite is visible step by step.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(p) to inspect and rewrite p partitions
 *   Space: O(p) for the partition sizes
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The tree holds the scan, the join, the aggregate, and the scan output
 *     partitions.
 *   - The join node changes label when the strategy is rewritten.
 *   - Merged partitions turn red, split partitions turn purple, and the rest
 *     stay green.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface AqeInput {
    partitions?: number[];
    broadcastThreshold?: number;
    targetRows?: number;
    estimatedRows?: number;
}

const DEFAULT_PARTITIONS = [5, 1, 1, 2, 8, 1];

function makeTree(
    rows: number,
    strategy: string,
    partitions: number[],
    states: Map<string, EntityState>,
): VisualEntity[] {
    const nodes: VisualEntity[] = [
        {
            id: "scan",
            type: "node",
            label: `Scan ${rows}`,
            value: rows,
            state: states.get("scan") ?? "visited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { parentId: "root" },
        },
        {
            id: "join",
            type: "node",
            label: strategy,
            value: strategy,
            state: states.get("join") ?? "sorted",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { parentId: "scan" },
        },
        {
            id: "agg",
            type: "node",
            label: "Aggregate",
            value: 0,
            state: states.get("agg") ?? "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { parentId: "join" },
        },
    ];
    partitions.forEach((size, index) => {
        nodes.push({
            id: `p-${index}`,
            type: "node",
            label: `P${index}:${size}`,
            value: size,
            state: states.get(`p-${index}`) ?? "visited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { parentId: "scan", partition: index, size },
        });
    });
    return nodes;
}

function mergeSmall(partitions: number[], target: number): number[] {
    const merged: number[] = [];
    let current = 0;
    for (const size of partitions) {
        if (current === 0) {
            current = size;
        } else if (current + size <= target) {
            current += size;
        } else {
            merged.push(current);
            current = size;
        }
    }
    if (current > 0) merged.push(current);
    return merged;
}

function splitSkewed(partitions: number[], target: number): number[] {
    const result: number[] = [];
    for (const size of partitions) {
        let remaining = size;
        while (remaining > 1.5 * target) {
            const half = Math.ceil(remaining / 2);
            result.push(half);
            remaining -= half;
        }
        result.push(remaining);
    }
    return result;
}

/** The adaptive query execution generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as AqeInput | null) ?? {};
    const partitions = Array.isArray(task.partitions)
        ? task.partitions.map((size) => Math.max(0, Math.floor(Number(size))))
        : [...DEFAULT_PARTITIONS];
    const threshold =
        typeof task.broadcastThreshold === "number" ? Math.max(1, task.broadcastThreshold) : 10;
    const target = typeof task.targetRows === "number" ? Math.max(1, task.targetRows) : 4;
    const rows = partitions.reduce((sum, size) => sum + size, 0);
    const estimate = typeof task.estimatedRows === "number" ? task.estimatedRows : 4;

    let step = 0;
    const emit = (
        description: string,
        codeLine: number,
        strategy: string,
        current: number[],
        states: Map<string, EntityState>,
        extra: Record<string, number | string | boolean>,
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeTree(rows, strategy, current, states),
            edges: [],
            description,
            codeLineNumber: codeLine,
            layout: "tree",
            meta: {
                rows,
                estimate,
                threshold,
                target,
                strategy,
                partitions: current,
                partitionCount: current.length,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    const initialStrategy = estimate <= threshold ? "Broadcast" : "SortMerge";
    yield emit(
        `Static plan built from an estimate of ${estimate} rows: ${initialStrategy} join over ${partitions.length} partitions.`,
        0,
        initialStrategy,
        partitions,
        new Map([
            ["scan", "idle"],
            ["join", "comparing"],
        ]),
        {},
    );

    yield emit(
        `Scan finished: the table actually has ${rows} rows across ${partitions.length} partitions.`,
        1,
        initialStrategy,
        partitions,
        new Map([
            ["scan", "sorted"],
            ["join", "comparing"],
        ]),
        {},
    );

    yield emit(
        `Compare ${rows} actual rows with the broadcast threshold ${threshold}.`,
        2,
        initialStrategy,
        partitions,
        new Map([
            ["scan", "sorted"],
            ["join", "comparing"],
        ]),
        { comparison: rows <= threshold ? "below" : "above" },
    );

    const strategy = rows <= threshold ? "Broadcast" : "SortMerge";
    yield emit(
        strategy === "Broadcast"
            ? "Rows fit the threshold, so keep a broadcast join and skip the shuffle."
            : "Rows exceed the threshold, so rewrite the join as a shuffled sort-merge join.",
        3,
        strategy,
        partitions,
        new Map([
            ["scan", "sorted"],
            ["join", "swapped"],
            ["agg", "idle"],
        ]),
        { switched: strategy !== initialStrategy },
    );

    const coalesced = mergeSmall(partitions, target);
    const finalPartitions = splitSkewed(coalesced, target);
    const states = new Map<string, EntityState>();
    finalPartitions.forEach((size, index) => {
        states.set(`p-${index}`, index < coalesced.length ? "visited" : "highlight");
    });
    yield emit(
        `Coalesce small partitions to ${coalesced.length} and split skew, leaving ${finalPartitions.length} partitions.`,
        4,
        strategy,
        finalPartitions,
        states,
        { coalesced: coalesced.length, skewSplit: finalPartitions.length > coalesced.length },
    );

    yield emit(
        `Rewrite the plan: ${strategy} join with ${finalPartitions.length} partitions.`,
        5,
        strategy,
        finalPartitions,
        new Map([
            ["scan", "sorted"],
            ["join", "sorted"],
            ["agg", "idle"],
        ]),
        {},
    );

    yield emit(
        "Run the rewritten plan to completion.",
        6,
        strategy,
        finalPartitions,
        new Map([
            ["scan", "sorted"],
            ["join", "sorted"],
            ["agg", "sorted"],
        ]),
        { done: true },
    );

    yield emit(
        `Done: ${strategy} join, ${finalPartitions.length} partitions, ${rows} rows.`,
        7,
        strategy,
        finalPartitions,
        new Map([
            ["scan", "sorted"],
            ["join", "sorted"],
            ["agg", "sorted"],
        ]),
        { done: true },
    );
}

/** The adaptive query execution module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "The optimizer plans before it sees any data, so its row estimates can be badly wrong. Adaptive execution waits for a materialization point, measures the real cardinality, and then rewrites the plan: a build side that is actually small can be broadcast instead of shuffled, many tiny partitions can be merged, and one huge partition can be split. The plan stops being a guess and becomes a response to what the data really looks like.",
        invariants: [
            "The total number of rows across partitions is unchanged by coalescing and splitting.",
            "Every partition has a nonnegative size.",
            "The join strategy is consistent with the measured row count and the broadcast threshold at the end.",
        ],
        correctness:
            "Coalescing merges adjacent partitions without discarding rows, and splitting divides one partition into pieces whose sizes sum to the original, so the row multiset is preserved. Choosing broadcast when the measured build side fits the threshold is valid because the side fits in memory, and choosing sort-merge otherwise is the fallback that always works with a shuffle. Because the decision uses the measured count rather than the estimate, the final plan is correct for the observed input.",
        complexityRationale:
            "Inspecting and rewriting the partition list touches each partition a constant number of times, so the rewrite costs O(p) time and O(p) space for the sizes. The join itself dominates the running time; this module visualizes only the planning decisions around it.",
        uses: [
            "Apache Spark adaptive query execution",
            "Databricks and Trino runtime plan reoptimization",
            "Any engine that switches join strategies after a build-side size is known",
        ],
        references: [
            "Kossmann and Markl, Adaptive Query Processing, 2000",
            "Apache Spark, Adaptive Query Execution documentation",
            "Armbrust et al., Spark SQL: Relational Data Processing in Spark, SIGMOD 2015",
        ],
        workedExample:
            "With partitions 5, 1, 1, 2, 8, 1 the estimate is 4 rows, so the static plan broadcasts. The scan finds 18 rows, above the threshold of 10, so the join becomes sort-merge. Coalescing to a target of 4 rows gives 5, 4, 8, 1, and splitting the 8 gives 5, 4, 4, 4, 1: still 18 rows, now in five balanced partitions.",
    },
    id: "adaptive-query-execution",
    name: "Adaptive Query Execution",
    category: "production-systems",
    complexity: { time: "O(partitions)", space: "O(partitions)" },
    defaultInput: {
        partitions: [...DEFAULT_PARTITIONS],
        broadcastThreshold: 10,
        targetRows: 4,
        estimatedRows: 4,
    },
    visualType: "tree",
    run,
    pseudocode: [
        "start from the plan built on estimated statistics",
        "execute the scan and count the actual rows",
        "compare the actual count with the broadcast threshold",
        "choose broadcast when small, sort-merge otherwise",
        "coalesce small partitions and split any skewed partition",
        "rewrite the plan with the runtime statistics",
        "execute the rewritten plan",
        "done: report the final strategy and partition count",
    ],
};

export default module;
