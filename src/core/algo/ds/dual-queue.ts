/**
 * dual-queue.ts – Dual Queue (producer/consumer nodes).
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A dual queue is a FIFO in which producers and consumers enqueue different
 * node types into the same linked structure. A producer that finds a waiting
 * request at the head satisfies it directly instead of appending a data node,
 * and a consumer that finds data takes it. When the two roles meet they
 * complete each other's node, so a waiting thread does not have to be woken by
 * a later operation that just appends.
 *
 * This is distinct from the Michael-Scott queue, which has a single node type
 * and uses a dummy head plus a separate wake-up for waiting consumers, and
 * from a plain bounded queue with condition variables.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   produce / consume: O(1) amortized
 *   space:             O(n) nodes for n queued items or requests
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 is the linked queue of nodes, head on the left.
 *   - A data node is labeled D<value>; a request is R- until met, then R<value>.
 *   - The head being inspected is COMPARING; a fulfilled request is SORTED.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Data values leave in the order they were produced.
 *   - A request is fulfilled by the next producer, at most once.
 *   - At most one node is removed per operation.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface DualNode {
    id: number;
    kind: "data" | "request";
    value: number;
    fulfilled: boolean;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { operations?: Array<{ op?: string; value?: number }> } | null) ?? {};
    const operations = Array.isArray(task.operations)
        ? task.operations.slice(0, 40)
        : [
              { op: "produce", value: 3 },
              { op: "produce", value: 5 },
              { op: "consume" },
              { op: "consume" },
              { op: "consume" },
              { op: "produce", value: 7 },
              { op: "produce", value: 9 },
              { op: "consume" },
          ];

    const queue: DualNode[] = [];
    const delivered: number[] = [];
    let nextId = 0;
    let step = 0;

    const snap = (
        description: string,
        codeLineNumber: number,
        highlight: number,
        meta: VisualFrame["meta"],
    ): VisualFrame => {
        const entities: VisualEntity[] = queue.map((node, index) => {
            const state: EntityState =
                highlight === node.id ? "comparing" : node.fulfilled ? "sorted" : "idle";
            return {
                id: `n-${node.id}`,
                type: "cell",
                label:
                    node.kind === "data"
                        ? `D${node.value}`
                        : node.fulfilled
                          ? `R${node.value}`
                          : "R-",
                value: node.kind === "data" || node.fulfilled ? node.value : -1,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: index, kind: node.kind, fulfilled: node.fulfilled },
            };
        });
        if (entities.length === 0) {
            entities.push({
                id: "empty",
                type: "cell",
                label: "(empty)",
                value: 0,
                state: "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: 0, kind: "none", fulfilled: false },
            });
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                queue: queue.map((node) => (node.kind === "data" ? `D${node.value}` : node.fulfilled ? `R${node.value}` : "R-")).join(","),
                delivered: delivered.join(","),
                requests: queue.filter((node) => node.kind === "request" && !node.fulfilled).length,
                ...meta,
            },
        };
        step += 1;
        return frame;
    };

    yield snap("Empty dual queue: no data nodes and no requests.", 0, -1, {});

    for (const operation of operations) {
        if (operation.op === "produce") {
            const value = Math.trunc(operation.value ?? 0);
            const head = queue[0];
            yield snap(`Producer ${value} looks at the head of the queue.`, 1, head?.id ?? -1, {
                produced: value,
            });
            if (head && head.kind === "request" && !head.fulfilled) {
                head.value = value;
                head.fulfilled = true;
                delivered.push(value);
                queue.shift();
                yield snap(
                    `The head was a waiting request: hand ${value} to its consumer and remove it.`,
                    2,
                    head.id,
                    { produced: value, handed: value },
                );
            } else {
                const node: DualNode = { id: nextId, kind: "data", value, fulfilled: false };
                nextId += 1;
                queue.push(node);
                yield snap(`No waiting request: append data node D${value}.`, 3, node.id, {
                    produced: value,
                });
            }
        } else {
            const head = queue[0];
            yield snap("Consumer looks at the head of the queue.", 4, head?.id ?? -1, {});
            if (head && head.kind === "data") {
                queue.shift();
                delivered.push(head.value);
                yield snap(`The head was data: take ${head.value} and remove it.`, 5, head.id, {
                    took: head.value,
                });
            } else {
                const node: DualNode = { id: nextId, kind: "request", value: -1, fulfilled: false };
                nextId += 1;
                queue.push(node);
                yield snap("No data at the head: append a request node and wait.", 6, node.id, {});
            }
        }
    }

    yield snap(
        `Done: delivered [${delivered.join(", ")}] in FIFO order; ${queue.length} node(s) remain.`,
        7,
        -1,
        {},
    );
}

const module: AlgorithmModule = {
    id: "dual-queue",
    name: "Dual Queue",
    category: "data-structures",
    complexity: { time: "O(1) amortized", space: "O(n)" },
    defaultInput: {
        operations: [
            { op: "produce", value: 3 },
            { op: "produce", value: 5 },
            { op: "consume" },
            { op: "consume" },
            { op: "consume" },
            { op: "produce", value: 7 },
            { op: "produce", value: 9 },
            { op: "consume" },
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "start with an empty dual queue of data and request nodes",
        "producer v: check whether the head is an unmet request",
        "if so, write v into the request and hand it to its consumer",
        "otherwise append a data node holding v",
        "consumer: check whether the head is a data node",
        "if so, remove it and return its value",
        "otherwise append a request node and wait",
        "done: values are handed out in FIFO order",
    ],
    education: {
        intuition:
            "In a dual queue, producers and consumers share one linked structure but enqueue different node types. A producer normally appends data, yet if it sees a consumer's request at the head it can write the value straight into that request. A consumer symmetrically takes data or posts a request. This lets a waiting consumer be served immediately by the next producer instead of sleeping until a separate signal arrives.",
        invariants: [
            "Data values are taken in the order they were produced.",
            "A request node is fulfilled at most once.",
            "A fulfilled request is removed before any later node is served.",
            "The queue length changes by at most one per operation.",
        ],
        correctness:
            "Data nodes are appended at the tail and removed at the head, so their order is FIFO. A request is only fulfilled by a producer that arrives later, and it receives exactly one value, so no value is duplicated or lost. Because a fulfilled request is removed from the head immediately, it cannot be served twice. The delivered sequence therefore interleaves produced values in their original order.",
        complexityRationale:
            "Each operation inspects the head, does constant work, and appends or removes at most one node, so it is O(1) amortized (the head removal is O(1) with a linked or deque representation). Space is one node per queued item or waiting request, O(n).",
        uses: [
            "Non-blocking FIFO queues in concurrent runtimes",
            "Executor work queues where consumers may wait for tasks",
            "Message passing with direct hand-off to a waiting receiver",
        ],
        references: [
            "Scherer, W. and Scott, M., \"Nonblocking Concurrent Data Structures with Condition Synchronization\", 2004",
            "Herlihy and Shavit, The Art of Multiprocessor Programming, Chapter 10",
        ],
        workedExample:
            "Produce 3 and 5: two data nodes. Consume twice: 3 then 5 are taken. Consume again: no data, so a request node is appended. Produce 7 sees that request at the head, writes 7 into it, and removes it, delivering 7 to the waiting consumer. Produce 9 then appends data, and the next consume takes 9.",
    },
};

export default module;
