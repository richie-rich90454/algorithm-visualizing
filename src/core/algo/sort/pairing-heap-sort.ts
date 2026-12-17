/**
 * pairing-heap-sort.ts – Pairing Heap Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Pairing heaps are meldable min-heaps built from a root and a list of child
 * heaps. Inserting a value melds a singleton with the root: the smaller key
 * wins and the other heap becomes its first child. Extracting the minimum
 * removes the root, pairs its children left to right, and then melds those
 * pair results right to left. Sorting is just n insertions followed by n
 * extract-min operations. The heap is not stored in array order, so the tree is
 * shown level by level next to the sorted output.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) amortized for n insertions and extractions
 *   Space: O(n) for the nodes and child lists
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The heap is shown in level order after the sorted output prefix.
 *   - The root minimum is PURPLE (pivot) while it is extracted.
 *   - Meld candidates and paired children are YELLOW (comparing).
 *   - Values already moved to the output are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Meld is O(1); delete-min pays for the pairing pass.
 *   - Not stable in this simple form: equal keys may be reordered by melds.
 *   - Different from binary heapsort: no array index arithmetic, just links.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface PairNode {
    value: number;
    children: PairNode[];
}

function meld(a: PairNode | null, b: PairNode | null): PairNode | null {
    if (a === null) return b;
    if (b === null) return a;
    if (b.value < a.value) {
        b.children.unshift(a);
        return b;
    }
    a.children.unshift(b);
    return a;
}

function deleteMin(root: PairNode): PairNode | null {
    const pairs: PairNode[] = [];
    for (let i = 0; i < root.children.length; i += 2) {
        const first = root.children[i] as PairNode;
        const second = root.children[i + 1];
        pairs.push(second === undefined ? first : (meld(first, second) as PairNode));
    }
    let result: PairNode | null = null;
    for (let i = pairs.length - 1; i >= 0; i -= 1) {
        result = meld(pairs[i] as PairNode, result);
    }
    return result;
}

function levelOrder(root: PairNode | null): number[] {
    if (root === null) return [];
    const out: number[] = [];
    const queue: PairNode[] = [root];
    for (let head = 0; head < queue.length; head += 1) {
        const node = queue[head] as PairNode;
        out.push(node.value);
        for (const child of node.children) queue.push(child);
    }
    return out;
}

/** Reference implementation used by the tests. */
export function pairingHeapSortValues(values: number[]): number[] {
    let root: PairNode | null = null;
    for (const value of values) root = meld(root, { value, children: [] });
    const out: number[] = [];
    while (root !== null) {
        out.push(root.value);
        root = deleteMin(root);
    }
    return out;
}

interface PairingEvent {
    kind: "start" | "insert" | "meld" | "extract" | "pair" | "output" | "done";
    heap: number[];
    output: number[];
    line: number;
    description: string;
}

function pairingHeapTrace(values: number[]): PairingEvent[] {
    const events: PairingEvent[] = [];
    let root: PairNode | null = null;
    const output: number[] = [];
    const record = (kind: PairingEvent["kind"], line: number, description: string): void => {
        events.push({ kind, heap: levelOrder(root), output: [...output], line, description });
    };

    record("start", 0, `Build a pairing heap from ${values.length} value(s), then extract minima.`);
    for (const value of values) {
        record("insert", 1, `Insert ${value} as a singleton heap.`);
        const before = root?.value;
        root = meld(root, { value, children: [] });
        record(
            "meld",
            2,
            before === undefined
                ? `${value} is the first root.`
                : `${Math.min(before, value)} becomes the root; the larger heap is linked as a child.`,
        );
    }

    let extracted = 0;
    while (root !== null) {
        const minimum = root.value;
        record("extract", 3, `Extract the minimum ${minimum} from the root.`);
        root = deleteMin(root);
        output.push(minimum);
        extracted += 1;
        record(
            "pair",
            4,
            `Paired the children left to right, then melded the pairs right to left.`,
        );
        record("output", 5, `${minimum} is written to sorted position ${extracted - 1}.`);
    }
    record("done", 6, `All values extracted in order: ${output.join(", ")}.`);
    return events;
}

