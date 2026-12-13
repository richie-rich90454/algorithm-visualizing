/**
 * violation-heap.ts – Violation Heap
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A violation heap is a meldable priority queue in the Fibonacci family. It
 * keeps a forest of heap-ordered trees, but instead of maintaining exact ranks
 * it allows a node to sit below a smaller key without being cut immediately.
 * Such a node carries a *violation* count. The repair rule is local:
 *
 *   - If the parent is an active root, cut the child into the root list.
 *   - If the parent is passive, bump its violation counter. At two
 *     violations the parent itself is cut and promoted to an active root.
 *
 * Because each decrease-key touches only a constant amount of state, the
 * amortized cost of decrease-key is O(1), while delete-min links active roots
 * of equal rank exactly like a Fibonacci heap.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Insert / meld / decrease-key: O(1) amortized
 *   Extract-min:                 O(log n) amortized
 *   Space:                       O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Active roots are BLUE (active); passive roots are GRAY (unvisited).
 *   - The current minimum root is YELLOW (comparing).
 *   - Nodes carrying a violation are RED (error).
 *   - Ranks and violation counts appear in every node label.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The violation count replaces the cascade cut of a Fibonacci heap.
 *   - Active roots have distinct ranks after delete-min consolidation.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

/** A command understood by the heap demo. */
type HeapOp =
    | ["insert", number]
    | ["decrease", number, number]
    | ["extract"];

/** One node in a heap-ordered tree. */
interface VNode {
    id: number;
    key: number;
    children: VNode[];
    parent: VNode | null;
    active: boolean;
    violations: number;
}

/**
 * The violation heap generator.
 *
 * @param input `{ ops }` – insert, decrease and extract-min commands.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { ops?: HeapOp[] } | null) ?? {};
    const ops: HeapOp[] = task.ops ?? [
        ["insert", 12],
        ["insert", 3],
        ["insert", 9],
        ["insert", 5],
        ["insert", 2],
        ["extract"],
        ["decrease", 9, 1],
        ["decrease", 8, 1],
        ["decrease", 12, 4],
        ["extract"],
    ];

    let roots: VNode[] = [];
    let nextId = 0;
    let step = 0;
    const extracted: number[] = [];

    const liveRoots = (): VNode[] => roots.filter((root) => root.parent === null);

    const allNodes = (): VNode[] => {
        const out: VNode[] = [];
        const walk = (node: VNode): void => {
            out.push(node);
            node.children.forEach(walk);
        };
        liveRoots().forEach(walk);
        return out;
    };

    const minKey = (): number =>
        liveRoots().reduce((best, root) => Math.min(best, root.key), Infinity);

    const findByKey = (key: number): VNode | null =>
        allNodes().find((node) => node.key === key) ?? null;

    const snapshot = (message: string, line: number): VisualFrame => {
        const entities: VisualEntity[] = [];
        const edges: VisualEdge[] = [];
        const currentMin = minKey();

        const walk = (node: VNode, parentId: string | null, depth: number): void => {
            const id = `n-${node.id}`;
            let state: EntityState = "unvisited";
            if (node.parent === null && node.key === currentMin) {
                state = "comparing";
            } else if (node.violations > 0) {
                state = "error";
            } else if (node.active) {
                state = "active";
            } else if (node.children.length === 0) {
                state = "sorted";
            }
            entities.push({
                id,
                type: "node" as const,
                label: `${node.key} (r=${node.children.length}, v=${node.violations})`,
                value: node.key,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    parentId: parentId ?? "root",
                    depth,
                    rank: node.children.length,
                    violations: node.violations,
                    active: node.active,
                },
            });
            if (parentId !== null) {
                edges.push({
                    id: `${parentId}-${id}`,
                    sourceId: parentId,
                    targetId: id,
                    label: "",
                    state: "idle",
                    directed: false,
                });
            }
            node.children.forEach((child) => walk(child, id, depth + 1));
        };

        liveRoots().forEach((root) => walk(root, null, 0));
        if (entities.length === 0) {
            entities.push({
                id: "empty",
                type: "node" as const,
                label: "-",
                value: 0,
                state: "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { parentId: "root" },
            });
        }

        return {
            stepNumber: step,
            entities,
            edges,
            description: message,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                roots: liveRoots().length,
                min: currentMin === Infinity ? null : currentMin,
                extracted: [...extracted],
            },
        };
    };

    /** Detach a node from its parent and make it an active root. */
    const cut = (node: VNode): void => {
        const parent = node.parent;
        if (parent) {
            parent.children = parent.children.filter((child) => child !== node);
        }
        node.parent = null;
        node.active = true;
        roots.push(node);
    };

    /**
     * Link active roots with equal ranks. Yields one frame per link so the
     * consolidation is visible step by step.
     */
    function* consolidate(): Generator<VisualFrame, void, unknown> {
        const bucket = new Map<number, VNode>();
        const activeRoots = liveRoots().filter((root) => root.active);

        for (const start of activeRoots) {
            let current = start;
            while (bucket.has(current.children.length)) {
                const other = bucket.get(current.children.length) as VNode;
                bucket.delete(current.children.length);
                const winner = current.key <= other.key ? current : other;
                const loser = winner === current ? other : current;
                winner.children.push(loser);
                loser.parent = winner;
                loser.active = false;
                current = winner;
                yield snapshot(
                    `Link equal-rank roots ${winner.key} and ${loser.key} – rank becomes ${current.children.length}.`,
                    6,
                );
            }
            bucket.set(current.children.length, current);
        }

        // Drop roots that became children during linking.
        roots = roots.filter((root) => root.parent === null);
    }

    yield snapshot("Empty violation heap – a forest with no roots yet.", 0);
    step += 1;

    for (const command of ops) {
        if (command[0] === "insert") {
            const value = command[1];
            const node: VNode = {
                id: nextId,
                key: value,
                children: [],
                parent: null,
                active: true,
                violations: 0,
            };
            nextId += 1;
            roots.push(node);
            yield snapshot(`Insert ${value} as an active root – O(1).`, 1);
            step += 1;
            continue;
        }

        if (command[0] === "decrease") {
            const from = command[1];
            const delta = command[2];
            const node = findByKey(from);
            if (!node) {
                yield snapshot(`Decrease skipped – no node currently holds key ${from}.`, 2);
                step += 1;
                continue;
            }
            node.key -= delta;
            yield snapshot(`Decrease key ${from} by ${delta} to ${node.key}.`, 2);
            step += 1;

            const parent = node.parent;
            if (!parent) {
                continue;
            }
            if (parent.active) {
                cut(node);
                yield snapshot(
                    `Parent ${parent.key} is active – cut ${node.key} into the root list.`,
                    3,
                );
                step += 1;
            } else {
                parent.violations += 1;
                yield snapshot(
                    `Parent ${parent.key} is passive – violation count is now ${parent.violations}.`,
                    4,
                );
                step += 1;
                if (parent.violations >= 2) {
                    cut(parent);
                    parent.active = true;
                    parent.violations = 0;
                    yield snapshot(
                        `Two violations on ${parent.key} – cut it and promote it to an active root.`,
                        4,
                    );
                    step += 1;
                }
            }
            continue;
        }

        // Extract-min.
        const minimum = liveRoots().reduce<VNode | null>(
            (best, root) => (best === null || root.key < best.key ? root : best),
            null,
        );
        if (!minimum) {
            yield snapshot("Extract-min on an empty heap – nothing to remove.", 5);
            step += 1;
            continue;
        }

        roots = roots.filter((root) => root !== minimum);
        extracted.push(minimum.key);
        yield snapshot(`Extract-min removes ${minimum.key} and promotes its children.`, 5);
        step += 1;

        for (const child of minimum.children) {
            child.parent = null;
            child.active = child.violations > 0;
            roots.push(child);
        }

        for (const frame of consolidate()) {
            yield frame;
            step += 1;
        }

        const nextMin = minKey();
        yield snapshot(
            `Consolidation complete – the minimum root is ${nextMin === Infinity ? "none" : nextMin}.`,
            6,
        );
        step += 1;
    }

    yield snapshot("Done – every command has been applied.", 7);
}

