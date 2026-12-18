/**
 * flat-combining.ts - Flat Combining
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Flat combining lets one thread do the work for many. Each thread publishes
 * its operation in a shared slot instead of contending on the data structure.
 * Whichever thread acquires the combining lock scans every slot, applies all
 * published operations to the shared structure in a batch, and writes each
 * result back. Batching turns many cache misses and lock acquisitions into one,
 * and the published operations are applied in a deterministic thread order.
 * This simulation replays publish and combine events over a shared stack.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(c * t) for c combine passes over t threads
 *   Space: O(t + s) for t publication slots and s stack entries
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars with id stack-* show the shared stack from bottom to top.
 *   - Bars with id pending-* show each thread's queued operations.
 *   - meta carries the stack, pending queues, and the results of the batch.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface FlatEvent {
    thread?: number;
    op?: string;
    kind?: string;
    value?: number;
}

interface FlatInput {
    threads?: number;
    operations?: FlatEvent[];
}

interface PendingOp {
    kind: string;
    value: number;
}

interface Result {
    thread: number;
    kind: string;
    value: number;
    result: number | string;
}

function makeEntities(
    stack: number[],
    pending: PendingOp[][],
    activeThread: number,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    stack.forEach((value, index) => {
        entities.push({
            id: `stack-${index}`,
            type: "bar",
            label: `${value}`,
            value,
            state: "sorted" as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, role: "stack", depth: index },
        });
    });
    pending.forEach((queue, thread) => {
        const head = queue[0];
        entities.push({
            id: `pending-${thread}`,
            type: "bar",
            label: head
                ? `T${thread} ${head.kind}${head.kind === "push" ? ` ${head.value}` : ""} x${queue.length}`
                : `T${thread} idle`,
            value: queue.length,
            state: (thread === activeThread
                ? "active"
                : queue.length > 0
                  ? "comparing"
                  : "idle") as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { thread, queued: queue.length, role: "pending" },
        });
    });
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as FlatInput | null) ?? {};
    const threadCount = Math.max(1, Math.min(8, Math.floor(Number(task.threads) || 3)));
    const operations: FlatEvent[] =
        Array.isArray(task.operations) && task.operations.length > 0
            ? task.operations.slice(0, 200)
            : [
                  { thread: 0, op: "publish", kind: "push", value: 5 },
                  { thread: 1, op: "publish", kind: "push", value: 3 },
                  { thread: 2, op: "publish", kind: "pop" },
                  { thread: 0, op: "combine" },
                  { thread: 1, op: "publish", kind: "push", value: 9 },
                  { thread: 2, op: "publish", kind: "pop" },
                  { thread: 1, op: "combine" },
                  { thread: 0, op: "publish", kind: "pop" },
                  { thread: 0, op: "combine" },
              ];

    const stack: number[] = [];
    const pending: PendingOp[][] = Array.from({ length: threadCount }, () => []);
    const results: Result[] = [];
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeEntities(stack, pending, -1),
        edges: [],
        description: `Flat combining over ${threadCount} threads sharing an empty stack.`,
        codeLineNumber: 0,
        layout: "array",
        meta: {
            stack: [],
            pending: pending.map(() => []),
            results: [],
            combinedBy: -1,
            applied: 0,
        },
    };
    step += 1;

    for (const event of operations) {
        const thread = Math.floor(Number(event.thread));
        const op = String(event.op ?? "");
        let combinedBy = -1;
        let applied = 0;
        let description = "";
        let codeLine = 1;

        if (thread < 0 || thread >= threadCount) {
            description = `Ignored ${op} from out-of-range thread ${event.thread}.`;
            codeLine = 0;
        } else if (op === "publish") {
            const kind = String(event.kind ?? "push");
            const value = Math.floor(Number(event.value) || 0);
            if (kind === "push" || kind === "pop") {
                pending[thread]?.push({ kind, value });
                description = `Thread ${thread} published ${kind}${kind === "push" ? ` ${value}` : ""}; it now waits in its slot.`;
            } else {
                description = `Ignored unknown operation kind ${kind}.`;
            }
            codeLine = 1;
        } else if (op === "combine") {
            combinedBy = thread;
            description = `Thread ${thread} acquired the combining lock and drains every slot in thread order.`;
            codeLine = 2;
            yield {
                stepNumber: step,
                entities: makeEntities(stack, pending, combinedBy),
                edges: [],
                description: `Thread ${thread} acquired the combining lock and will scan every slot in thread order.`,
                codeLineNumber: 2,
                layout: "array",
                meta: {
                    stack: [...stack],
                    pending: pending.map((queue) => queue.map((item) => item.kind)),
                    results: [],
                    combinedBy,
                    applied: 0,
                    totalApplied: results.length,
                },
            };
            step += 1;
            for (let t = 0; t < threadCount; t += 1) {
                const queue = pending[t] ?? [];
                for (const item of queue) {
                    if (item.kind === "push") {
                        stack.push(item.value);
                        results.push({
                            thread: t,
                            kind: item.kind,
                            value: item.value,
                            result: "ok",
                        });
                    } else {
                        const popped = stack.length > 0 ? (stack.pop() ?? 0) : "empty";
                        results.push({ thread: t, kind: item.kind, value: 0, result: popped });
                    }
                    applied += 1;
                }
                pending[t] = [];
            }
            description = `${description} Applied ${applied} operation(s); the stack is [${stack.join(", ")}].`;
        } else {
            description = `Ignored unknown operation ${op}.`;
            codeLine = 0;
        }

        yield {
            stepNumber: step,
            entities: makeEntities(stack, pending, combinedBy),
            edges: [],
            description,
            codeLineNumber: codeLine === 2 ? 3 : codeLine,
            layout: "array",
            meta: {
                stack: [...stack],
                pending: pending.map((queue) =>
                    queue.map(
                        (item) => `${item.kind}${item.kind === "push" ? `:${item.value}` : ""}`,
                    ),
                ),
                results: results
                    .slice(-12)
                    .map(
                        (item) =>
                            `${item.thread}:${item.kind}${item.kind === "push" ? `:${item.value}` : ""}=${item.result}`,
                    ),
                combinedBy,
                applied,
                totalApplied: results.length,
            },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeEntities(stack, pending, -1),
        edges: [],
        description: `Done: ${results.length} operation(s) applied; the stack is [${stack.join(", ")}].`,
        codeLineNumber: 4,
        layout: "array",
        meta: {
            stack,
            pending: pending.map((queue) => queue.map((item) => item.kind)),
            results: results.map((item) => `${item.thread}:${item.kind}=${item.result}`),
            combinedBy: -1,
            applied: 0,
            totalApplied: results.length,
            done: true,
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Under contention, many threads fight over one lock or one cache line for tiny operations. Flat combining appoints a single combiner: others just drop a note describing what they want. The combiner reads all the notes, performs the operations in one burst against the data structure, and publishes the answers. Work per lock acquisition goes up, while total contention goes down.",
        invariants: [
            "A published operation stays in its slot until a combine pass applies it exactly once.",
            "Within one combine pass, operations are applied in ascending thread order.",
            "The shared structure changes only inside a combine pass performed by the lock holder.",
        ],
        correctness:
            "Each combine pass drains every non-empty slot and clears it, so an operation is applied exactly once and its result is recorded once. Ordering by thread makes the batch equivalent to a sequential execution of the published operations in that order, which is why the final stack matches the reference replay. Threads that are not combining only mutate their own slots, so they cannot corrupt the shared structure.",
        complexityRationale:
            "A combine pass touches every thread slot once and applies each queued operation once, so c passes over t threads cost O(c * t) plus the work of the operations. Slots and stack entries occupy O(t + s) space.",
        uses: [
            "High-contention concurrent counters, queues, and hash maps",
            "Reducing cache-line ping-pong in NUMA systems",
            "Batching short critical sections in databases and allocators",
        ],
        references: [
            "Hendler, Incze, Shavit, Tzafrir, Flat Combining and the Synchronization-Parallelism Tradeoff, SPAA 2010",
            "Herlihy, Shavit, The Art of Multiprocessor Programming, chapter on contention",
        ],
        workedExample:
            "Threads 0, 1, and 2 publish push 5, push 3, and pop. When thread 0 combines, it applies them in thread order: the stack becomes [5], then [5, 3], then the pop removes 3 and returns it. All three results appear in one batch even though only one thread held the lock.",
    },
    id: "flat-combining",
    name: "Flat Combining",
    category: "production-systems",
    complexity: { time: "O(c * t)", space: "O(t + s)" },
    defaultInput: {
        threads: 3,
        operations: [
            { thread: 0, op: "publish", kind: "push", value: 5 },
            { thread: 1, op: "publish", kind: "push", value: 3 },
            { thread: 2, op: "publish", kind: "pop" },
            { thread: 0, op: "combine" },
            { thread: 1, op: "publish", kind: "push", value: 9 },
            { thread: 2, op: "publish", kind: "pop" },
            { thread: 1, op: "combine" },
            { thread: 0, op: "publish", kind: "pop" },
            { thread: 0, op: "combine" },
        ],
    },
    visualType: "array",
    run,
    pseudocode: [
        "initialize one publication slot per thread and the shared structure",
        "a thread publishes its operation in its own slot",
        "the lock holder scans every slot in thread order",
        "apply each operation, record the result, and clear the slot",
        "release the lock; done: report the final structure and applied operations",
    ],
};

export default module;