function makeBars(
    output: number[],
    heap: number[],
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return [...output, ...heap].map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: String(value),
        value,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, zone: index < output.length ? "output" : "heap" },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const values = Array.isArray(input) ? [...(input as number[])] : [8, 3, 5, 1, 9, 2, 7, 4];
    const events = pairingHeapTrace(values);

    for (let step = 0; step < events.length; step += 1) {
        const event = events[step] as PairingEvent;
        const states = new Map<number, EntityState>();
        for (let i = 0; i < event.output.length; i += 1) states.set(i, "sorted");
        const heapStart = event.output.length;
        if (event.kind === "extract" && event.heap.length > 0) states.set(heapStart, "pivot");
        if (event.kind === "meld" || event.kind === "pair") {
            for (let i = heapStart; i < heapStart + event.heap.length; i += 1)
                states.set(i, "comparing");
        }
        if (event.kind === "output" && event.output.length > 0) {
            states.set(event.output.length - 1, "swapped");
        }
        if (event.kind === "done") {
            for (let i = 0; i < event.output.length; i += 1) states.set(i, "sorted");
        }

        yield {
            stepNumber: step,
            entities: makeBars(event.output, event.heap, states),
            edges: [],
            description: event.description,
            codeLineNumber: event.line,
            layout: "array",
            meta: {
                outputCount: event.output.length,
                heapSize: event.heap.length,
                root: event.heap[0] ?? null,
            },
        };
    }
}

const module: AlgorithmModule = {
    id: "pairing-heap-sort",
    name: "Pairing Heap Sort",
    category: "sorting",
    complexity: { time: "O(n log n) amortized", space: "O(n)" },
    defaultInput: [8, 3, 5, 1, 9, 2, 7, 4],
    visualType: "array",
    run,
    pseudocode: [
        "start with an empty pairing heap",
        "for each value: insert it as a singleton heap",
        "meld: the smaller root wins; the other heap becomes its child",
        "extract-min: remove the root and collect its children",
        "pair children left to right, then meld the pairs right to left",
        "append the extracted minimum to the sorted output",
        "done: the output is sorted in nondecreasing order",
    ],
    education: {
        intuition:
            "A pairing heap is a lazy heap. Inserting is just one meld, and melding only compares two roots. The expensive work is postponed to delete-min, which cleans up the root's children by pairing them and melding the results. Repeating delete-min drains the heap in sorted order.",
        invariants: [
            "Every node's value is no larger than any value in its child subtrees.",
            "The multiset of values in the heap plus the output is always the original input.",
            "After each extraction, the output prefix is sorted and no larger than any heap value.",
        ],
        correctness:
            "Meld preserves the heap property because the winning root is the smaller one and the losing heap becomes a child. Delete-min returns the global minimum, since the root is minimal and every child subtree is also a heap. Induction over the extractions therefore appends minima in nondecreasing order.",
        complexityRationale:
            "Insertion and meld are O(1). A delete-min pairs the children in linear time in their number, and the amortized analysis of pairing heaps gives O(log n) per extraction, for O(n log n) total. Storing n nodes costs O(n) space.",
        uses: [
            "Priority queues with cheap meld operations",
            "Graph algorithms that merge many small heaps",
            "Teaching pointer-based heaps without array indexing",
        ],
        references: [
            "Fredman, Sedgewick, Sleator, Tarjan, The Pairing Heap, 1986",
            "CLRS, Introduction to Algorithms, Chapter 19 (mergeable heaps)",
            "Knuth, The Art of Computer Programming, Volume 3, Section 5.2.3",
        ],
        workedExample:
            "Insert 8, 3, 5, 1. After the melds the root is 1 with the other heaps below it. Extracting 1 pairs its children, melds the pairs, and leaves 3 at the root. Repeating produces 1, 3, 5, 8.",
    },
};

export default module;
