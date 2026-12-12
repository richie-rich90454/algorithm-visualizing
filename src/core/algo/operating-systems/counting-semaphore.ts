/**
 * counting-semaphore.ts - Counting Semaphore
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A counting semaphore guards a pool of identical resources. Wait attempts to
 * claim one: if the count is positive it decrements the count and proceeds,
 * otherwise the process blocks on a FIFO queue. Signal releases a resource:
 * if a process is blocked it wakes the one at the front of the queue, keeping
 * the count at zero, and otherwise it increments the count. The count can
 * never go negative.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k) for k operations
 *   Space: O(b) for b blocked processes
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - A semaphore cell shows the current count.
 *   - One cell per process shows whether it is blocked, running, or done.
 *   - Metadata carries the blocked queue, the wake log, and the count.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type SemaphoreOperation = { op: "wait" | "signal"; process: string };

interface SemaphoreInput {
    initial?: number;
    operations?: SemaphoreOperation[];
}

const DEFAULT_OPERATIONS: SemaphoreOperation[] = [
    { op: "wait", process: "P1" },
    { op: "wait", process: "P2" },
    { op: "signal", process: "P1" },
    { op: "wait", process: "P3" },
    { op: "signal", process: "P2" },
    { op: "signal", process: "P3" },
    { op: "wait", process: "P4" },
    { op: "signal", process: "P4" },
];

interface SemaphoreSetup {
    initial: number;
    operations: SemaphoreOperation[];
    processes: string[];
}

/** Read and clamp the initial count and the operation script. */
function normalize(input: unknown): SemaphoreSetup {
    const task = (input as SemaphoreInput | null) ?? {};
    const initial = Math.max(0, Math.floor(task.initial ?? 1));
    const operations = Array.isArray(task.operations) ? task.operations : DEFAULT_OPERATIONS;
    const processes: string[] = [];
    for (const operation of operations) {
        const name = String(operation.process);
        if (!processes.includes(name)) {
            processes.push(name);
        }
    }
    return { initial, operations, processes };
}

/** Build the semaphore cell and the process cells. */
function makeCells(
    processes: string[],
    count: number,
    blocked: string[],
    completed: string[],
    current: string | null,
): VisualEntity[] {
    const entities: VisualEntity[] = [
        {
            id: "semaphore",
            type: "cell" as const,
            label: `S:${count}`,
            value: count,
            state: "active",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: 0, count },
        },
    ];
    for (const process of processes) {
        let state: EntityState = "idle";
        if (blocked.includes(process)) {
            state = "error";
        } else if (completed.includes(process)) {
            state = "sorted";
        } else if (process === current) {
            state = "comparing";
        }
        entities.push({
            id: `process-${process}`,
            type: "cell" as const,
            label: process,
            value: process,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                row: 1,
                col: processes.indexOf(process),
                blocked: blocked.includes(process),
                completed: completed.includes(process),
            },
        });
    }
    return entities;
}

/** The counting semaphore generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { initial, operations, processes } = normalize(input);
    let count = initial;
    const blocked: string[] = [];
    const completed: string[] = [];
    const wakeLog: string[] = [];
    let step = 0;

    const frame = (
        codeLineNumber: number,
        description: string,
        current: string | null,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(processes, count, blocked, completed, current),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: {
            rows: 2,
            cols: Math.max(1, processes.length),
            count,
            blocked: [...blocked],
            completed: [...completed],
            wakeLog: [...wakeLog],
        },
    });

    yield frame(0, `Semaphore starts at ${count} with an empty blocked queue.`, null);

    for (let index = 0; index < operations.length; index += 1) {
        const operation = operations[index] as SemaphoreOperation;
        const process = String(operation.process);
        yield frame(1, `Operation ${index + 1}: ${operation.op} ${process}.`, process);
        if (operation.op === "wait") {
            yield frame(2, `${process} checks whether the count is positive.`, process);
            if (count > 0) {
                count -= 1;
                completed.push(process);
                yield frame(3, `Count decremented to ${count}; ${process} proceeds.`, process);
            } else {
                blocked.push(process);
                yield frame(4, `Count is zero; ${process} joins the blocked queue at the back.`, process);
            }
        } else {
            yield frame(5, `${process} signals and checks whether anyone is blocked.`, process);
            if (blocked.length > 0) {
                const woken = blocked.shift() as string;
                wakeLog.push(woken);
                completed.push(woken);
                yield frame(6, `Wake ${woken} from the front; count stays ${count}.`, process);
            } else {
                count += 1;
                yield frame(7, `No one is blocked; count incremented to ${count}.`, process);
            }
        }
    }

    yield frame(8, `Done. Count ${count}; blocked [${blocked.join(", ")}].`, null);
}

/** The counting semaphore module. */
const module: AlgorithmModule = {
    id: "counting-semaphore",
    name: "Counting Semaphore",
    category: "operating-systems",
    complexity: { time: "O(k)", space: "O(b)" },
    defaultInput: { initial: 1, operations: DEFAULT_OPERATIONS },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize the semaphore count and the blocked queue",
        "for each operation in order",
        "on wait, check whether the count is positive",
        "if so, decrement the count and let the process proceed",
        "otherwise put the process at the back of the blocked queue",
        "on signal, check whether some process is blocked",
        "if so, wake the process at the front of the queue",
        "otherwise increment the count",
        "done: report the final count and the blocked processes",
    ],
    education: {
        intuition:
            "A counting semaphore is a bouncer with a fixed number of passes. Each wait takes a pass if one is available and otherwise joins a line. Each signal either hands a pass directly to the front of the line or returns it to the pile. The pile never goes negative, and the line preserves arrival order.",
        invariants: [
            "The count is never negative.",
            "Every wait either decrements the count or adds exactly one blocked process.",
            "Every signal either removes exactly one blocked process or increments the count.",
        ],
        correctness:
            "Treat the count plus the blocked queue as the total number of unclaimed resources. Wait subtracts one from that total, either by decrementing the count or by enqueueing the caller, and signal adds one, either by dequeueing a waiter or by incrementing the count. The total is invariant, so the count cannot go negative and no wakeup is lost. FIFO dequeueing gives the blocked processes their arrival order.",
        complexityRationale:
            "Each operation does constant work apart from the array bookkeeping on the blocked queue, so k operations cost O(k). The blocked queue holds at most b processes, giving O(b) space.",
        uses: [
            "Bounding access to a pool of buffers, connections, or threads",
            "Producer-consumer signaling with empty and full counts",
            "Implementing mutual exclusion when initialized to one",
        ],
        references: [
            "Dijkstra, Cooperating Sequential Processes, 1965",
            "Silberschatz, Galvin, and Gagne, Operating System Concepts, Chapter on Synchronization",
        ],
        workedExample:
            "Starting at one, the first wait drops the count to zero and proceeds. A second wait blocks. A signal then wakes that blocked process without changing the count, while a signal with nobody blocked raises the count again.",
    },
};

export default module;
