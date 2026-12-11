/**
 * bloom-clock.ts – Bloom Clock
 *
 * A Bloom clock summarizes the set of events a distributed node has observed
 * with a fixed-size Bloom filter instead of an unbounded vector. Inserting an
 * event sets its k hash bits, merging two clocks ORs their bit vectors, and a
 * membership test checks all k bits. The clock can report a false positive but
 * never a false negative, which is exactly the trade a causality summary wants.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Insert / test:  O(k)
 *   Merge:          O(m)
 *   Space:          O(m) bits per node
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each row is one node's filter, each column one bit.
 *   - A set bit is SORTED, a bit under test is COMPARING.
 *   - Merged bits are highlighted in both sources and the target.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - No false negatives: every observed event tests as present.
 *   - Merge is bitwise OR, which is commutative and idempotent.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

const BIT_COUNT = 8;

/** Two deterministic hash positions for an event label. */
function hashPair(event: string): [number, number] {
    let sum = 0;
    for (const ch of event) {
        sum += ch.charCodeAt(0);
    }
    return [sum % BIT_COUNT, (sum * 3 + 7) % BIT_COUNT];
}

/** The Bloom Clock generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { nodes?: Record<string, string[]>; query?: { node: string; event: string } } | null) ?? {};
    const observed: Record<string, string[]> = task.nodes ?? {
        A: ["e1", "e2", "e3"],
        B: ["e3", "e4", "e5"],
    };
    const nodes = Object.keys(observed);
    const target = nodes.length >= 2 ? "C" : "M";
    const filters = new Map<string, boolean[]>();
    for (const node of nodes) {
        filters.set(node, new Array<boolean>(BIT_COUNT).fill(false));
    }
    filters.set(target, new Array<boolean>(BIT_COUNT).fill(false));
    const rows = [...nodes, target];
    let step = 0;

    const build = (message: string, line: number, hot: Set<string>): VisualFrame => {
        const entities: VisualEntity[] = [];
        rows.forEach((node, row) => {
            const bits = filters.get(node) ?? [];
            bits.forEach((set, bit) => {
                const id = `${node}-${bit}`;
                entities.push({
                    id,
                    type: "cell" as const,
                    label: set ? "1" : "0",
                    value: set ? 1 : 0,
                    state: hot.has(id) ? "comparing" : set ? "sorted" : "unvisited",
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col: bit, node, bit },
                });
            });
        });
        return {
            stepNumber: step,
            entities,
            edges: [],
            description: message,
            codeLineNumber: line,
            layout: "grid",
            meta: { nodes: rows.length, bits: BIT_COUNT },
        };
    };

    yield build("Every node starts with an all-zero Bloom filter.", 0, new Set());
    step += 1;

    for (const node of nodes) {
        const bits = filters.get(node) ?? [];
        for (const event of observed[node] ?? []) {
            const [h1, h2] = hashPair(event);
            bits[h1] = true;
            bits[h2] = true;
            yield build(`Set bits ${h1} and ${h2} for ${event} in node ${node}.`, 1, new Set([`${node}-${h1}`, `${node}-${h2}`]));
            step += 1;
            yield build(`Node ${node} records that it observed ${event}.`, 2, new Set([`${node}-${h1}`, `${node}-${h2}`]));
            step += 1;
        }
    }

    const sources = nodes.slice(0, 2);
    const merged = filters.get(target) ?? [];
    for (const node of sources) {
        const bits = filters.get(node) ?? [];
        for (let bit = 0; bit < BIT_COUNT; bit += 1) {
            merged[bit] = merged[bit] || bits[bit] === true;
            if (merged[bit]) {
                yield build(
                    `Bit ${bit} is set in ${node}, so the merged clock ${target} sets it too.`,
                    3,
                    new Set([`${node}-${bit}`, `${target}-${bit}`]),
                );
                step += 1;
            }
        }
    }
    yield build(`Merged clock ${target} is the bitwise OR of ${sources.join(" and ")}.`, 3, new Set());
    step += 1;

    const queries =
        task.query !== undefined
            ? [task.query]
            : [
                  { node: target, event: "e4" },
                  { node: "B", event: "e1" },
              ];
    for (const query of queries) {
        const bits = filters.get(query.node) ?? [];
        const [h1, h2] = hashPair(query.event);
        const checked: string[] = [];
        for (const bit of [h1, h2]) {
            const set = bits[bit] === true;
            checked.push(`${bit}:${set ? "set" : "clear"}`);
            yield build(
                `Test ${query.event} at ${query.node}: bit ${bit} is ${set ? "set" : "clear"}.`,
                4,
                new Set([`${query.node}-${bit}`]),
            );
            step += 1;
        }
        const present = bits[h1] === true && bits[h2] === true;
        const frame = build(
            `${query.event} at ${query.node} is ${present ? "possibly present" : "definitely absent"} (${checked.join(", ")}).`,
            4,
            new Set([`${query.node}-${h1}`, `${query.node}-${h2}`]),
        );
        frame.meta.event = query.event;
        frame.meta.node = query.node;
        frame.meta.present = present;
        yield frame;
        step += 1;
    }

    yield build("Done: the merged clock summarizes every observed event without false negatives.", 5, new Set());
}

/** The Bloom Clock module, registered with the engine. */
const module: AlgorithmModule = {
    id: "bloom-clock",
    name: "Bloom Clock",
    category: "parallel-distributed",
    complexity: { time: "O(k) insert", space: "O(m) bits" },
    defaultInput: {
        nodes: { A: ["e1", "e2", "e3"], B: ["e3", "e4", "e5"] },
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize one Bloom filter of m bits per node",
        "insert an event by setting each of its k hash bits",
        "record the event in the filter of every node that observes it",
        "merge two clocks by OR-ing their bit vectors",
        "test an event by requiring all of its k bits to be set",
        "done: the merged clock summarizes every observed event",
    ],
    education: {
        intuition:
            "Vector clocks grow without bound, but causality often needs only a compact summary. A Bloom clock replaces each node's event set with a Bloom filter: set bits on insert, OR filters on merge, and test bits for membership. The filter may claim an unseen event, but it never hides a seen one.",
        invariants: [
            "Every bit set for an observed event stays set forever.",
            "The merged clock is the bitwise OR of the inputs, so it contains every input's bits.",
            "If an event was observed, all of its k bits are set in that clock.",
        ],
        correctness:
            "Insert sets exactly the k bits of an event, and OR preserves every bit that either input had, so an event observed anywhere survives the merge. A membership test returns true whenever all k bits are present, which is guaranteed for observed events. The only error is a false positive when unrelated events happen to set the same bits.",
        complexityRationale:
            "An insert or test touches k bits, O(k), while merging scans m bits, O(m). Each clock stores m bits regardless of how many events it has seen, which is the point of the sketch.",
        uses: [
            "Causality summaries in distributed systems",
            "Compact version tracking for replicated data",
            "Gossip anti-entropy with bounded metadata",
        ],
        references: [
            "P. S. Almeida, C. Baquero, V. Fonte, \"Interval Tree Clocks\", OPODIS 2008",
            "B. Bloom, \"Space/Time Trade-offs in Hash Coding with Allowable Errors\", CACM 1970",
        ],
        workedExample:
            "Node A observes e1, e2, e3 and node B observes e3, e4, e5. Merging A and B sets every bit either had, so e4 tests as possibly present at the merged node while e1 at B tests as definitely absent because one of its bits is clear.",
    },
};

export default module;
