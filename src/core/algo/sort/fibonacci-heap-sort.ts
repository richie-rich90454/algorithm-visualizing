/**
 * fibonacci-heap-sort.ts - Fibonacci Heap Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A Fibonacci heap is a collection of heap-ordered trees kept in a circular
 * root list. Inserting is lazy: the new key joins the root list in O(1) and the
 * minimum pointer is updated. Extracting the minimum removes the root, melds
 * its children back into the root list, and then consolidates trees of equal
 * degree by linking them. The amortized cost of an insert is O(1) and an
 * extract-min is O(log n), so sorting by repeated extraction is O(n log n)
 * while the interesting bookkeeping all happens during consolidation.
 *
 * This module uses the heap as a priority queue: insert every value, then
 * extract the minimum n times to produce the sorted output.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) amortized
 *   Space: O(n) for the heap nodes
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The sorted output prefix is GREEN (sorted).
 *   - The minimum about to be extracted is YELLOW (comparing).
 *   - Roots melded during consolidation are PINK (highlight).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Not stable.
 *   - Amortized bounds hide work in consolidation, not in extraction itself.
 *   - A decrease-key operation (not needed for sorting) is where it shines.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

class FibNode {
    key: number;
    degree = 0;
    parent: FibNode | null = null;
    child: FibNode | null = null;
    left: FibNode;
    right: FibNode;
    mark = false;

    constructor(key: number) {
        this.key = key;
        this.left = this;
        this.right = this;
    }
}

class FibHeap {
    min: FibNode | null = null;
    size = 0;
    links = 0;

    insert(key: number): void {
        const node = new FibNode(key);
        this.addToRootList(node);
        this.size += 1;
    }

    peek(): number | null {
        return this.min === null ? null : this.min.key;
    }

    private addToRootList(node: FibNode): void {
        if (this.min === null) {
            node.left = node;
            node.right = node;
            this.min = node;
            return;
        }
        node.left = this.min;
        node.right = this.min.right;
        this.min.right.left = node;
        this.min.right = node;
        if (node.key < this.min.key) this.min = node;
    }

    extractMin(): number | null {
        const z = this.min;
        if (z === null) return null;

        if (z.child !== null) {
            const children: FibNode[] = [];
            let cursor = z.child;
            do {
                children.push(cursor);
                cursor = cursor.right;
            } while (cursor !== z.child);
            for (const child of children) {
                child.parent = null;
                child.left.right = child.right;
                child.right.left = child.left;
                child.left = child;
                child.right = child;
                this.addToRootList(child);
            }
        }

        if (z.right === z) {
            this.min = null;
        } else {
            z.left.right = z.right;
            z.right.left = z.left;
            this.min = z.right;
            this.consolidate();
        }
        this.size -= 1;
        return z.key;
    }

    private consolidate(): void {
        const tableSize = Math.max(4, 2 * Math.ceil(Math.log2(this.size + 2)) + 2);
        const table: Array<FibNode | null> = new Array(tableSize).fill(null);

        const roots: FibNode[] = [];
        if (this.min !== null) {
            let cursor = this.min;
            do {
                roots.push(cursor);
                cursor = cursor.right;
            } while (cursor !== this.min);
        }

        for (const root of roots) {
            let x = root;
            x.left = x;
            x.right = x;
            let degree = x.degree;
            while (degree < table.length && table[degree] !== null) {
                let y = table[degree] as FibNode;
                if (x.key > y.key) {
                    const tmp = x;
                    x = y;
                    y = tmp;
                }
                this.link(y, x);
                table[degree] = null;
                degree += 1;
            }
            if (degree < table.length) table[degree] = x;
        }

        this.min = null;
        for (const node of table) {
            if (node !== null) {
                node.parent = null;
                node.left = node;
                node.right = node;
                this.addToRootList(node);
            }
        }
    }

    private link(y: FibNode, x: FibNode): void {
        y.parent = x;
        y.mark = false;
        if (x.child === null) {
            x.child = y;
            y.left = y;
            y.right = y;
        } else {
            y.left = x.child;
            y.right = x.child.right;
            x.child.right.left = y;
            x.child.right = y;
        }
        x.degree += 1;
        this.links += 1;
    }

    rootCount(): number {
        if (this.min === null) return 0;
        let count = 0;
        let cursor = this.min;
        do {
            count += 1;
            cursor = cursor.right;
        } while (cursor !== this.min);
        return count;
    }
}

/**
 * Build the array of bar entities for a frame.
 *
 * @param values The values to draw, in display order.
 * @param states Optional index -> state overrides for this frame.
 * @returns An array of `VisualEntity` bars with default positions.
 */
