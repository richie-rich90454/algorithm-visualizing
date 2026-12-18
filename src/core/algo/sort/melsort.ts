/**
 * melsort.ts – Melsort (encroaching lists)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Melsort keeps a collection of sorted lists called encroaching lists. Each
 * incoming value is placed into the first list whose largest element is at
 * least as large as the value; if no list qualifies, a new one-element list is
 * appended. Because a list only ever receives values no larger than its current
 * tail, the lists' maxima stay in nondecreasing order, so concatenating them at
 * the end produces the sorted array. Values that fit several lists always go to
 * the earliest one, which keeps the lists short on typical inputs.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n²) worst case, O(n log n) expected on random data
 *   Space: O(n) auxiliary for the lists
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The concatenation of the lists followed by the unread input is drawn.
 *   - The value being placed is YELLOW (comparing).
 *   - The value just inserted is RED (swapped).
 *   - The concatenated result is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Stable: equal values keep their input order because they join a list
 *     after existing equal values.
 *   - Adaptive: nearly sorted input produces one long list and few moves.
 *   - Not in place: the lists hold references to every element.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build the array of bar entities for a frame.
 *
 * @param arr The current array values, in display order.
 * @param states Optional index → state overrides for this frame.
 * @returns An array of `VisualEntity` bars with initial positions.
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

/**
 * The Melsort generator.
 *
 * @param input The array of numbers to sort.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    // Work on a copy – the generator must never mutate its caller's input.
    const source = Array.isArray(input) ? [...(input as number[])] : [5, 2, 8, 1, 9, 3, 7, 4];
    const pending = [...source];
    const lists: number[][] = [];

    let step = 0;
    let comparisons = 0;
    let insertions = 0;

    /** Flatten the lists, then append the values not read yet. */
    const display = (): number[] => {
        const out: number[] = [];
        for (const list of lists) {
            out.push(...list);
        }
        out.push(...pending);
        return out;
    };

    // Frame 0: the untouched input, all of it still pending.
    yield {
        stepNumber: step,
        entities: makeBars(display()),
        edges: [],
        description: "Initial array – no encroaching lists exist yet.",
        codeLineNumber: 0,
        layout: "array",
        meta: { comparisons, insertions },
    };
    step += 1;

    while (pending.length > 0) {
        const value = pending.shift() as number;

        // Show the value at the front of the pending region before moving it.
        const readStates = new Map<number, EntityState>();
        readStates.set(
            lists.reduce((sum, list) => sum + list.length, 0),
            "comparing",
        );
        yield {
            stepNumber: step,
            entities: makeBars(display(), readStates),
            edges: [],
            description: `Reading ${value} and looking for the first list with tail ≥ ${value}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { comparisons, insertions },
        };
        step += 1;

        // Find the first list whose largest element can absorb the value.
        let target = -1;
        for (let i = 0; i < lists.length; i += 1) {
            comparisons += 1;
            const list = lists[i] as number[];
            const tail = list[list.length - 1] as number;
            if (tail >= value) {
                target = i;
                break;
            }
        }

        let insertedAt = 0;
        if (target === -1) {
            // No list reaches high enough: start a fresh list at the end.
            lists.push([value]);
            insertedAt = lists.reduce((sum, list) => sum + list.length, 0) - 1;
        } else {
            // Insert into the chosen list, after any equal values.
            const list = lists[target] as number[];
            let position = 0;
            while (position < list.length && (list[position] as number) <= value) {
                position += 1;
            }
            list.splice(position, 0, value);
            let prefix = 0;
            for (let i = 0; i < target; i += 1) {
                prefix += (lists[i] as number[]).length;
            }
            insertedAt = prefix + position;
        }
        insertions += 1;

        const insertStates = new Map<number, EntityState>();
        insertStates.set(insertedAt, "swapped");
        yield {
            stepNumber: step,
            entities: makeBars(display(), insertStates),
            edges: [],
            description:
                target === -1
                    ? `${value} is larger than every list tail – opening a new list.`
                    : `${value} fits list ${target} – inserted in sorted position.`,
            codeLineNumber: target === -1 ? 2 : 3,
            layout: "array",
            meta: { comparisons, insertions },
        };
        step += 1;
    }

    // The lists are ordered by nondecreasing maximum, so the concatenation is sorted.
    const sorted = lists.flat();
    const sortedStates = new Map<number, EntityState>();
    sorted.forEach((_, index) => sortedStates.set(index, "sorted"));
    yield {
        stepNumber: step,
        entities: makeBars(sorted, sortedStates),
        edges: [],
        description: `Concatenated ${lists.length} encroaching lists – array sorted.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { comparisons, insertions, values: [...sorted] },
    };
}

/** The Melsort module, registered with the engine. */
const module: AlgorithmModule = {
    id: "melsort",
    name: "Melsort",
    category: "sorting",
    complexity: { time: "O(n²) worst, O(n log n) expected", space: "O(n)" },
    // A mix of rising and falling values so lists open and absorb.
    defaultInput: [5, 2, 8, 1, 9, 3, 7, 4],
    visualType: "array",
    run,
    pseudocode: [
        "start: lists ← empty, pending ← input",
        "take the next value x from pending",
        "find the first list whose largest element ≥ x",
        "if none exists: append a new one-element list [x]; otherwise insert x into that list in sorted position; repeat until pending is empty",
        "concatenate the lists from first to last; done: the concatenation is sorted",
    ],
    education: {
        intuition:
            "Instead of one growing sorted region, keep several sorted lists whose largest values increase from left to right. Each new value joins the earliest list that can hold it without breaking that order; values too large for every list start a new one. Joining the lists at the end is then already sorted.",
        invariants: [
            "Every list is sorted ascending.",
            "The last element of list i is at most the last element of list i+1.",
            "After k values are read, the lists together contain exactly those k values.",
        ],
        correctness:
            "When a value is inserted into the first list whose tail is at least as large, that list stays sorted and its tail does not increase. New lists are only created for values larger than every tail, so the tails remain nondecreasing. Concatenating lists with nondecreasing tails and sorted contents yields one sorted sequence.",
        complexityRationale:
            "Each value scans the list tails, which costs O(number of lists), and may shift elements inside a list. On random data the number of lists and their lengths stay small, giving O(n log n) expected work. A sorted or reverse-sorted input can funnel everything into a few lists, so the worst case is O(n²). The lists store n references, hence O(n) space.",
        uses: [
            "Measuring presortedness of a sequence",
            "Teaching list-based adaptive sorting",
            "A bridge between patience sorting and merge sort",
        ],
        references: [
            "Skiena, Encroaching Lists as a Measure of Presortedness (1988)",
            "Knuth, The Art of Computer Programming, Vol. 3, Section 5.2.4",
        ],
        workedExample:
            "Input [3, 1, 4, 2]. Read 3: lists [[3]]. Read 1: list 0 tail 3 ≥ 1, insert → [[1, 3]]. Read 4: no tail ≥ 4, new list → [[1, 3], [4]]. Read 2: list 0 tail 3 ≥ 2, insert → [[1, 2, 3], [4]]. Concatenate: [1, 2, 3, 4].",
    },
};

export default module;
