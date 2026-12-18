/**
 * io-uring.ts - io_uring Submission and Completion Rings
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * io_uring moves asynchronous I/O through two shared memory rings. The
 * application writes a submission queue entry, advances the submission tail,
 * and the kernel consumes entries from the submission head. For each entry it
 * performs the operation against the backing store, then posts a completion
 * queue entry with the result and advances the completion tail. The
 * application reaps completions from the completion head, so no system call is
 * needed per operation in the steady state.
 *
 * This is a deterministic single-threaded ring simulation. It does not model
 * memory barriers, eventfd notifications, or the kernel's workqueue.
 *
 * Time:  O(ops) for a batch of submitted operations
 * Space: O(queue size + storage slots)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row zero is the submission ring, row one the completion ring.
 *   - Row two is the backing store of eight integer slots.
 *   - The active cell is yellow; posted entries are green and reaped ones idle.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface UringOp {
    op: "read" | "write" | "fsync";
    slot?: number;
    value?: number;
}

interface UringInput {
    queueSize?: number;
    ops?: UringOp[];
}

const STORAGE_SLOTS = 8;

function opLabel(op: UringOp): string {
    if (op.op === "read") return `R${op.slot}`;
    if (op.op === "write") return `W${op.slot}=${op.value}`;
    return "FS";
}

function makeEntities(
    sq: Array<string | null>,
    cq: Array<string | null>,
    data: number[],
    active: { row: number; col: number } | null,
): VisualEntity[] {
    const cols = Math.max(sq.length, data.length);
    const entities: VisualEntity[] = [];
    for (let row = 0; row < 3; row += 1) {
        for (let col = 0; col < cols; col += 1) {
            const ringLabel = row === 0 ? sq[col] : row === 1 ? cq[col] : undefined;
            const label = row === 2 ? String(data[col] ?? 0) : (ringLabel ?? "-");
            let state: EntityState = "idle";
            if (row === 2 && (data[col] ?? 0) !== 0) state = "sorted";
            if (ringLabel) state = "visited";
            if (active && active.row === row && active.col === col) state = "comparing";
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label,
                value: row === 2 ? (data[col] ?? 0) : (ringLabel ?? ""),
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        }
    }
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as UringInput | null) ?? {};
    const rawOps =
        Array.isArray(task.ops) && task.ops.length > 0
            ? task.ops.slice(0, 8).map((entry) => {
                  const op: UringOp =
                      entry?.op === "read" || entry?.op === "fsync"
                          ? { op: entry.op }
                          : { op: "write" };
                  if (op.op !== "fsync") {
                      op.slot = Math.min(
                          STORAGE_SLOTS - 1,
                          Math.max(0, Math.floor(Number(entry?.slot) || 0)),
                      );
                  }
                  if (op.op === "write") {
                      op.value = Math.floor(Number(entry?.value) || 0);
                  }
                  return op;
              })
            : [
                  { op: "write" as const, slot: 2, value: 7 },
                  { op: "read" as const, slot: 2 },
                  { op: "write" as const, slot: 5, value: 9 },
                  { op: "read" as const, slot: 5 },
                  { op: "fsync" as const },
              ];
    const queueSize = Math.max(
        rawOps.length,
        Math.min(8, Math.max(2, Math.floor(Number(task.queueSize) || rawOps.length))),
    );
    const sq: Array<string | null> = new Array<string | null>(queueSize).fill(null);
    const cq: Array<string | null> = new Array<string | null>(queueSize).fill(null);
    const data: number[] = new Array<number>(STORAGE_SLOTS).fill(0);
    const completions: string[] = [];
    let step = 0;
    let sqTail = 0;
    let sqHead = 0;
    let cqTail = 0;
    let cqHead = 0;

    const meta = (phase: string, index: number) => ({
        rows: 3,
        cols: Math.max(queueSize, STORAGE_SLOTS),
        queueSize,
        phase,
        index,
        sqHead,
        sqTail,
        cqHead,
        cqTail,
        data: [...data],
        completions: [...completions],
    });

    yield {
        stepNumber: step++,
        entities: makeEntities(sq, cq, data, null),
        edges: [],
        description: `Rings allocated with capacity ${queueSize} and ${STORAGE_SLOTS} storage slots; both heads and tails start at zero.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: meta("init", -1),
    };

    for (let i = 0; i < rawOps.length; i += 1) {
        sq[i] = opLabel(rawOps[i] as UringOp);
        yield {
            stepNumber: step++,
            entities: makeEntities(sq, cq, data, { row: 0, col: i }),
            edges: [],
            description: `Application writes ${sq[i]} into submission slot ${i}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: meta("submit", i),
        };
        sqTail = i + 1;
        yield {
            stepNumber: step++,
            entities: makeEntities(sq, cq, data, { row: 0, col: i }),
            edges: [],
            description: `Submission tail advances to ${sqTail}, publishing ${sqTail} entry(s) to the kernel.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: meta("publish", i),
        };
    }

    for (let i = 0; i < rawOps.length; i += 1) {
        const op = rawOps[i] as UringOp;
        yield {
            stepNumber: step++,
            entities: makeEntities(sq, cq, data, { row: 0, col: sqHead }),
            edges: [],
            description: `Kernel consumes submission entry ${sqHead} (${sq[sqHead]}) from the head.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: meta("consume", i),
        };
        let result = 0;
        if (op.op === "read") result = data[op.slot ?? 0] ?? 0;
        if (op.op === "write") {
            data[op.slot ?? 0] = op.value ?? 0;
            result = op.value ?? 0;
        }
        yield {
            stepNumber: step++,
            entities: makeEntities(sq, cq, data, { row: 2, col: op.slot ?? 0 }),
            edges: [],
            description:
                op.op === "fsync"
                    ? "Kernel flushes the backing store; the fsync result is zero."
                    : `Kernel executes ${op.op} on slot ${op.slot}: the result is ${result}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: meta("execute", i),
        };
        sq[sqHead] = null;
        sqHead += 1;
        cq[cqTail] = String(result);
        completions.push(`${i}:${op.op}:${result}`);
        yield {
            stepNumber: step++,
            entities: makeEntities(sq, cq, data, { row: 1, col: cqTail }),
            edges: [],
            description: `Kernel posts completion ${cqTail} with result ${result} and advances the completion tail to ${cqTail + 1}.`,
            codeLineNumber: 5,
            layout: "grid",
            meta: meta("complete", i),
        };
        cqTail += 1;
    }

    for (let i = 0; i < completions.length; i += 1) {
        cq[cqHead] = null;
        cqHead += 1;
        yield {
            stepNumber: step++,
            entities: makeEntities(sq, cq, data, { row: 1, col: i }),
            edges: [],
            description: `Application reaps completion ${i} (${completions[i]}) and advances the completion head to ${cqHead}.`,
            codeLineNumber: 6,
            layout: "grid",
            meta: meta("reap", i),
        };
    }

    yield {
        stepNumber: step++,
        entities: makeEntities(sq, cq, data, null),
        edges: [],
        description: `Done: ${rawOps.length} submitted operation(s) produced ${completions.length} completion(s) and both rings are empty again.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: { ...meta("done", rawOps.length), done: true },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Think of two circular mailboxes in shared memory. The application drops request slips into the submission mailbox and moves a tail pointer; the kernel picks slips up from a head pointer. When a request finishes, the kernel drops a receipt into the completion mailbox, and the application collects receipts from its own head pointer. Producers and consumers never touch the same pointer, so most operations need no system call.",
        invariants: [
            "The kernel consumes submission entries in the order their tails were published.",
            "Every submitted entry produces exactly one completion entry.",
            "The application reaps completions in the same order the kernel posted them.",
        ],
        correctness:
            "The submission ring is a bounded FIFO: entries between the head and the tail are exactly the published but unconsumed operations, and the kernel removes from the head in order. Each consumed operation is executed once and immediately followed by one posted completion, so the completion count equals the consumed count. Reaping removes from the completion head in the same order, so after the last reap both rings are empty and every operation has exactly one result.",
        complexityRationale:
            "Each operation is submitted, executed, and reaped once, so the simulation is linear in the batch size. Storage is the two rings of fixed capacity plus the backing store, independent of the batch size.",
        uses: [
            "High-throughput asynchronous disk and network I/O in Linux",
            "Databases and storage engines batching many small reads",
            "Teaching shared-memory ring protocols between user and kernel space",
        ],
        references: [
            "Axboe, Efficient IO with io_uring (2019)",
            "Linux kernel documentation, io_uring",
            "Kleppmann, Designing Data-Intensive Applications (I/O batching discussion)",
        ],
        workedExample:
            "Submitting a write of 7 to slot 2, a read of slot 2, and an fsync posts three completions with results 7, 7, and 0. Reaping them in order leaves the backing store unchanged except for slot 2, which now holds 7.",
    },
    id: "io-uring",
    name: "io_uring Rings",
    category: "production-systems",
    complexity: { time: "O(ops)", space: "O(queue size + storage slots)" },
    defaultInput: {
        queueSize: 5,
        ops: [
            { op: "write", slot: 2, value: 7 },
            { op: "read", slot: 2 },
            { op: "write", slot: 5, value: 9 },
            { op: "read", slot: 5 },
            { op: "fsync" },
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "allocate a submission ring and a completion ring with a fixed capacity",
        "the application writes an operation into the next free submission slot",
        "it advances the submission tail to publish the entry to the kernel",
        "the kernel consumes entries from the submission head in order",
        "it executes each operation against the backing store",
        "it writes the result into the completion ring and advances its tail",
        "the application reaps completions from the completion head",
        "done: every submitted operation has exactly one completion",
    ],
};

export default module;
