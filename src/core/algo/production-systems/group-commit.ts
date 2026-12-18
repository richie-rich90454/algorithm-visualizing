/**
 * group-commit.ts - Group Commit
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A durable commit needs a flush, and a flush is expensive. If every
 * transaction flushes alone, throughput is one commit per disk latency.
 * Group commit lets the first waiting transaction become the leader: it starts
 * one flush for the whole queue, every transaction that arrived before that
 * flush finishes commits together when it returns, and the next leader starts
 * after that. Durability is unchanged, but the number of flushes drops and
 * waiting transactions share a single latency.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n transactions   Space: O(n) for the schedule
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One row per transaction with arrival, ungrouped finish, and grouped finish.
 *   - The active batch is highlighted while it flushes.
 *   - The final frame compares flush counts.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

export interface GroupCommitBatch {
    members: number[];
    start: number;
    finish: number;
}

export interface GroupCommitResult {
    arrivals: number[];
    noGroup: number[];
    group: number[];
    batches: GroupCommitBatch[];
    fsyncsNoGroup: number;
    fsyncsGroup: number;
}

/** Schedule commits with and without batching on a single flush device. */
export function simulateGroupCommit(arrivals: number[], latency: number): GroupCommitResult {
    const times = arrivals.map((value) => Math.max(0, Math.trunc(value)));
    const flush = Math.max(1, Math.trunc(latency));
    const noGroup: number[] = [];
    let clock = 0;
    for (const arrival of times) {
        clock = Math.max(clock, arrival) + flush;
        noGroup.push(clock);
    }

    const group: number[] = Array.from({ length: times.length }, () => 0);
    const batches: GroupCommitBatch[] = [];
    let index = 0;
    clock = 0;
    while (index < times.length) {
        const start = Math.max(clock, times[index] ?? 0);
        let end = index;
        while (end < times.length && (times[end] ?? 0) <= start) end += 1;
        const finish = start + flush;
        const members: number[] = [];
        for (let i = index; i < end; i += 1) {
            group[i] = finish;
            members.push(i);
        }
        batches.push({ members, start, finish });
        clock = finish;
        index = end;
    }

    return {
        arrivals: times,
        noGroup,
        group,
        batches,
        fsyncsNoGroup: times.length,
        fsyncsGroup: batches.length,
    };
}

const COLUMNS = ["arrival", "no group", "group"];

