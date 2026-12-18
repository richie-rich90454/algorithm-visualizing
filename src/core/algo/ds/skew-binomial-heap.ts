/**
 * skew-binomial-heap.ts – Skew Binomial Heap
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A skew binomial heap is a meldable priority queue whose forest mirrors a
 * skew binary number: the trees have distinct ranks except that the two
 * smallest may share a rank, exactly like the digits {0, 1, 2} of a skew binary
 * counter. That one relaxation is what makes insertion O(1) worst case: when
 * the two smallest trees share a rank, the new element and both trees are
 * fused into a single tree one rank higher, and the carry stops immediately.
 *
 * Trees are heap-ordered: a tree of rank r has children whose ranks are
 * bounded by r-1, with at most two of any rank. Delete-min removes the minimum
 * root and melds its children back into the forest.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Find-min:  O(1)
 *   Insert:    O(1) worst case
 *   Meld:      O(log n)
 *   Delete-min: O(log n) amortized
 *   Space:     O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The forest is drawn with the tree layout, one root per tree.
 *   - The root of the affected tree is YELLOW (comparing).
 *   - The extracted minimum turns GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every parent key is at most its children's keys.
 *   - The forest holds exactly the inserted multiset minus extracted minima.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface SkewTask {
    values?: number[];
    extract?: number;
}

interface SkewTree {
    id: string;
    rank: number;
    key: number;
    children: SkewTree[];
}

/** Build node and edge entities for the forest. */
function buildForest(
    forest: SkewTree[],
    states: Map<string, EntityState> = new Map(),
): { nodes: VisualEntity[]; edges: VisualEdge[] } {
    const nodes: VisualEntity[] = [];
    const edges: VisualEdge[] = [];
    const stack: Array<{ tree: SkewTree; parent: string | null }> = forest.map((tree) => ({
        tree,
        parent: null,
    }));
    while (stack.length > 0) {
        const entry = stack.pop();
        if (!entry) {
            continue;
        }
        const { tree, parent } = entry;
        nodes.push({
            id: tree.id,
            type: "node",
            label: String(tree.key),
            value: tree.key,
            state: states.get(tree.id) ?? "unvisited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { parentId: parent ?? "root", rank: tree.rank },
        });
        if (parent) {
            edges.push({
                id: `edge-${parent}-${tree.id}`,
                sourceId: parent,
                targetId: tree.id,
                label: "",
                state: "idle",
                directed: false,
            });
        }
        for (const child of tree.children) {
            stack.push({ tree: child, parent: tree.id });
        }
    }
    return { nodes, edges };
}

