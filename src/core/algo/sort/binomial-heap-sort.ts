/**
 * binomial-heap-sort.ts – Binomial Heap Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A binomial heap is a forest of binomial trees, at most one per degree. A
 * binomial tree of degree k has a root with k children of degrees k-1 through
 * 0, so it holds exactly 2^k nodes. Merging two heaps is like adding binary
 * numbers: root lists combine by degree and two trees of the same degree are
 * linked, the larger root becoming a child of the smaller. Sorting inserts
 * every value and then extracts the minimum n times; each extraction reverses
 * the minimum root's children back into the forest.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) – insertion amortized O(1), extract-min O(log n)
 *   Space: O(n) – one node per value
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The display is the sorted output prefix, then the forest, then unread input.
 *   - The sorted prefix is GREEN (sorted).
 *   - The root being linked is YELLOW (comparing).
 *   - A tree that just became a child flashes RED (swapped).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Not stable.
 *   - Meldable: two heaps unite in O(log n) worst case.
 *   - The degree of every root is distinct after consolidation.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** A node of a binomial tree. */
interface BinNode {
    key: number;
    degree: number;
    child: BinNode | null;
    sibling: BinNode | null;
}

/**
 * Build the array of bar entities for a frame.
 *
 * @param arr The current display values.
 * @param states Optional index → state overrides for this frame.
 * @returns An array of `VisualEntity` bars with default positions.
 */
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

/** Level-order keys of one binomial tree. */
function treeValues(root: BinNode | null): number[] {
    if (!root) return [];
    const values: number[] = [];
    const queue: BinNode[] = [root];
    while (queue.length > 0) {
        const node = queue.shift() as BinNode;
        values.push(node.key);
        for (let child = node.child; child; child = child.sibling) {
            queue.push(child);
        }
    }
    return values;
}

/** Level-order keys of every tree in the forest. */
function forestValues(head: BinNode | null): number[] {
    const values: number[] = [];
    for (let root = head; root; root = root.sibling) {
        values.push(...treeValues(root));
    }
    return values;
}

/** One recorded event during a union, replayed as a frame. */
interface HeapEvent {
    line: number;
    description: string;
    values: number[];
    states: Array<[number, EntityState]>;
    extra: Record<string, number | boolean>;
}

/**
 * The Binomial Heap Sort generator.
 *
 * @param input The array of numbers to sort.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const source = Array.isArray(input) ? [...(input as number[])] : [5, 2, 4, 1, 3, 8, 6];
    const output: number[] = [];
    const pending = [...source];
    let heap: BinNode | null = null;
    let step = 0;
    let comparisons = 0;
    let links = 0;

    const frame = (
        codeLineNumber: number,
        description: string,
        values: number[],
        states: Array<[number, EntityState]> = [],
        extra: Record<string, number | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(values, new Map<number, EntityState>(states)),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { comparisons, links, extracted: output.length, ...extra },
    });

    const display = (head: BinNode | null): number[] => [
        ...output,
        ...forestValues(head),
        ...pending,
    ];

    const events: HeapEvent[] = [];
    const record = (
        line: number,
        description: string,
        head: BinNode | null,
        states: Array<[number, EntityState]>,
        extra: Record<string, number | boolean> = {},
    ): void => {
        events.push({ line, description, values: display(head), states, extra });
    };

    /** Link `child` under `parent`, both roots of equal degree. */
    const link = (child: BinNode, parent: BinNode): void => {
        child.sibling = parent.child;
        parent.child = child;
        parent.degree += 1;
        links += 1;
    };

    /** Union two forests, recording every link. */
    const union = (a: BinNode | null, b: BinNode | null): BinNode | null => {
        let merged: BinNode | null = null;
        let tail: BinNode | null = null;
        let x = a;
        let y = b;
        while (x || y) {
            let pick: BinNode;
            if (!y || (x && x.degree <= y.degree)) {
                pick = x as BinNode;
                x = x?.sibling ?? null;
            } else {
                pick = y as BinNode;
                y = y.sibling;
            }
            if (tail) tail.sibling = pick;
            else merged = pick;
            tail = pick;
        }
        if (tail) tail.sibling = null;
        if (!merged) return null;

        let previous: BinNode | null = null;
        let current: BinNode | null = merged;
        let next: BinNode | null = current.sibling;
        while (next) {
            comparisons += 1;
            if (
                current.degree !== next.degree ||
                (next.sibling && next.sibling.degree === current.degree)
            ) {
                previous = current;
                current = next;
            } else if (current.key <= next.key) {
                current.sibling = next.sibling;
                link(next, current);
                record(
                    2,
                    `${next.key} is linked under ${current.key} (degree ${current.degree}).`,
                    merged,
                    [[output.length + forestValues(merged).indexOf(current.key), "comparing"]],
                    { linked: true },
                );
            } else {
                if (previous) previous.sibling = next;
                else merged = next;
                link(current, next);
                record(
                    2,
                    `${current.key} is linked under ${next.key} (degree ${next.degree}).`,
                    merged,
                    [[output.length + forestValues(merged).indexOf(next.key), "swapped"]],
                    { linked: true },
                );
                current = next;
            }
            next = current.sibling;
        }
        return merged;
    };

    // Line 0: empty heap.
    yield frame(0, "Initial array – the binomial forest starts empty.", display(heap));
    step += 1;

    // Phase 1: insert every value.
    for (const value of source) {
        pending.shift();
        const singleton: BinNode = { key: value, degree: 0, child: null, sibling: null };
        heap = union(heap, singleton);
        while (events.length > 0) {
            const event = events.shift() as HeapEvent;
            yield frame(event.line, event.description, event.values, event.states, event.extra);
            step += 1;
        }
        yield frame(
            1,
            `Inserted ${value} – the forest holds ${forestValues(heap).length} value(s).`,
            display(heap),
        );
        step += 1;
    }

    // Phase 2: repeatedly extract the minimum.
    while (heap) {
        let minimum = heap;
        let previous: BinNode | null = null;
        let beforeMin: BinNode | null = null;
        for (let root: BinNode | null = heap; root; root = root.sibling) {
            comparisons += 1;
            if (root.key < minimum.key) {
                minimum = root;
                beforeMin = previous;
            }
            previous = root;
        }

        if (beforeMin) beforeMin.sibling = minimum.sibling;
        else heap = minimum.sibling;

        output.push(minimum.key);

        // Reverse the children into a fresh forest and merge it back.
        let children: BinNode | null = null;
        let child = minimum.child;
        while (child) {
            const next = child.sibling;
            child.sibling = children;
            children = child;
            child = next;
        }
        heap = union(heap, children);
        while (events.length > 0) {
            const event = events.shift() as HeapEvent;
            yield frame(event.line, event.description, event.values, event.states, event.extra);
            step += 1;
        }

        yield frame(
            3,
            `Extracted the minimum ${minimum.key} – output grows to ${output.length}.`,
            display(heap),
            [[output.length - 1, "sorted"]],
        );
        step += 1;

        yield frame(
            4,
            heap
                ? "The forest is nonempty – extract again."
                : "The forest is empty – the output is complete.",
            display(heap),
            output.map((_, index) => [index, "sorted" as EntityState]),
            { remaining: heap !== null },
        );
        step += 1;
    }

    // Line 5: the output is sorted.
    yield frame(
        5,
        `Done: ${output.join(", ")} is sorted after ${comparisons} comparisons and ${links} links.`,
        output,
        output.map((_, index) => [index, "sorted" as EntityState]),
    );
}

