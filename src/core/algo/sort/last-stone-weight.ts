/**
 * last-stone-weight.ts - Last Stone Weight
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Each stone has a weight. Repeatedly take the two heaviest stones and smash
 * them together: if they differ, the lighter one is destroyed and the heavier
 * one becomes the difference; if they are equal, both vanish. The process ends
 * with at most one stone, whose weight is the answer (0 when none remains).
 *
 * The two heaviest stones are always needed, so a max-heap (priority queue) is
 * the natural structure: each extraction and insertion is logarithmic, giving
 * O(n log n) overall instead of re-sorting after every smash.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) - one heap build plus at most n smashes
 *   Space: O(n) for the heap
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars are the stones currently in the heap, in heap-array order.
 *   - The current root is YELLOW (comparing) while it is extracted.
 *   - A newly formed stone is RED (swapped); a vanished pair flashes GREY
 *     (idle) and the survivor is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The total weight parity is invariant: equal stones remove an even total,
 *     unequal stones keep the same total.
 *   - The final weight is at most the heaviest original stone.
 *   - Empty input yields 0.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_INPUT: number[] = [2, 7, 4, 1, 8, 1];

function makeBars(values: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return values.map((value, index) => ({
        id: `stone-${index}`,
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
    const source = Array.isArray(input) ? input : DEFAULT_INPUT;
    const weights = source
        .filter((value): value is number => typeof value === "number" && Number.isFinite(value))
        .map((value) => Math.max(0, Math.trunc(value)));

    let step = 0;
    let lastStone = 0;
    let x = 0;
    let y = 0;

    // Max-heap stored flat.
    const heap: number[] = [];
    const swap = (a: number, b: number): void => {
        const tmp = heap[a] as number;
        heap[a] = heap[b] as number;
        heap[b] = tmp;
    };
    const push = (value: number): void => {
        heap.push(value);
        let i = heap.length - 1;
        while (i > 0) {
            const parent = (i - 1) >> 1;
            if ((heap[parent] as number) >= (heap[i] as number)) break;
            swap(parent, i);
            i = parent;
        }
    };
    const pop = (): number => {
        const top = heap[0] as number;
        const last = heap.pop();
        if (heap.length > 0 && last !== undefined) {
            heap[0] = last;
            let i = 0;
            for (;;) {
                const left = 2 * i + 1;
                const right = left + 1;
                let largest = i;
                if (left < heap.length && (heap[left] as number) > (heap[largest] as number))
                    largest = left;
                if (right < heap.length && (heap[right] as number) > (heap[largest] as number))
                    largest = right;
                if (largest === i) break;
                swap(largest, i);
                i = largest;
            }
        }
        return top;
    };

    for (const weight of weights) push(weight);

    const frame = (
        description: string,
        line: number,
        states: Map<number, EntityState> = new Map(),
        extra: Record<string, number> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(heap, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: { lastStone, stones: heap.length, x, y, ...extra },
    });

    yield frame(`Initial max-heap of ${heap.length} stone(s): ${heap.join(", ") || "empty"}.`, 0);
    step += 1;

    while (heap.length >= 2) {
        yield frame(`${heap.length} stones remain - start a smash round.`, 1);
        step += 1;

        x = pop();
        yield frame(
            `Heaviest stone ${x} is removed from the heap.`,
            2,
            new Map<number, EntityState>([[0, "comparing"]]),
        );
        step += 1;

        y = pop();
        yield frame(
            `Next heaviest stone ${y} is removed from the heap.`,
            2,
            new Map<number, EntityState>([[0, "comparing"]]),
        );
        step += 1;

        if (x !== y) {
            push(x - y);
            yield frame(
                `Smash ${x} and ${y} into a stone of weight ${x - y}.`,
                3,
                new Map<number, EntityState>([[0, "swapped"]]),
            );
            step += 1;
        } else {
            yield frame(`Stones ${x} and ${y} are equal - both vanish.`, 4);
            step += 1;
        }
    }

    lastStone = heap.length === 1 ? (heap[0] as number) : 0;
    yield frame(
        `At most one stone remains: ${lastStone}.`,
        5,
        new Map<number, EntityState>([[0, "sorted"]]),
    );
    step += 1;

    yield frame(
        `Done: the last stone weighs ${lastStone}.`,
        6,
        new Map<number, EntityState>([[0, "sorted"]]),
    );
}

/** The Last Stone Weight module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Always work on the two heaviest stones, because a smash can only reduce the total and the lighter stones can never affect the outcome until the heavy ones are gone. A max-heap delivers the two heaviest in logarithmic time, and the difference is pushed back for a later round.",
        invariants: [
            "The heap contains exactly the stones that have not been smashed yet.",
            "The sum of all stone weights modulo 2 never changes.",
            "The heap property holds after every push and pop.",
        ],
        correctness:
            "Each round replaces the two largest weights a >= b by a - b (or removes both when equal), which is exactly the rule of the process. Since the multiset of remaining stones is updated faithfully, the loop ends with the same multiset the process would produce. Termination holds because each round removes at least one stone. The last remaining weight is therefore the answer.",
        complexityRationale:
            "Building the heap with n pushes costs O(n log n). Each round performs two pops and at most one push, each O(log n), and there are at most n rounds, so O(n log n) total. The heap stores at most n weights, O(n) space.",
        uses: [
            "Simulating reduction processes driven by the largest elements",
            "Teaching priority queues on a small concrete task",
            "Warm-up for Huffman-style optimal merging",
        ],
        references: [
            "LeetCode 1046, Last Stone Weight",
            "Sedgewick and Wayne, Algorithms, 4th ed., Section 2.4",
        ],
        workedExample:
            "For [2, 7, 4, 1, 8, 1]: smash 8 and 7 into 1. Stones [4, 2, 1, 1, 1]. Smash 4 and 2 into 2. Stones [2, 1, 1, 1]. Smash 2 and 1 into 1. Stones [1, 1, 1]. Smash 1 and 1, both vanish. One stone of weight 1 remains.",
    },
    id: "last-stone-weight",
    name: "Last Stone Weight",
    category: "sorting",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "array",
    run,
    pseudocode: [
        "start: read the stone weights into a max-heap",
        "while the heap holds at least two stones:",
        "x ← extract the heaviest; y ← extract the next heaviest",
        "if x ≠ y: push a stone of weight x - y back",
        "if x = y: both stones vanish",
        "after the loop: at most one stone remains",
        "done: return the last stone weight, or 0",
    ],
};

export default module;
