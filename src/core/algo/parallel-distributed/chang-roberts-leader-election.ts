/**
 * chang-roberts-leader-election.ts - Chang-Roberts Ring Election
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Processes sit on a unidirectional ring and each has a distinct identifier.
 * Every process sends its identifier to its successor. A process that receives
 * a smaller identifier drops it, a process that receives a larger one passes it
 * on, and a process that receives its own identifier back knows that nothing
 * larger exists on the ring, so it becomes the leader. The largest identifier
 * always survives the whole trip, and every other message dies at the first
 * larger process it meets. The total message count is O(n^2) in the worst case
 * and O(n) when the identifiers are already in ring order.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) messages in the worst case, O(n) best case
 *   Space: O(n) for the ring and the message queue
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Nodes are processes in ring order; directed edges are the ring links.
 *   - The current recipient is yellow, the leader turns green.
 *   - Metadata tracks the message value, the queue length, and the leader.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface ElectionInput {
    ids?: number[];
}

const DEFAULT_IDS = [2, 5, 1, 4, 3];

function makeNodes(ids: number[], states: Map<number, EntityState>): VisualEntity[] {
    return ids.map((id, index) => ({
        id: `node-${index}`,
        type: "node",
        label: String(id),
        value: id,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, id },
    }));
}

function makeRing(n: number): VisualEdge[] {
    if (n < 2) return [];
    return Array.from({ length: n }, (_, i) => ({
        id: `edge-${i}-${(i + 1) % n}`,
        sourceId: `node-${i}`,
        targetId: `node-${(i + 1) % n}`,
        label: "",
        state: "idle" as EntityState,
        directed: true,
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ElectionInput | null) ?? {};
    const ids =
        Array.isArray(task.ids) && task.ids.length >= 2
            ? task.ids.slice(0, 8).map((id) => Math.floor(Number(id)) || 0)
            : DEFAULT_IDS;
    const n = ids.length;
    const edges = makeRing(n);
    const queue: Array<{ value: number; at: number }> = ids.map((id, index) => ({
        value: id,
        at: (index + 1) % n,
    }));
    let processed = 0;
    let leader = -1;

    const meta = (value: number, at: number) => ({
        processes: n,
        queueLength: queue.length,
        processed,
        value,
        at,
        leader,
    });

    yield {
        stepNumber: 0,
        entities: makeNodes(ids, new Map()),
        edges,
        description: `Place ${n} process(es) on a directed ring with distinct identifiers ${ids.join(", ")}.`,
        codeLineNumber: 0,
        layout: "graph",
        meta: meta(-1, -1),
    };

    yield {
        stepNumber: 1,
        entities: makeNodes(ids, new Map(ids.map((_, index) => [index, "active" as EntityState]))),
        edges,
        description: "Every process sends its own identifier to its successor.",
        codeLineNumber: 1,
        layout: "graph",
        meta: meta(-1, -1),
    };

    let step = 2;
    while (queue.length > 0) {
        const message = queue.shift()!;
        processed += 1;
        const local = ids[message.at] ?? 0;
        if (message.value > local) {
            queue.push({ value: message.value, at: (message.at + 1) % n });
            yield {
                stepNumber: step,
                entities: makeNodes(ids, new Map([[message.at, "comparing" as EntityState]])),
                edges,
                description: `Process ${message.at} (id ${local}) forwards ${message.value}, which is larger.`,
                codeLineNumber: 2,
                layout: "graph",
                meta: meta(message.value, message.at),
            };
        } else if (message.value < local) {
            yield {
                stepNumber: step,
                entities: makeNodes(ids, new Map([[message.at, "visited" as EntityState]])),
                edges,
                description: `Process ${message.at} (id ${local}) discards ${message.value}, which is smaller.`,
                codeLineNumber: 3,
                layout: "graph",
                meta: meta(message.value, message.at),
            };
        } else {
            leader = message.at;
            yield {
                stepNumber: step,
                entities: makeNodes(ids, new Map([[leader, "sorted" as EntityState]])),
                edges,
                description: `Process ${leader} receives its own identifier ${message.value} back and becomes the leader.`,
                codeLineNumber: 4,
                layout: "graph",
                meta: meta(message.value, message.at),
            };
            step += 1;
            break;
        }
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeNodes(ids, new Map(leader >= 0 ? [[leader, "sorted" as EntityState]] : [])),
        edges,
        description:
            leader >= 0
                ? `Election complete: process ${leader} with identifier ${ids[leader]} is the leader after ${processed} message(s).`
                : "Election ended without a leader.",
        codeLineNumber: 5,
        layout: "graph",
        meta: { ...meta(-1, -1), leader, expectedLeader: ids.indexOf(Math.max(...ids)) },
    };
}

/** The Chang-Roberts election module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Send your identifier around the ring and let every process act as a filter: keep only messages bigger than yourself. Small identifiers die quickly and large ones travel far, so the single largest identifier is the only one that can return home. When it does, its owner knows no one bigger exists.",
        invariants: [
            "A message in transit always carries an identifier from some process on the ring.",
            "A process only forwards identifiers larger than its own.",
            "The largest identifier is never discarded.",
        ],
        correctness:
            "Let m be the process with the largest identifier. Every process it visits has a smaller identifier, so it forwards m onward and m eventually returns to its owner. Any other identifier v is smaller than m, so when v reaches m it is discarded. Hence exactly one process, m, receives its own identifier and is elected.",
        complexityRationale:
            "Each of the n identifiers travels at most n hops before it returns or is discarded, so at most n times n messages are sent, giving O(n^2) worst-case time. The ring and the message queue hold O(n) entries, giving O(n) space.",
        uses: [
            "Leader election on token rings",
            "Teaching message complexity in distributed systems",
            "Choosing a coordinator in small peer-to-peer rings",
        ],
        references: [
            "Chang and Roberts, An improved algorithm for decentralized extrema-finding in circular configurations of processes, CACM 1979",
            "Lynch, Distributed Algorithms, Chapter 3",
        ],
        workedExample:
            "With identifiers 2, 5, 1, 4, 3 in ring order, the message 1 dies at 5, the message 3 dies at 5, the message 4 dies at 5, and the message 2 also dies at 5. Only 5 survives the full circle and returns to its owner, which becomes the leader.",
    },
    id: "chang-roberts-leader-election",
    name: "Chang-Roberts Election",
    category: "parallel-distributed",
    complexity: { time: "O(n^2) messages", space: "O(n)" },
    defaultInput: { ids: DEFAULT_IDS },
    visualType: "graph",
    run,
    pseudocode: [
        "place the processes on a directed ring with distinct identifiers",
        "each process sends its own identifier to its successor",
        "if the received identifier is larger than the local one, forward it",
        "if it is smaller, discard it",
        "if it equals the local one, that process is the leader",
        "done: report the elected leader",
    ],
};

export default module;
