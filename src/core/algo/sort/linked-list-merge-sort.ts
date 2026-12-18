/**
 * linked-list-merge-sort.ts - Linked-List Merge Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Merge sort on a singly linked list. Instead of copying runs into auxiliary
 * arrays, it relinks nodes: each pass takes runs of width w, merges adjacent
 * pairs by splicing their nodes into one chain, and doubles w. The only extra
 * storage is one integer per node for the next pointer, so the O(n) auxiliary
 * array of the array-based version disappears.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) - log n passes, each touching every node once
 *   Space: O(n) for the node array itself, O(1) auxiliary pointers
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The two runs being merged are YELLOW (comparing).
 *   - The freshly merged chain is PINK (highlight).
 *   - The whole list is GREEN (sorted) at the end.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Stable: ties take from the left run first.
 *   - Pointer splicing makes it a natural fit for linked structures and
 *     external storage, where moving whole nodes is cheaper than copying keys.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build the bars in current list order.
 *
 * @param order Node ids from head to tail.
 * @param values The value stored at each node.
 * @param states Optional node -> state overrides.
 */
function makeBars(
    order: number[],
    values: number[],
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return order.map((node, position) => ({
        id: `bar-${node}`,
        type: "bar" as const,
        label: String(values[node] ?? 0),
        value: values[node] ?? 0,
        state: states.get(node) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { node, index: position },
    }));
}

/**
 * The Linked-List Merge Sort generator.
 *
 * @param input The array of numbers to sort.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const values = Array.isArray(input) ? [...(input as number[])] : [6, 2, 9, 1, 7, 3, 8, 5, 4, 0];
    const n = values.length;

    let step = 0;
    let merges = 0;
    let comparisons = 0;

    // A singly linked list over node ids 0..n-1.
    const next = new Array<number>(n).fill(-1);
    for (let node = 0; node < n - 1; node += 1) {
        next[node] = node + 1;
    }
    let head = n > 0 ? 0 : -1;

    /** Walk a chain into an array, guarding against a malformed cycle. */
    const chain = (start: number): number[] => {
        const result: number[] = [];
        let node = start;
        while (node !== -1 && result.length <= n) {
            result.push(node);
            node = next[node] as number;
        }
        return result;
    };

    const frame = (
        order: number[],
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(order, values, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { merges, comparisons, ...extra },
    });

    yield frame(chain(head), new Map(), `Initial linked list of ${n} node(s).`, 0);
    step += 1;

    let width = 1;
    yield frame(chain(head), new Map(), "Run width starts at 1 - every node is its own run.", 1);
    step += 1;

    while (width < n) {
        yield frame(chain(head), new Map(), `Pass with run width ${width}.`, 2, { width });
        step += 1;

        let newHead = -1;
        let tail = -1;
        let current = head;

        while (current !== -1) {
            // Left run: `current`, up to width nodes.
            const left = current;
            let leftLength = 0;
            let cursor = left;
            while (cursor !== -1 && leftLength < width) {
                cursor = next[cursor] as number;
                leftLength += 1;
            }

            // Right run: starts where the left run ended.
            const right = cursor;
            let rightLength = 0;
            while (cursor !== -1 && rightLength < width) {
                cursor = next[cursor] as number;
                rightLength += 1;
            }
            const nextPair = cursor;

            // Show the two runs before relinking anything.
            const comparingStates = new Map<number, EntityState>();
            let scan = left;
            for (let count = 0; count < leftLength && scan !== -1; count += 1) {
                comparingStates.set(scan, "comparing");
                scan = next[scan] as number;
            }
            scan = right;
            for (let count = 0; count < rightLength && scan !== -1; count += 1) {
                comparingStates.set(scan, "comparing");
                scan = next[scan] as number;
            }
            yield frame(
                [...chain(newHead), ...chain(current)],
                comparingStates,
                `Merge runs of length ${leftLength} and ${rightLength}.`,
                3,
                { leftLength, rightLength },
            );
            step += 1;

            // Merge the two runs by relinking nodes.
            let leftNode = left;
            let rightNode = right;
            let leftTaken = 0;
            let rightTaken = 0;
            let mergedHead = -1;
            let mergedTail = -1;
            const mergedNodes = new Set<number>();

            while (
                (leftTaken < leftLength && leftNode !== -1) ||
                (rightTaken < rightLength && rightNode !== -1)
            ) {
                const leftValue =
                    leftTaken < leftLength && leftNode !== -1
                        ? (values[leftNode] as number)
                        : Number.POSITIVE_INFINITY;
                const rightValue =
                    rightTaken < rightLength && rightNode !== -1
                        ? (values[rightNode] as number)
                        : Number.POSITIVE_INFINITY;
                comparisons += 1;

                let taken: number;
                if (leftValue <= rightValue) {
                    taken = leftNode;
                    leftNode = next[leftNode] as number;
                    leftTaken += 1;
                } else {
                    taken = rightNode;
                    rightNode = next[rightNode] as number;
                    rightTaken += 1;
                }

                if (mergedHead === -1) {
                    mergedHead = taken;
                } else {
                    next[mergedTail] = taken;
                }
                mergedTail = taken;
                mergedNodes.add(taken);
            }
            next[mergedTail] = -1;

            if (tail === -1) {
                newHead = mergedHead;
            } else {
                next[tail] = mergedHead;
            }
            tail = mergedTail;
            merges += 1;

            // Show the list rebuilt so far followed by the untouched rest.
            const mergedStates = new Map<number, EntityState>();
            for (const node of mergedNodes) {
                mergedStates.set(node, "highlight");
            }
            yield frame(
                [...chain(newHead), ...chain(nextPair)],
                mergedStates,
                `Merged chain of ${mergedNodes.size} node(s).`,
                3,
                {
                    merged: mergedNodes.size,
                },
            );
            step += 1;

            current = nextPair;
        }

        head = newHead;
        yield frame(
            chain(head),
            new Map(),
            `Width ${width} pass complete - ${merges} merge(s) so far.`,
            4,
            { width },
        );
        step += 1;

        width *= 2;
    }

    const finalOrder = chain(head);
    yield frame(
        finalOrder,
        new Map<number, EntityState>(finalOrder.map((node) => [node, "sorted"])),
        `List sorted after ${merges} merge(s) and ${comparisons} comparisons.`,
        5,
    );
}

