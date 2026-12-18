/**
 * circular-linked-list.ts – Circular Linked List
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A circular linked list connects the last node back to the first, forming a
 * ring. There is no "head" or "tail" in the ordinary sense – any node can be
 * the entry point. This makes the list ideal for round-robin schedulers and
 * game loops where you must cycle through elements forever.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Insert at known position: O(1)
 *   Search:                   O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Nodes form a ring of circles connected by "next" edges.
 *   - The closing edge back to the start is highlighted.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The closing edge is the entire point.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

/**
 * The Circular Linked List generator.
 *
 * @param input `{ values }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { values?: number[] } | null) ?? {};
    const values = task.values ?? [7, 3, 9, 1];

    let step = 0;

    const nodes: VisualEntity[] = values.map((value, index) => ({
        id: `node-${index}`,
        type: "node" as const,
        label: String(value),
        value,
        state: "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { parentId: index > 0 ? String(index - 1) : "root" },
    }));

    const edges: VisualEdge[] = [];
    for (let i = 0; i < values.length; i += 1) {
        edges.push({
            id: `next-${i}`,
            sourceId: `node-${i}`,
            targetId: `node-${(i + 1) % values.length}`,
            label: "next",
            state: i === values.length - 1 ? "highlight" : "idle",
            directed: true,
        });
    }

    // Frame 0: the ring.
    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: `Circular linked list: [${values.join(" → ")}] → back to ${values[0]}.`,
        codeLineNumber: 0,
        layout: "graph",
        meta: { size: values.length },
    };
    step += 1;

    // Traverse one full cycle.
    for (let i = 0; i < values.length; i += 1) {
        yield {
            stepNumber: step,
            entities: nodes.map((n) => ({ ...n })),
            edges: edges.map((e) => ({ ...e })),
            description: `Advance the cursor to node ${i}.`,
            codeLineNumber: 1,
            layout: "graph",
            meta: { size: values.length },
        };
        step += 1;

        const current = nodes.map((n) => ({ ...n }));
        current[i] = { ...current[i], state: "comparing" as const };
        yield {
            stepNumber: step,
            entities: current,
            edges: edges.map((e) => ({ ...e })),
            description: `Cycling – visiting ${values[i]}.`,
            codeLineNumber: 2,
            layout: "graph",
            meta: { size: values.length },
        };
        step += 1;
    }

    // The closing edge brings us back to the start.
    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: `Full cycle complete – the last node points back to ${values[0]}.`,
        codeLineNumber: 3,
        layout: "graph",
        meta: { size: values.length },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: `Done – the ring of ${values.length} node(s) is intact after a full traversal.`,
        codeLineNumber: 4,
        layout: "graph",
        meta: { size: values.length },
    };
}

/** The Circular Linked List module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A circular linked list makes the last node point back to the first, forming a ring with no true beginning or end. Any node can serve as the entry point, and traversing long enough wraps around. This is ideal for round-robin scheduling and any loop that must cycle through elements forever.",
        invariants: [
            "The last node's next pointer targets the first node.",
            "Every node has exactly one outgoing next pointer.",
            "A full traversal visits each node once before returning to the start.",
        ],
        correctness:
            "Following next pointers from any node visits all nodes before repeating because the structure is a single cycle. Insertion after the tail rewires two pointers and keeps the ring closed. Deletion bypasses a node without breaking the cycle, so traversal correctness is preserved.",
        complexityRationale:
            "Insertion or deletion at a known node is O(1) pointer rewiring; search is O(n) because it may wrap the whole ring. Storage is one node per element, O(n).",
        uses: [
            "Round-robin CPU schedulers",
            "Game loops and rotating buffers",
            "Josephus-style elimination problems",
        ],
        references: [
            "Robert Sedgewick and Kevin Wayne, Algorithms, Section 1.3",
            "Donald Knuth, The Art of Computer Programming, Vol. 1, Section 2.3",
        ],
        workedExample:
            "Insert 7, 3, 9, 1 into a circular list: 7 points to 3, 3 to 9, 9 to 1, and 1 back to 7. Starting at 7 and taking four next steps visits 3, 9, 1, then returns to 7, confirming the ring. Deleting 9 rewires 3 to point directly to 1.",
    },
    id: "circular-linked-list",
    name: "Circular Linked List",
    category: "data-structures",
    complexity: { time: "O(1) known insert, O(n) search", space: "O(n)" },
    defaultInput: { values: [7, 3, 9, 1] },
    visualType: "graph",
    run,
    pseudocode: [
        "build the ring: each node points to the next and the last points to the first",
        "advance the cursor to the next node",
        "visit the node and compare its value",
        "follow the closing edge from the last node back to the first",
        "done: one full cycle visited every node once",
    ],
};

export default module;
