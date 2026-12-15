/**
 * thin-heap.ts – Thin Heap
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A thin heap is a meldable heap in the Fibonacci-heap family that keeps its
 * trees closer to binomial shape. Every node carries a rank, and a node is
 * "thin" when its rank exceeds its number of children by one and "thick" when
 * the two are equal. Linking two roots of equal rank behaves differently in
 * each case: a thin parent keeps its rank and becomes thick, while a thick
 * parent increments its rank. Cuts during decrease-key are what make a node
 * thin in the first place, by removing one of its children without lowering
 * its rank. Because ranks advance only when necessary, the trees stay closer
 * to binomial shape than in a plain Fibonacci heap.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Insert / meld / decrease-key: O(1) amortized
 *   Delete-min:                  O(log n) amortized
 *   Space:                       O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Every root's tree is drawn as a node-edge forest.
 *   - Node labels show key, rank, and t (thin) or k (thick).
 *   - The current minimum root is highlighted.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Rank minus child count is always 0 (thick) or 1 (thin).
 *   - Consolidation links equal-rank roots until each rank is unique.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Node = {
    key: number;
    rank: number;
    children: Node[];
    parent: Node | null;
};

type Op =
    | { op: "insert"; key: number }
    | { op: "extract" }
    | { op: "decrease"; from: number; to: number };

const DEFAULT_OPERATIONS: Op[] = [
    { op: "insert", key: 5 },
    { op: "insert", key: 3 },
    { op: "insert", key: 8 },
    { op: "insert", key: 1 },
    { op: "insert", key: 9 },
    { op: "insert", key: 2 },
    { op: "extract" },
    { op: "extract" },
    { op: "decrease", from: 5, to: 0 },
    { op: "insert", key: 10 },
    { op: "insert", key: 20 },
    { op: "insert", key: 30 },
    { op: "insert", key: 40 },
    { op: "extract" },
];

/**
 * The thin heap generator.
 *
 * @param input `{ operations }` – inserts, extracts, and decrease-key steps.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { operations?: Op[] } | null) ?? {};
    const operations = task.operations ?? DEFAULT_OPERATIONS;

    let roots: Node[] = [];
    let min: Node | null = null;
    let step = 0;

    const isThin = (node: Node): boolean => node.rank === node.children.length + 1;

    const frame = (
        description: string,
        codeLineNumber: number,
        extracted: number | null = null,
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        const edges: VisualEdge[] = [];
        let counter = 0;

        const walk = (node: Node): string => {
            const id = `n-${counter}`;
            counter += 1;
            entities.push({
                id,
                type: "node" as const,
                label: `${node.key} r${node.rank}${isThin(node) ? "t" : "k"}`,
                value: node.key,
                state: node === min ? "highlight" : "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    rank: node.rank,
                    children: node.children.length,
                    thin: isThin(node),
                },
            });
            for (const child of node.children) {
                const childId = walk(child);
                edges.push({
                    id: `${id}-${childId}`,
                    sourceId: id,
                    targetId: childId,
                    label: "",
                    state: "idle",
                    directed: true,
                });
            }
            return id;
        };

        for (const root of roots) walk(root);
        if (entities.length === 0) {
            entities.push({
                id: "empty",
                type: "node" as const,
                label: "empty",
                value: 0,
                state: "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { rank: 0, children: 0, thin: false },
            });
        }

        const result: VisualFrame = {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "tree",
            meta: { roots: roots.length, extracted },
        };
        step += 1;
        return result;
    };

    yield frame("Empty thin heap: no roots, minimum undefined.", 0);

    for (const operation of operations) {
        if (operation.op === "insert") {
            const node: Node = { key: operation.key, rank: 0, children: [], parent: null };
            yield frame(`Insert ${operation.key}: a singleton node of rank 0 is created.`, 1);
            roots.push(node);
            if (min === null || node.key < min.key) min = node;
            yield frame(`Meld ${operation.key} into the root list – minimum is now ${min.key}.`, 2);
            continue;
        }

        if (operation.op === "decrease") {
            let target: Node | null = null;
            const find = (node: Node): void => {
                if (target !== null) return;
                if (node.key === operation.from) {
                    target = node;
                    return;
                }
                for (const child of node.children) find(child);
            };
            for (const root of roots) find(root);
            const node = target as Node | null;
            if (node === null || operation.to > node.key) continue;

            const before = node.key;
            node.key = operation.to;
            if (min === null || node.key < min.key) min = node;
            yield frame(`Decrease key ${before} to ${node.key}.`, 3);

            if (node.parent !== null && node.key < node.parent.key) {
                const parent = node.parent;
                parent.children = parent.children.filter((child) => child !== node);
                node.parent = null;
                roots.push(node);
                yield frame(
                    `Heap order broke, so ${before} is cut. Parent ${parent.key} lost a child and is now thin (rank ${parent.rank} > ${parent.children.length} children).`,
                    4,
                );
            } else {
                yield frame(
                    "Heap order still holds, so no cut is needed and no node becomes thin.",
                    4,
                );
            }
            continue;
        }

        // extract-min
        if (min === null) continue;
        const removed = min;
        const childCount = removed.children.length;
        roots = roots.filter((node) => node !== removed);
        for (const child of removed.children) {
            child.parent = null;
            roots.push(child);
        }
        min = roots.reduce<Node | null>(
            (best, node) => (best === null || node.key < best.key ? node : best),
            null,
        );
        yield frame(
            `Extract-min: remove ${removed.key} and promote its ${childCount} child(ren) to roots.`,
            5,
            removed.key,
        );

        // Consolidation: link equal-rank roots.
        const buckets = new Map<number, Node[]>();
        let links = 0;
        let thinLinks = 0;
        let thickLinks = 0;
        for (const start of roots) {
            let current = start;
            for (;;) {
                const bucket = buckets.get(current.rank) ?? [];
                if (bucket.length === 0) {
                    bucket.push(current);
                    buckets.set(current.rank, bucket);
                    break;
                }
                const other = bucket.pop() as Node;
                const parent = current.key <= other.key ? current : other;
                const child = parent === current ? other : current;
                const parentWasThin = isThin(parent);
                child.parent = parent;
                parent.children.push(child);
                if (parentWasThin) {
                    thinLinks += 1;
                } else {
                    parent.rank += 1;
                    thickLinks += 1;
                }
                links += 1;
                current = parent;
            }
        }
        roots = [];
        for (const bucket of buckets.values()) roots.push(...bucket);
        min = roots.reduce<Node | null>(
            (best, node) => (best === null || node.key < best.key ? node : best),
            null,
        );

        yield frame(`Consolidation linked ${links} pair(s) of equal-rank roots.`, 6);
        yield frame(
            `Thin parents kept their rank ${thinLinks} time(s); thick parents incremented ${thickLinks} time(s).`,
            7,
        );
        yield frame(`Every rank bucket now holds one root – ${roots.length} root(s) remain.`, 8);
    }

    yield frame(
        min === null ? "Done: the heap is empty." : `Done: the new minimum is ${min.key}.`,
        9,
    );
}

/** The Thin Heap module, registered with the engine. */
const module: AlgorithmModule = {
    id: "thin-heap",
    name: "Thin Heap",
    category: "data-structures",
    complexity: { time: "O(1) insert, O(log n) delete-min", space: "O(n)" },
    defaultInput: { operations: DEFAULT_OPERATIONS },
    visualType: "tree",
    run,
    pseudocode: [
        "start with an empty thin heap: no roots and no minimum",
        "insert key k: create a singleton node of rank 0",
        "meld it into the root list, keeping the smallest key as the minimum",
        "decrease-key: lower a key and cut it loose if it breaks heap order",
        "the cut parent loses a child, so its rank now exceeds its child count",
        "extract-min: remove the minimum root and promote its children to roots",
        "consolidate: while two roots share a rank, link the larger key under the smaller",
        "linking a thin parent keeps its rank; linking a thick parent increments it",
        "repeat until every rank bucket holds at most one root",
        "done: the new minimum is the smallest remaining key",
    ],
    education: {
        intuition:
            "A thin heap borrows the meldable forest of a Fibonacci heap but polices the shape of its trees. Each node records a rank, and the gap between rank and child count says whether the node is thin (rank one more than children) or thick (rank equal to children). Linking equal-rank roots under that rule builds trees closer to binomial trees, so fewer roots survive consolidation and the expensive delete-min scan stays short.",
        invariants: [
            "Every node's rank minus its child count is 0 (thick) or 1 (thin).",
            "The heap-order property holds: a parent's key is never larger than its children's keys.",
            "After consolidation no two roots share a rank.",
        ],
        correctness:
            "Insert and meld only add roots, so heap order survives trivially. Decrease-key restores heap order by cutting a violating node and moving its subtree to the root list, which also explains why its old parent becomes thin. Extract-min removes the global minimum, promotes its children (each subtree stays heap-ordered), and links equal-rank roots with the smaller key on top, preserving heap order. Every link removes one root, so consolidation terminates with at most one root per rank, and a single scan finds the next minimum.",
        complexityRationale:
            "Insert, meld, and decrease-key touch a constant number of pointers, O(1) amortized, with the cut charged to the rank potential. Extract-min links O(log n) roots and scans O(log n) rank buckets, and rank-based linking bounds tree height by O(log n), giving O(log n) amortized. The forest stores one node per key, O(n) space.",
        uses: [
            "Priority queues in graph algorithms that need fast melding",
            "Event simulation where many heaps are merged",
            "Teaching the family of meldable heaps beyond Fibonacci heaps",
        ],
        references: [
            "N. J. A. Harvey and K. Zatloukal, Thin Heaps: A New Flavor of Meldable Heap, 2004",
            "M. L. Fredman and R. E. Tarjan, Fibonacci Heaps and Their Uses in Improved Network Optimization Algorithms, Journal of the ACM, 1987",
            "T. H. Cormen, C. E. Leiserson, R. L. Rivest, and C. Stein, Introduction to Algorithms, Chapter 19",
        ],
        workedExample:
            "Insert 5, 3, 8, 1, 9, 2, then extract the minimum 1. Consolidation links equal rank-0 roots: 3 goes under 5, 9 under 8, and 8 under 5, so 5 ends with rank 2. Decreasing 9 to 0 cuts it from 8, and 8 loses a child without losing rank, so it turns thin. A later link involving that thin root keeps its rank instead of incrementing it.",
    },
};

export default module;