/** The Linked-List Merge Sort module, registered with the engine. */
const module: AlgorithmModule = {
    id: "linked-list-merge-sort",
    name: "Linked-List Merge Sort",
    category: "sorting",
    complexity: { time: "O(n log n)", space: "O(n) nodes, O(1) pointers" },
    defaultInput: [6, 2, 9, 1, 7, 3, 8, 5, 4, 0],
    visualType: "array",
    run,
    pseudocode: [
        "build a singly linked list over the values",
        "width ← 1",
        "while width < n: split the list into runs of length width",
        "merge each adjacent pair of runs by relinking nodes",
        "width ← 2 × width",
        "done: the list is sorted",
    ],
    education: {
        intuition:
            "Merge sort only ever needs to read the front of two sorted runs. On a linked list that front is a pointer, so merging means choosing a node and splicing it onto the output chain. No shifting, no auxiliary array, just pointer rewiring.",
        invariants: [
            "After each pass, every run of length 2*width in the list is sorted.",
            "Merging takes the smaller head of the two runs, so the output run is sorted.",
            "Ties take from the left run, preserving the original order of equal values.",
        ],
        correctness:
            "Each pass merges sorted runs of length width into sorted runs of length 2*width: the merge loop repeatedly appends the smaller of the two run heads, which is exactly the merge lemma. After the last pass width >= n, so the single remaining run is the whole list in sorted order.",
        complexityRationale:
            "There are ceil(log2 n) passes and each pass visits every node once while merging, so O(n log n) comparisons and pointer updates. The node array is O(n), but the merge itself uses a constant number of pointers.",
        uses: [
            "Sorting linked structures where random access is expensive",
            "External sorting over disk-backed chains",
            "Teaching merge sort without the auxiliary-array distraction",
        ],
        references: [
            "CLRS, Introduction to Algorithms, Chapter 2 (Merge Sort)",
            "D. E. Knuth, The Art of Computer Programming, Vol. 3, Section 5.2.4 (Linked-list sorting)",
        ],
        workedExample:
            "On [3, 1, 2], pass 1 merges [3] with [1] and leaves [2]. Pass 2 merges [1, 3] with [2] by taking 1, then 2, then 3, giving the chain [1, 2, 3].",
    },
};

export default module;