/** The Binomial Heap Sort module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Keep a collection of binary-counter trees. Insertion is a carry: two trees of the same degree link into one tree of the next degree. The smallest root is always the next output, and removing it turns its children back into trees to be merged.",
        invariants: [
            "Every tree in the forest is heap-ordered.",
            "After consolidation, at most one tree has each degree.",
            "The output prefix holds the smallest extracted values in order.",
        ],
        correctness:
            "Linking two heap-ordered trees of equal degree under the smaller root preserves the heap property and produces a tree of the next degree. Consolidation therefore restores the unique-degree invariant. The minimum over all roots is the global minimum, so extracting it and re-merging its children yields the next output correctly.",
        complexityRationale:
            "A forest of n nodes has O(log n) trees. Insertion merges root lists in O(log n) worst case and O(1) amortized. Extract-min scans O(log n) roots, reverses O(log n) children, and merges in O(log n). Sorting is n insertions plus n extractions, O(n log n). One node per value gives O(n) space.",
        uses: [
            "Meldable priority queues in graph algorithms",
            "Teaching the binary-counter analogy for heaps",
            "A simpler alternative to Fibonacci heaps with good worst-case bounds",
        ],
        references: [
            "Vuillemin, A data structure for manipulating priority queues, 1978",
            "CLRS, Introduction to Algorithms, Chapter 19",
        ],
        workedExample:
            "Insert 5, 2, 4: the forest holds trees of degree 0 (5), then links 5 under 2 giving degree 1, then 4 sits alone. Insert 1 links 4 under 1 and then the degree-1 tree under the degree-1 tree of 1, leaving one tree of degree 2 with root 1. Extract-min returns 1 and merges its children back.",
    },
    id: "binomial-heap-sort",
    name: "Binomial Heap Sort",
    category: "sorting",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: [5, 2, 4, 1, 3, 8, 6],
    visualType: "array",
    run,
    pseudocode: [
        "start: forest ← empty; output ← empty",
        "for each value v: forest ← union(forest, tree(v))",
        "union: merge root lists by degree; while two roots share a degree: link the larger under the smaller",
        "extract: append the forest minimum to output; remove it; forest ← union(forest, its children)",
        "if the forest is nonempty: go to line 3",
        "done: output is sorted",
    ],
};

export default module;