function makeBars(values: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return values.map((value, index) => ({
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

/**
 * The Fibonacci Heap Sort generator.
 *
 * @param input The array of numbers to sort.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const arr = Array.isArray(input) ? [...(input as number[])] : [6, 4, 8, 1, 9, 3, 7, 2];

    let step = 0;

    yield {
        stepNumber: step,
        entities: makeBars(arr),
        edges: [],
        description: "Initial array - Fibonacci heap sort builds a heap and extracts minima.",
        codeLineNumber: 0,
        layout: "array",
        meta: { heapSize: 0, extracted: 0 },
    };
    step += 1;

    if (arr.length === 0) return;

    const heap = new FibHeap();

    for (let i = 0; i < arr.length; i += 1) {
        heap.insert(arr[i] as number);
        const states = new Map<number, EntityState>([[i, "active"]]);
        yield {
            stepNumber: step,
            entities: makeBars(arr, states),
            edges: [],
            description: `Insert ${arr[i]} into the root list; heap size ${heap.size}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { heapSize: heap.size, extracted: 0, roots: heap.rootCount() },
        };
        step += 1;
    }

    const remaining = [...arr];
    const output: number[] = [];

    while (heap.size > 0) {
        const minimum = heap.peek() as number;
        const minIndex = remaining.indexOf(minimum);

        const peekStates = new Map<number, EntityState>();
        for (let i = 0; i < output.length; i += 1) peekStates.set(i, "sorted");
        if (minIndex >= 0) peekStates.set(output.length + minIndex, "comparing");
        yield {
            stepNumber: step,
            entities: makeBars([...output, ...remaining], peekStates),
            edges: [],
            description: `Minimum root is ${minimum}; extract it and meld its children.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { heapSize: heap.size, extracted: output.length },
        };
        step += 1;

        const value = heap.extractMin() as number;

        yield {
            stepNumber: step,
            entities: makeBars([...output, ...remaining]),
            edges: [],
            description: `Consolidate ${heap.rootCount()} root(s) after removing ${value}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: {
                heapSize: heap.size,
                extracted: output.length,
                roots: heap.rootCount(),
                links: heap.links,
            },
        };
        step += 1;

        if (minIndex >= 0) remaining.splice(minIndex, 1);
        output.push(value);

        const placeStates = new Map<number, EntityState>();
        for (let i = 0; i < output.length; i += 1) placeStates.set(i, "sorted");
        yield {
            stepNumber: step,
            entities: makeBars([...output, ...remaining], placeStates),
            edges: [],
            description: `Append ${value} - the sorted prefix now has ${output.length} element(s).`,
            codeLineNumber: 4,
            layout: "array",
            meta: { heapSize: heap.size, extracted: output.length },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeBars([...output, ...remaining], placeStates),
            edges: [],
            description:
                heap.size > 0
                    ? `Heap still holds ${heap.size} element(s) - extract again.`
                    : "Heap is empty - stop extracting.",
            codeLineNumber: 5,
            layout: "array",
            meta: { heapSize: heap.size, extracted: output.length },
        };
        step += 1;
    }

    const doneStates = new Map<number, EntityState>(output.map((_, index) => [index, "sorted"]));
    yield {
        stepNumber: step,
        entities: makeBars(output, doneStates),
        edges: [],
        description: `Sorted ${output.length} element(s) with ${heap.links} link operation(s).`,
        codeLineNumber: 6,
        layout: "array",
        meta: { heapSize: 0, extracted: output.length, links: heap.links },
    };
}

/** The Fibonacci Heap Sort module, registered with the engine. */
const module: AlgorithmModule = {
    id: "fibonacci-heap-sort",
    name: "Fibonacci Heap Sort",
    category: "sorting",
    complexity: { time: "O(n log n) amortized", space: "O(n)" },
    defaultInput: [6, 4, 8, 1, 9, 3, 7, 2],
    visualType: "array",
    run,
    pseudocode: [
        "start: create an empty Fibonacci heap",
        "for each value in A: insert it into the root list",
        "read the minimum root, remove it, and meld its children into the root list",
        "consolidate: link roots of equal degree until every degree is unique",
        "append the extracted minimum to the output",
        "repeat while the heap is nonempty",
        "done: output is sorted",
    ],
    education: {
        intuition:
            "Keep a forest of heap-ordered trees and be lazy: inserts just add a tree. Only when the minimum is removed do you tidy the forest by merging trees of the same degree, which is what keeps the trees shallow.",
        invariants: [
            "The minimum pointer references a root whose key is the global minimum.",
            "Every tree is heap-ordered: a parent is no larger than its children.",
        ],
        correctness:
            "A heap-ordered root list has its global minimum at the min pointer, so each extract returns the next smallest value. Linking equal-degree roots preserves heap order because the larger key becomes a child. The output is therefore the values in nondecreasing order.",
        complexityRationale:
            "Inserts cost O(1) amortized, and each extract-min pays O(log n) amortized for consolidation. Extracting n times gives O(n log n) amortized time; the n nodes need O(n) space.",
        uses: [
            "Priority queues with meld and decrease-key",
            "Dijkstra and Prim on graphs",
            "Teaching amortized analysis",
        ],
        references: [
            "Fredman and Tarjan, Fibonacci heaps and their uses in improved network optimization algorithms, JACM, 1987",
            "CLRS, Introduction to Algorithms, Chapter 19",
        ],
        workedExample:
            "Insert 3, 1, 2. The min root is 1; extracting it melds its children, consolidates the forest, and returns 1. The next extract returns 2 and the last returns 3.",
    },
};

export default module;