function makeCells(
    result: GroupCommitResult,
    revealedNoGroup: number,
    revealedGroup: number,
    activeBatch: number,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    const batchOf = (txn: number): number =>
        result.batches.findIndex((batch) => batch.members.includes(txn));
    result.arrivals.forEach((arrival, row) => {
        const values: Array<string | number> = [
            arrival,
            row <= revealedNoGroup ? (result.noGroup[row] ?? "?") : "?",
            row <= revealedGroup && batchOf(row) >= 0 && batchOf(row) <= activeBatch
                ? (result.group[row] ?? "?")
                : "?",
        ];
        COLUMNS.forEach((column, col) => {
            const state: EntityState =
                row === revealedNoGroup && col === 1
                    ? "active"
                    : batchOf(row) === activeBatch && col === 2
                      ? "comparing"
                      : values[col] === "?"
                        ? "idle"
                        : "sorted";
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: `${column} ${values[col]}`,
                value: values[col] ?? 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        });
    });
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { arrivals?: number[]; latency?: number } | null) ?? {};
    const arrivals =
        Array.isArray(task.arrivals) && task.arrivals.length > 0
            ? task.arrivals.map((value) => Math.trunc(value))
            : [0, 2, 3, 9, 10, 11, 20];
    const latency = Math.max(1, Math.trunc(Number(task.latency ?? 4)));
    const result = simulateGroupCommit(arrivals, latency);
    const rows = arrivals.length;

    let step = 0;
    const push = (
        codeLineNumber: number,
        description: string,
        revealedNoGroup: number,
        revealedGroup: number,
        activeBatch: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeCells(result, revealedNoGroup, revealedGroup, activeBatch),
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                rows,
                cols: COLUMNS.length,
                arrivals: result.arrivals,
                noGroup: result.noGroup,
                group: result.group,
                fsyncsNoGroup: result.fsyncsNoGroup,
                fsyncsGroup: result.fsyncsGroup,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield push(
        0,
        `${rows} transactions arrive with a ${latency}-tick flush latency each.`,
        -1,
        -1,
        -1,
    );
    for (let i = 0; i < rows; i += 1) {
        yield push(
            1,
            `Without grouping, transaction ${i} finishes at ${result.noGroup[i]} after its own flush.`,
            i,
            -1,
            -1,
        );
    }

    for (let batchIndex = 0; batchIndex < result.batches.length; batchIndex += 1) {
        const batch = result.batches[batchIndex]!;
        const leader = batch.members[0] ?? 0;
        yield push(
            2,
            `At time ${batch.start}, transaction ${leader} becomes the leader of batch ${batchIndex}.`,
            rows - 1,
            rows - 1,
            batchIndex - 1,
            { batch: batchIndex, leader },
        );
        yield push(
            3,
            `The leader starts one flush for the whole queue at time ${batch.start}.`,
            rows - 1,
            rows - 1,
            batchIndex - 1,
            { batch: batchIndex, start: batch.start },
        );
        yield push(
            4,
            `Transactions ${batch.members.join(", ")} arrived before the flush and join the group.`,
            rows - 1,
            rows - 1,
            batchIndex,
            { batch: batchIndex, members: batch.members },
        );
        yield push(
            5,
            `The flush completes at ${batch.finish}; all ${batch.members.length} transaction(s) commit together.`,
            rows - 1,
            Math.max(...batch.members),
            batchIndex,
            { batch: batchIndex, finish: batch.finish },
        );
        if (batchIndex < result.batches.length - 1) {
            yield push(
                6,
                `The next group starts after ${batch.finish}, when the device is free again.`,
                rows - 1,
                Math.max(...batch.members),
                batchIndex,
                { batch: batchIndex },
            );
        }
    }

    yield push(
        7,
        `Done: grouping used ${result.fsyncsGroup} flush(es) instead of ${result.fsyncsNoGroup}.`,
        rows - 1,
        rows - 1,
        result.batches.length - 1,
        { done: true },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A flush is a barrier: nothing is durable until the device says so. If several transactions are waiting when the barrier starts, one barrier makes all of them durable. Grouping therefore trades a little extra queueing for far fewer barriers, and it never makes a transaction wait longer than it would have alone on the same serialized device.",
        invariants: [
            "A transaction is reported committed only at or after its arrival.",
            "Every transaction belongs to exactly one group.",
            "A group's finish time is its start plus one flush latency.",
            "Grouping never uses more flushes than the ungrouped schedule.",
        ],
        correctness:
            "The ungrouped schedule is the recurrence finish(i) = max(finish(i-1), arrival(i)) + latency, which equals max over j at most i of arrival(j) + (i-j+1) times latency. The grouped schedule assigns each waiting transaction the finish of the batch that started when the device became free and it was already queued. Because a batch finishes no later than the last ungrouped commit it covers, every grouped finish is at most the ungrouped finish for the same transaction, and durability order is preserved. The companion test checks these inequalities and the closed form against the simulation.",
        complexityRationale:
            "Both schedules make a single pass over the arrivals, and the batch loop consumes each transaction once, so time is linear. The result stores one number per transaction and per batch.",
        uses: [
            "Write-ahead logging in databases and key-value stores",
            "Durable message queues batching disk barriers",
            "File systems amortizing fsync across concurrent writers",
        ],
        references: [
            "Mohan, Finkelstein, Milch and Seltzer, The Commit Protocol and Log Management in ARIES, 1992",
            "Helland, Leveraging the File System for Durability, ACM Queue",
        ],
        workedExample:
            "With arrivals 0, 2, 3, 9, 10, 11, 20 and latency four, ungrouped commits finish at 4, 8, 12, 16, 20, 24, 28. Grouped, the first flush covers only 0, the next covers 2 and 3, the next covers 9, then 10 and 11, then 20, for five flushes instead of seven.",
    },
    id: "group-commit",
    name: "Group Commit",
    category: "production-systems",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { arrivals: [0, 2, 3, 9, 10, 11, 20], latency: 4 },
    visualType: "grid",
    run,
    pseudocode: [
        "transactions arrive with timestamps and need a durable commit",
        "without grouping, each commit waits for its own flush",
        "with grouping, the first waiting transaction becomes the leader",
        "the leader starts one flush for the whole queue",
        "every transaction that arrived before the flush finishes joins the group",
        "when the flush completes the whole group commits together",
        "the next group starts after that completion",
        "done: compare flush counts and commit times",
    ],
};

export default module;