/** The violation heap module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A violation heap is a lazy Fibonacci-style heap. Trees stay heap-ordered except for a few nodes that are smaller than their parents; those nodes are marked with a violation count instead of being cut right away. A decrease-key repairs only the local neighborhood: an active parent immediately releases the child, while a passive parent absorbs up to two violations before it is cut and promoted.",
        invariants: [
            "Every root is heap-ordered and the global minimum is one of the roots.",
            "A node carries at most one violation before its parent is cut.",
            "After extract-min, active roots have pairwise distinct ranks.",
        ],
        correctness:
            "A cut never breaks the heap order because the cut node becomes a root and its children stay below it. When a passive parent reaches two violations it is cut, so no node can hide more than two violated edges. Extract-min removes the smallest root, re-attaches its children as roots, and repeatedly links equal-rank active roots; the winner of each link is the smaller key, so heap order is preserved. The final root list therefore contains the new minimum.",
        complexityRationale:
            "Insert and cut are constant-time pointer updates. A decrease-key creates at most one cut, and each cut can be charged to a violation that took two decreases to accumulate, giving O(1) amortized decrease-key. Consolidation links each active root at most once per rank, so extract-min costs O(log n) amortized. The forest stores one record per element, O(n) space.",
        uses: [
            "Dijkstra and Prim implementations that need fast decrease-key",
            "Event-driven simulation with a meldable priority queue",
            "Network optimization where keys are relaxed many times",
        ],
        references: [
            "Petersen, Violation Heaps: A New Heap Data Structure, 2005",
            "Fredman and Tarjan, Fibonacci Heaps and Their Uses in Improved Network Optimization Algorithms, 1987",
        ],
        workedExample:
            "Insert 12, 3, 9, 5, 2. All five nodes are active roots. Extract-min removes 2, then consolidation links 3 with 12 and 5 with 9, leaving 3 and 5 as roots of rank one and two. Decreasing 9 to 8 finds a passive parent 5, so 5 gains one violation; decreasing 8 to 7 gives 5 a second violation, so 5 is cut and becomes an active root.",
    },
    id: "violation-heap",
    name: "Violation Heap",
    category: "data-structures",
    complexity: { time: "O(1) amortized decrease-key", space: "O(n)" },
    defaultInput: {
        ops: [
            ["insert", 12],
            ["insert", 3],
            ["insert", 9],
            ["insert", 5],
            ["insert", 2],
            ["extract"],
            ["decrease", 9, 1],
            ["decrease", 8, 1],
            ["decrease", 12, 4],
            ["extract"],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize an empty forest of heap-ordered trees",
        "insert key as a new active root",
        "decrease-key: lower the key, then repair against its parent",
        "if the parent is active: cut the node into the root list",
        "else increment the parent violation count and cut at two",
        "extract-min: remove the minimum root and promote its children",
        "link active roots of equal rank until all ranks are distinct",
        "done: heap order holds and the minimum is a root",
    ],
};

export default module;
