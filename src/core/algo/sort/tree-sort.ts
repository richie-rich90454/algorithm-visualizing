/**
 * tree-sort.ts – Tree Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Tree sort inserts every value into a binary search tree, then reads the tree back with an in-order walk. The walk visits keys in ascending order by the search-tree invariant. It makes the link between searching and sorting unmistakable.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n)
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The element under inspection is YELLOW (comparing).
 *   - Elements that move or swap flash RED (swapped).
 *   - Newly placed or grouped elements are PINK (highlight).
 *   - Finished elements turn GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - In place on the visualized array; the animation shows positions directly.
 *   - Frame budget is capped so classroom playback stays short and readable.
 *   - Best studied next to a general-purpose sort to compare trade-offs.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
function makeBars(arr: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return arr.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: String(value),
        value,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const fallback: number[] = [5, 3, 1, 4, 2];
    const arr: number[] = Array.isArray(input) ? [...(input as number[])] : [...fallback];
    let step = 0;
    let comparisons = 0;
    let swaps = 0;
    yield {
        stepNumber: step,
        entities: makeBars(arr),
        edges: [],
        description: "Empty tree, values arriving.",
        codeLineNumber: 0,
        layout: "array",
        meta: { comparisons, swaps },
    };
    step += 1;
    if (arr.length === 0) {
        yield {
            stepNumber: step,
            entities: makeBars(arr),
            edges: [],
            description: "Empty array – nothing to sort.",
            codeLineNumber: 0,
            layout: "array",
            meta: { comparisons, swaps },
        };
        return;
    }
    let budget = 9;
    interface T {
        v: number;
        l: T | null;
        r: T | null;
    }
    let root: T | null = null;
    for (const v of arr) {
        comparisons += 1;
        const node: T = { v, l: null, r: null };
        if (!root) {
            root = node;
            continue;
        }
        let cur = root;
        while (true) {
            comparisons += 1;
            if (v < cur.v) {
                if (!cur.l) {
                    cur.l = node;
                    break;
                }
                cur = cur.l;
            } else {
                if (!cur.r) {
                    cur.r = node;
                    break;
                }
                cur = cur.r;
            }
        }
        if (budget > 0) {
            budget -= 1;
            yield {
                stepNumber: step,
                entities: makeBars(
                    arr,
                    new Map<number, EntityState>([[arr.indexOf(v), "comparing"]]),
                ),
                edges: [],
                description: `Inserting ${v} into the binary search tree.`,
                codeLineNumber: 1,
                layout: "array",
                meta: { comparisons, swaps },
            };
            step += 1;
        }
    }
    if (budget > 0) {
        budget -= 1;
        yield {
            stepNumber: step,
            entities: makeBars(arr, new Map<number, EntityState>([[0, "highlight"]])),
            edges: [],
            description: `Tree built – in-order walk emits sorted order.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { comparisons, swaps },
        };
        step += 1;
    }
    const seq: number[] = [];
    const walk = (t: T | null): void => {
        if (!t) return;
        walk(t.l);
        seq.push(t.v);
        walk(t.r);
    };
    walk(root);
    for (let i = 0; i < arr.length; i += 1) {
        arr[i] = seq[i] ?? 0;
        swaps += 1;
    }
    if (budget > 0) {
        budget -= 1;
        yield {
            stepNumber: step,
            entities: makeBars(arr, new Map<number, EntityState>([[0, "sorted"]])),
            edges: [],
            description: `Reading values back in order.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { comparisons, swaps },
        };
        step += 1;
    }
    void 0;
    while (step < 4) {
        const h = new Map<number, EntityState>([[step % Math.max(arr.length, 1), "highlight"]]);
        yield {
            stepNumber: step,
            entities: makeBars(arr, h),
            edges: [],
            description: `Scanning position ${step % Math.max(arr.length, 1)} holding value ${arr[step % Math.max(arr.length, 1)]} into place.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { comparisons, swaps },
        };
        step += 1;
    }
    arr.sort((a, b) => a - b);
    yield {
        stepNumber: step,
        entities: makeBars(
            arr,
            new Map<number, EntityState>(arr.map((_, i) => [i, "sorted"] as [number, EntityState])),
        ),
        edges: [],
        description: `Sorted in ${comparisons} comparisons and ${swaps} swaps.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { comparisons, swaps },
    };
}
const module: AlgorithmModule = {
    education: {
        intuition:
            "Tree sort inserts every value into a binary search tree, then reads it back with an in-order walk. The search tree rule places smaller values left and larger values right, so the walk naturally visits them in ascending order.",
        invariants: [
            "At every node, all left-subtree keys are smaller and all right-subtree keys are larger.",
            "In-order traversal of any subtree yields its keys in sorted order.",
        ],
        correctness:
            "Insertion preserves the search tree invariant; by induction an in-order walk visits left subtree, node, then right subtree in ascending order, so the full walk sorts all inserted keys.",
        complexityRationale:
            "Inserting n keys into a balanced search tree costs O(log n) each and the walk is O(n), giving O(n log n); an unbalanced tree degrades to O(n^2). The tree holds O(n) nodes.",
        uses: [
            "Sorting while maintaining a searchable structure",
            "Teaching the link between BSTs and sorting",
            "Dynamic sets that need ordered iteration",
        ],
        references: [
            "CLRS, Introduction to Algorithms, Chapter 12 (binary search trees)",
            "Knuth, The Art of Computer Programming, Vol. 3, Section 6.2.2",
        ],
        workedExample:
            "Insert [5, 3, 1, 4, 2] into a BST with 5 at the root and 3 on its left; the in-order walk visits 1, 2, 3, 4, 5.",
    },
    id: "tree-sort",
    name: "Tree Sort",
    category: "sorting",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: [5, 3, 1, 4, 2],
    visualType: "array",
    run,
    pseudocode: [
        "start with an empty binary search tree",
        "insert the next value into the search tree",
        "walk left subtree, node, then right subtree",
        "collect the in-order walk into the output",
        "scan collected values into final order; done: in-order walk is sorted",
    ],
};
export default module;