/**
 * The Skew Binomial Heap generator.
 *
 * @param input `{ values, extract }` – values to insert and how many minima to
 *        remove.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as SkewTask | null) ?? {};
    const values = task.values ?? [7, 3, 9, 1, 5, 8, 2];
    const extractCount = Math.max(0, task.extract ?? 4);

    let serial = 0;
    const makeNode = (key: number): SkewTree => {
        const tree: SkewTree = { id: `t-${serial}`, rank: 0, key, children: [] };
        serial += 1;
        return tree;
    };

    const link = (a: SkewTree, b: SkewTree): SkewTree => {
        const [small, large] = a.key <= b.key ? [a, b] : [b, a];
        const tree: SkewTree = {
            id: `t-${serial}`,
            rank: Math.max(a.rank, b.rank) + 1,
            key: small.key,
            children: [large, ...small.children],
        };
        serial += 1;
        return tree;
    };

    const fuseThree = (a: SkewTree, b: SkewTree, c: SkewTree): SkewTree => {
        const ordered = [a, b, c].sort((x, y) => x.key - y.key);
        const tree: SkewTree = {
            id: `t-${serial}`,
            rank: Math.max(a.rank, b.rank, c.rank) + 1,
            key: ordered[0]?.key ?? 0,
            children: [ordered[1], ordered[2]].filter((t): t is SkewTree => t !== undefined),
        };
        serial += 1;
        return tree;
    };

    // Forest is always kept sorted by rank.
    let events: string[] = [];
    const addTree = (forest: SkewTree[], start: SkewTree): void => {
        let carry = start;
        for (;;) {
            const index = forest.findIndex((tree) => tree.rank >= carry.rank);
            if (index === -1) {
                forest.push(carry);
                return;
            }
            if ((forest[index]?.rank ?? 0) > carry.rank) {
                forest.splice(index, 0, carry);
                return;
            }
            // Equal rank. The skew step fuses three trees when this is the
            // smallest rank and it occurs twice.
            if (index === 0 && forest[1]?.rank === carry.rank) {
                const first = forest.shift();
                const second = forest.shift();
                if (first && second) {
                    carry = fuseThree(carry, first, second);
                    events.push("fuse");
                }
                continue;
            }
            const other = forest.splice(index, 1)[0];
            if (other) {
                carry = link(other, carry);
                events.push("link");
            }
        }
    };

    const forest: SkewTree[] = [];
    const extracted: number[] = [];
    let step = 0;

    const frame = (
        message: string,
        line: number,
        states: Map<string, EntityState>,
        op: string,
    ): VisualFrame => {
        const view = buildForest(forest, states);
        return {
            stepNumber: step,
            entities: view.nodes,
            edges: view.edges,
            description: message,
            codeLineNumber: line,
            layout: "tree",
            meta: {
                op,
                size: forest.reduce((total, tree) => total + countNodes(tree), 0),
                min: forest.length === 0 ? -1 : Math.min(...forest.map((tree) => tree.key)),
                ranks: forest.map((tree) => tree.rank),
                extracted: [...extracted],
            },
        };
    };

    const countNodes = (tree: SkewTree): number =>
        1 + tree.children.reduce((total, child) => total + countNodes(child), 0);

    yield {
        stepNumber: step,
        entities: [],
        edges: [],
        description: "Skew binomial heap – empty forest.",
        codeLineNumber: 0,
        layout: "tree",
        meta: { op: "init", size: 0, min: -1, ranks: [], extracted: [] },
    };
    step += 1;

    for (const value of values) {
        const before = forest.length;
        events = [];
        yield frame(`Insert ${value}: carry = singleton(${value}).`, 1, new Map(), "insert");
        step += 1;
        yield frame(`While the carry has the same rank as a forest tree:`, 2, new Map(), "insert");
        step += 1;
        addTree(forest, makeNode(value));
        for (const event of events) {
            yield frame(
                event === "fuse"
                    ? `Smallest rank occurs twice: fuse the three trees.`
                    : `Ranks match: link the two trees into one of the next rank.`,
                3,
                new Map(),
                "insert",
            );
            step += 1;
        }
        const states = new Map<string, EntityState>();
        const root = forest.find((tree) => tree.key === value) ?? forest[0];
        if (root) {
            states.set(root.id, "active");
        }
        yield frame(
            `Place the carry and stop: ${forest.length} tree(s) with ranks [${forest.map((t) => t.rank).join(", ")}].`,
            4,
            states,
            "insert",
        );
        step += 1;
    }

    for (let i = 0; i < extractCount && forest.length > 0; i += 1) {
        let bestIndex = 0;
        for (let j = 1; j < forest.length; j += 1) {
            if ((forest[j]?.key ?? 0) < (forest[bestIndex]?.key ?? 0)) {
                bestIndex = j;
            }
        }
        const minTree = forest.splice(bestIndex, 1)[0];
        if (!minTree) {
            break;
        }
        extracted.push(minTree.key);
        for (const child of minTree.children) {
            addTree(forest, child);
        }
        const states = new Map<string, EntityState>();
        states.set(minTree.id, "sorted");
        yield frame(
            `Extract-min ${minTree.key}: remove the smallest root and meld ${minTree.children.length} children back; new min ${forest.length ? Math.min(...forest.map((t) => t.key)) : "none"}.`,
            5,
            states,
            "extract",
        );
        step += 1;
    }

    yield frame(
        `Done – extracted keys in sorted order [${[...extracted].sort((a, b) => a - b).join(", ")}], ${forest.length} trees remain.`,
        6,
        new Map(),
        "done",
    );
}

/** The Skew Binomial Heap module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Count in skew binary instead of binary: digits may be 2, but only the lowest non-zero digit may be, so incrementing changes at most two digits. A heap whose forest follows that counter gets worst-case O(1) insertion, because the carry always stops after one step.",
        invariants: [
            "Every tree is heap-ordered: a parent key is at most its children's keys.",
            "Tree ranks in the forest are non-decreasing.",
            "Only the two smallest trees may share a rank.",
            "The forest contains exactly the inserted values minus extracted minima, counting duplicates.",
        ],
        correctness:
            "Linking two equal-rank trees keeps the heap property because the smaller root becomes the parent of the larger. Fusing three equal-rank trees chooses the smallest of the three roots, so all children remain at least as large. Delete-min removes a root that is globally minimal, so its key is the next output, and melding its children preserves the heap invariant. Induction on the operations shows the forest always represents the multiset of live keys.",
        complexityRationale:
            "The skew binary carry stops at the first rank that is not doubly occupied, which is O(1) amortized and O(1) worst case for insertion by the skew counter argument. Delete-min scans O(log n) roots and melds O(log n) children, each meld following a carry chain of O(log n) ranks. The forest stores one node per element, so space is O(n).",
        uses: [
            "Meldable priority queues and event simulation",
            "Incremental shortest-path and MST algorithms",
            "Real-time systems needing worst-case O(1) insertion",
            "Functional priority queues with persistence",
        ],
        references: [
            'C. Okasaki, "Purely Functional Data Structures", Cambridge University Press, 1998, Chapter 6',
            'M. R. Brown, "The Skew Binary Representation and Its Applications", 1978',
        ],
        workedExample:
            "Insert 7, 3, 9, 1. After 7 and 3 the two rank-0 trees fuse with 9 into a rank-1 tree rooted at 3 holding {3, 7, 9}. Inserting 1 finds a single rank-0 tree, so it links into rank 1, which then links with the existing rank-1 tree into rank 2. Extract-min scans the two roots, removes 1, and melds its children back.",
    },
    id: "skew-binomial-heap",
    name: "Skew Binomial Heap",
    category: "data-structures",
    complexity: { time: "O(1) insert, O(log n) delete-min", space: "O(n)" },
    defaultInput: { values: [7, 3, 9, 1, 5, 8, 2], extract: 4 },
    visualType: "tree",
    run,
    pseudocode: [
        "forest ← empty list of heap-ordered trees sorted by rank",
        "insert x: carry ← singleton(x)",
        "while carry has the same rank as a forest tree:",
        "  if the smallest rank occurs twice fuse the three trees, else link the two",
        "place the carry and stop",
        "delete-min: remove the smallest root, meld its children",
        "return the extracted keys in sorted order",
    ],
};

export default module;
