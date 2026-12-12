/**
 * union-split-find.ts – Union-Split-Find over an Ordered Universe
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The union-split-find (USF) data structure maintains a partition of the
 * ordered universe {0, 1, ..., n-1} into contiguous sets. It supports three
 * operations:
 *
 *   - find(x):   the representative (smallest element) of x's set
 *   - union(x):  merge x's set with the set immediately to its right
 *   - split(x):  cut x's set just before x
 *
 * A Fenwick tree over "boundary" bits makes all three O(log n): a set starts
 * exactly where the boundary bit is 1, find is a predecessor query, union
 * clears the next boundary, and split sets one.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(log n) per operation
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 shows the boundary bits.
 *   - Row 1 shows each element colored by its current set.
 *   - The operated element is YELLOW (comparing); its set is BLUE (active).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The predecessor query is the whole trick: sets are runs of 0s after a 1.
 *   - Used in offline dynamic connectivity and in incremental planarity tests.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * A Fenwick (binary indexed) tree with a select operation.
 *
 * `select(k)` returns the 0-based position of the k-th one bit (k is 1-based).
 */
class Fenwick {
    private tree: number[];

    constructor(private readonly size: number) {
        this.tree = new Array<number>(size + 1).fill(0);
    }

    add(index: number, delta: number): void {
        for (let x = index + 1; x <= this.size; x += x & -x) {
            this.tree[x] = (this.tree[x] ?? 0) + delta;
        }
    }

    prefix(index: number): number {
        let sum = 0;
        for (let x = index + 1; x > 0; x -= x & -x) {
            sum += this.tree[x] ?? 0;
        }
        return sum;
    }

    /** Position of the k-th set bit, 0-based. */
    select(k: number): number {
        let index = 0;
        let bit = 1;
        while (bit * 2 <= this.size) {
            bit *= 2;
        }
        for (let stride = bit; stride > 0; stride >>= 1) {
            const next = index + stride;
            if (next <= this.size && (this.tree[next] ?? 0) < k) {
                index = next;
                k -= this.tree[next] ?? 0;
            }
        }
        return index;
    }
}

type Operation = [string, number];

/**
 * Build the two-row display: boundary bits above, elements below.
 *
 * @param size Universe size.
 * @param boundary Whether each position starts a set.
 * @param activeElement The element the current operation touches.
 * @param representative Reads the representative of a position.
 * @returns Cell entities for both rows.
 */
function buildCells(
    size: number,
    boundary: boolean[],
    activeElement: number,
    representative: (x: number) => number,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    const activeSet = representative(activeElement);
    for (let index = 0; index < size; index += 1) {
        cells.push({
            id: `b-${index}`,
            type: "cell" as const,
            label: boundary[index] ? "1" : "0",
            value: boundary[index] ? 1 : 0,
            state: boundary[index] ? ("sorted" as EntityState) : "unvisited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: index },
        });
    }
    for (let index = 0; index < size; index += 1) {
        const rep = representative(index);
        const state: EntityState =
            index === activeElement
                ? "comparing"
                : rep === activeSet
                  ? "active"
                  : "unvisited";
        cells.push({
            id: `e-${index}`,
            type: "cell" as const,
            label: String(index),
            value: index,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 1, col: index, set: rep },
        });
    }
    return cells;
}

