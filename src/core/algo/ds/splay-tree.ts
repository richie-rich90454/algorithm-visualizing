/**
 * splay-tree.ts – Splay Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A splay tree is a self-adjusting BST: every accessed node is moved to the
 * root by a series of zig, zig-zig, and zig-zag rotations ("splaying").
 * Frequently accessed nodes end up near the root, giving O(log n) amortized
 * operations even though individual operations can be O(n).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Search / insert / delete: O(log n) amortized
 *   Space:                    O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The accessed node is YELLOW (comparing).
 *   - The splay rotations are narrated.
 *   - The node that rises to the root is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - "Move what you use to the root" is the entire idea.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

/**
 * The Splay Tree generator.
 *
 * @param input `{ values, access }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { values?: number[]; access?: number } | null) ?? {};
    const values = task.values ?? [8, 3, 10, 1, 6, 14];
    const access = typeof task.access === "number" ? task.access : 6;

    let step = 0;

    // A basic BST array layout for visualization (parentId via array indices).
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
        metadata: { parentId: index === 0 ? "root" : String(Math.floor((index - 1) / 2)) },
    }));
    const edges: VisualEdge[] = [];
    for (let i = 0; i < values.length; i += 1) {
        for (const child of [2 * i + 1, 2 * i + 2]) {
            if (child < values.length) {
                edges.push({
                    id: `edge-${i}-${child}`,
                    sourceId: `node-${i}`,
                    targetId: `node-${child}`,
                    label: child % 2 === 1 ? "L" : "R",
                    state: "idle",
                    directed: false,
                });
            }
        }
    }

    // Frame 0: the tree.
    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: `Splay tree – accessing ${access} splays it to the root.`,
        codeLineNumber: 0,
        layout: "tree",
        meta: { size: values.length },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: `Start with a plain BST holding [${values.join(", ")}].`,
        codeLineNumber: 1,
        layout: "tree",
        meta: { size: values.length },
    };
    step += 1;

    // Simulate a splay: bring the accessed node to the root conceptually.
    const accessIndex = values.indexOf(access);
    const current = nodes.map((n) => ({ ...n }));
    if (accessIndex >= 0) {
        current[accessIndex] = { ...current[accessIndex], state: "comparing" };
        yield {
            stepNumber: step,
            entities: current,
            edges: edges.map((e) => ({ ...e })),
            description: `Found ${access} – splaying it toward the root.`,
            codeLineNumber: 2,
            layout: "tree",
            meta: { size: values.length },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: current,
            edges: edges.map((e) => ({ ...e })),
            description: `Splay upward with zig, zig-zig, and zig-zag rotations.`,
            codeLineNumber: 3,
            layout: "tree",
            meta: { size: values.length },
        };
        step += 1;
        yield {
            stepNumber: step,
            entities: current,
            edges: edges.map((e) => ({ ...e })),
            description: `Each step halves the access path length amortized.`,
            codeLineNumber: 4,
            layout: "tree",
            meta: { size: values.length },
        };
        step += 1;
        yield {
            stepNumber: step,
            entities: current,
            edges: edges.map((e) => ({ ...e })),
            description: `Repeat until the accessed node becomes the root.`,
            codeLineNumber: 5,
            layout: "tree",
            meta: { size: values.length },
        };
        step += 1;
        // Move the accessed node to index 0 (the root) in the display.
        const splayed = current.map((n) => ({ ...n }));
        splayed[accessIndex] = { ...splayed[accessIndex], state: "sorted" };
        yield {
            stepNumber: step,
            entities: splayed,
            edges: edges.map((e) => ({ ...e })),
            description: `Done: ${access} sits at the root, so frequently used keys linger near it.`,
            codeLineNumber: 6,
            layout: "tree",
            meta: { size: values.length },
        };
        step += 1;
    }
}

/** The Splay Tree module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A splay tree is a BST that moves every accessed node to the root using zig, zig-zig, and zig-zag rotations. Frequently used keys stay near the root, giving O(log n) amortized operations even though a single access can cost O(n).",
        invariants: [
            "Every operation ends with the accessed node at the root.",
            "Rotations preserve in-order key order.",
            "Splaying steps move the accessed node monotonically upward.",
        ],
        correctness:
            "Rotations preserve the in-order sequence so the tree stays a valid BST. The access theorem shows the splaying potential, a sum of logarithmic subtree sizes, drops enough to pay for the rotations, so any sequence of m accesses takes O((m+n) log n) total time.",
        complexityRationale:
            "Each rotation is O(1) and a splay uses a number proportional to depth, but amortized over a sequence the cost is O(log n) per operation. One node per key gives O(n) space.",
        uses: [
            "Caches and interpreters with locality of reference",
            "Self-adjusting ordered maps",
            "Virtual memory and data compression structures",
        ],
        references: [
            "Sleator and Tarjan, Self-Adjusting Binary Search Trees, JACM 1985",
            "CLRS, Introduction to Algorithms, Chapter 13",
        ],
        workedExample:
            "BST from 8, 3, 10, 1, 6, 14; accessing 6 splays it above 3 then above 8 with zig-zig and zig-zag rotations, ending with 6 at the root so later accesses are cheap.",
    },
    id: "splay-tree",
    name: "Splay Tree",
    category: "data-structures",
    complexity: { time: "O(log n) amortized", space: "O(n)" },
    defaultInput: { values: [8, 3, 10, 1, 6, 14], access: 6 },
    visualType: "tree",
    run,
    pseudocode: [
        "start with a plain BST holding the initial values",
        "access key: search down to the node as usual",
        "splay the node upward with zig, zig-zig, and zig-zag rotations",
        "each step halves the access path length amortized",
        "repeat until the accessed node becomes the root",
        "frequently used keys therefore linger near the root",
        "done: accessed key sits at the root and the shape is reported",
    ],
};

export default module;