/**
 * The Union-Split-Find generator.
 *
 * @param input `{ size, operations }` where each operation is `[kind, x]`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { size?: number; operations?: Operation[] } | null) ?? {};
    const size = Math.max(1, task.size ?? 8);
    const operations: Operation[] = task.operations ?? [
        ["union", 0],
        ["union", 1],
        ["union", 2],
        ["split", 2],
        ["find", 3],
        ["union", 3],
        ["find", 4],
    ];

    const boundary = new Array<boolean>(size).fill(true);
    const tree = new Fenwick(size);
    for (let index = 0; index < size; index += 1) {
        tree.add(index, 1);
    }

    const find = (x: number): number => tree.select(tree.prefix(x));
    const nextBoundary = (x: number): number => {
        const rank = tree.prefix(x);
        const total = tree.prefix(size - 1);
        return rank < total ? tree.select(rank + 1) : -1;
    };

    let step = 0;
    const frame = (
        line: number,
        description: string,
        x: number,
        meta: Record<string, number | string>,
    ): VisualFrame => {
        const snapshot: VisualFrame = {
            stepNumber: step,
            entities: buildCells(size, boundary, x, find),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta,
        };
        step += 1;
        return snapshot;
    };

    const boundaryString = (): string => {
        const starts: number[] = [];
        for (let index = 0; index < size; index += 1) {
            if (boundary[index]) {
                starts.push(index);
            }
        }
        return starts.join(",");
    };

    yield frame(
        0,
        `Universe of ${size} elements – initially every element is its own set (all boundaries set).`,
        -1,
        { boundaries: boundaryString() },
    );

    for (const [rawKind, rawX] of operations) {
        const kind = String(rawKind).toLowerCase();
        const x = Math.max(0, Math.min(size - 1, rawX));
        const before = find(x);

        if (kind === "find") {
            yield frame(1, `find(${x}) – descending to the set boundary.`, x, {
                operation: kind,
                x,
            });
            yield frame(1, `find(${x}) = ${before}.`, x, {
                operation: kind,
                x,
                result: before,
                boundaries: boundaryString(),
            });
        } else if (kind === "union") {
            yield frame(2, `union(${x}) – look up the next boundary after set ${before}.`, x, {
                operation: kind,
                x,
            });
            const next = nextBoundary(before);
            if (next >= 0) {
                boundary[next] = false;
                tree.add(next, -1);
            }
            const after = find(x);
            yield frame(
                3,
                next >= 0
                    ? `Cleared boundary ${next} – sets merged, representative is now ${after}.`
                    : `Set ${before} is already the rightmost set – nothing to merge.`,
                x,
                { operation: kind, x, result: after, boundaries: boundaryString() },
            );
        } else {
            yield frame(4, `split(${x}) – cut the set before ${x} if needed.`, x, {
                operation: kind,
                x,
            });
            const already = boundary[x] || x === 0;
            if (!already) {
                boundary[x] = true;
                tree.add(x, 1);
            }
            yield frame(
                5,
                already
                    ? `Position ${x} already starts a set – split is a no-op.`
                    : `Inserted boundary ${x} – the set is cut in two.`,
                x,
                { operation: kind, x, result: find(x), boundaries: boundaryString() },
            );
        }
    }

    yield frame(
        6,
        `Done – ${boundaryString().split(",").length} set(s) remain: ${boundaryString().replaceAll(",", ", ")}.`,
        -1,
        { boundaries: boundaryString() },
    );
}

/** The Union-Split-Find module, registered with the engine. */
const module: AlgorithmModule = {

    education: {
        intuition:
            "Keep a partition of the ordered universe into runs. Mark the first element of each run with a boundary bit. Then find is a predecessor query, union deletes the next boundary, and split inserts one. A Fenwick tree answers predecessor in logarithmic time.",
        invariants: [
            "Boundary bit 0 is always set, so every set has a representative.",
            "A position starts a set exactly when its boundary bit is 1.",
            "find(x) returns the greatest boundary position at or before x.",
        ],
        correctness:
            "By induction on the operations, the boundary bits describe exactly the current partition into contiguous sets. find selects the k-th boundary where k is the count up to x, which is the last boundary at or before x. union removes the next boundary, merging precisely the two adjacent sets. split adds a boundary at x, cutting precisely the set containing x. Each operation updates the bit set and nothing else, so the representation stays consistent.",
        complexityRationale:
            "Each Fenwick update walks O(log n) nodes and each prefix sum does the same. Select uses binary lifting over the tree heights, also O(log n). The bit array and tree use O(n) space.",
        uses: [
            "Offline dynamic connectivity on an ordered timeline",
            "Incremental planarity testing",
            "Managing intervals in computational geometry sweep lines",
        ],
        references: [
            "Yellin, \"Representing Sets of Integers\", ACM Transactions on Database Systems, 1994",
            "Galler and Fischer, \"An Improved Equivalence Algorithm\", Communications of the ACM, 1964",
        ],
        workedExample:
            "Start with eight singleton sets. union(0) clears boundary 1, giving {0,1}. union(1) clears boundary 2, giving {0,1,2}. union(2) clears 3, giving {0,1,2,3}. split(2) sets boundary 2, restoring {0,1} and {2,3}. find(3) now returns 2.",
    },
    id: "union-split-find",
    name: "Union-Split-Find",
    category: "data-structures",
    complexity: { time: "O(log n) per operation", space: "O(n)" },
    defaultInput: {
        size: 8,
        operations: [
            ["union", 0],
            ["union", 1],
            ["union", 2],
            ["split", 2],
            ["find", 3],
            ["union", 3],
            ["find", 4],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "mark position 0 as the only set boundary",
        "find(x): count boundaries up to x, select the last one",
        "union(x): locate the next boundary after find(x)",
        "clear that boundary so the two adjacent sets merge",
        "split(x): if x is not already a boundary and x > 0",
        "insert a boundary at x to cut the set in two",
        "done: the boundary bits describe the final partition",
    ],
};

export default module;
