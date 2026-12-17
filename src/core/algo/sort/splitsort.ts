/**
 * splitsort.ts – Splitsort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Splitsort is an adaptive sorting algorithm built around an approximate
 * longest nondecreasing subsequence (LNDS). It scans the array once and grows
 * a run of already ordered values; whenever the next value is smaller than the
 * tail of that run, both values are dropped from the run and left in the
 * unsorted residue. After the scan the residue is sorted and merged with the
 * ordered run. Nearly sorted inputs leave a long run and a tiny residue, so the
 * expensive sort works on almost nothing.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) – the residue sort dominates; O(n) when few inversions
 *   Space: O(n) – the merge buffer used by this visualization
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The run tail under inspection is YELLOW (comparing).
 *   - Values swapped into the run flash RED (swapped).
 *   - Dropped values and the residue are PINK (highlight).
 *   - The final merged array is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Run extraction is in place; only the final merge needs a buffer.
 *   - The run is guaranteed nondecreasing, never merely increasing.
 *   - Adaptivity comes from the number of inversions, not from random luck.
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
    const fallback = [5, 1, 4, 2, 3];
    const arr: number[] = Array.isArray(input) ? [...(input as number[])] : [...fallback];
    let step = 0;
    let comparisons = 0;
    let moves = 0;
    let head = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        states: Map<number, EntityState> = new Map(),
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(arr, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { comparisons, moves, head },
    });

    yield frame("Start: no ordered run yet, so head = 0.", 0);

    for (let i = 0; i < arr.length; i += 1) {
        const candidate = arr[i] ?? 0;
        const tail = head > 0 ? arr[head - 1] : undefined;
        if (head > 0) comparisons += 1;
        yield frame(
            head > 0
                ? `Compare a[${i}] = ${candidate} with the run tail ${tail}.`
                : `Run is empty; a[${i}] = ${candidate} can start it.`,
            1,
            new Map<number, EntityState>([
                [i, "comparing"],
                ...(head > 0 ? ([[head - 1, "highlight"]] as [number, EntityState][]) : []),
            ]),
        );
        if (head === 0 || candidate >= (tail ?? 0)) {
            if (head !== i) {
                const displaced = arr[head] ?? 0;
                arr[head] = candidate;
                arr[i] = displaced;
                moves += 1;
            }
            head += 1;
            yield frame(
                `a[${i}] = ${candidate} fits after the tail; run length is now ${head}.`,
                2,
                new Map<number, EntityState>([[head - 1, "swapped"]]),
            );
        } else {
            head -= 1;
            yield frame(
                `a[${i}] = ${candidate} is smaller than ${tail}; drop both and shorten the run to ${head}.`,
                3,
                new Map<number, EntityState>([
                    [i, "highlight"],
                    [head, "comparing"],
                ]),
            );
        }
    }

    const residueStates = (): Map<number, EntityState> =>
        new Map<number, EntityState>(
            Array.from(
                { length: arr.length - head },
                (_, k) => [head + k, "highlight"] as [number, EntityState],
            ),
        );
    yield frame(
        `Run of length ${head} isolated; the residue a[${head}..${arr.length - 1}] still needs sorting.`,
        4,
        residueStates(),
    );
    const residue = arr.slice(head).sort((a, b) => a - b);
    for (let k = 0; k < residue.length; k += 1) arr[head + k] = residue[k] ?? 0;
    moves += residue.length;
    yield frame(
        `Residue sorted; only the in-order run and this sorted tail remain.`,
        4,
        residueStates(),
    );

    const left = arr.slice(0, head);
    const right = arr.slice(head);
    const merged: number[] = [];
    let li = 0;
    let ri = 0;
    while (li < left.length && ri < right.length) {
        comparisons += 1;
        if ((left[li] ?? 0) <= (right[ri] ?? 0)) {
            merged.push(left[li] ?? 0);
            li += 1;
        } else {
            merged.push(right[ri] ?? 0);
            ri += 1;
        }
        moves += 1;
        yield frame(
            `Merge: place ${merged[merged.length - 1]} at position ${merged.length - 1}.`,
            5,
            new Map<number, EntityState>([
                [Math.min(li, Math.max(head - 1, 0)), "comparing"],
                [Math.min(head + ri, arr.length - 1), "comparing"],
            ]),
        );
    }
    while (li < left.length) {
        merged.push(left[li] ?? 0);
        li += 1;
        moves += 1;
        yield frame(
            `Merge: drain run value ${merged[merged.length - 1]}.`,
            5,
            new Map<number, EntityState>([[merged.length - 1, "highlight"]]),
        );
    }
    while (ri < right.length) {
        merged.push(right[ri] ?? 0);
        ri += 1;
        moves += 1;
        yield frame(
            `Merge: drain residue value ${merged[merged.length - 1]}.`,
            5,
            new Map<number, EntityState>([[merged.length - 1, "highlight"]]),
        );
    }
    for (let k = 0; k < merged.length; k += 1) arr[k] = merged[k] ?? 0;

    yield frame(
        `Sorted with ${comparisons} comparisons and ${moves} moves.`,
        6,
        new Map<number, EntityState>(arr.map((_, i) => [i, "sorted"] as [number, EntityState])),
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Most arrays already contain a long stretch of values that are in order. Splitsort grows that stretch greedily, tossing out any value that breaks it, then pays to sort only the leftovers and merges the two pieces.",
        invariants: [
            "The prefix a[0..head-1] is nondecreasing and contains only values already read.",
            "Every value outside the prefix is either unread or was dropped when it broke the run.",
        ],
        correctness:
            "The prefix stays sorted by construction. The residue is fully sorted before the merge, and merging two sorted sequences yields a sorted array, so the final output is a permutation of the input in nondecreasing order.",
        complexityRationale:
            "Extraction scans once, O(n). Sorting the residue is O(r log r) for r residue elements and merging is O(n), giving O(n log n) worst case; when inversions are few, r is small and the work approaches O(n).",
        uses: [
            "Adaptive sorting of nearly ordered logs and database index pages",
            "Preprocessing streams whose order is mostly preserved",
            "Teaching how presortedness measures drive algorithm cost",
        ],
        references: [
            "Levcopoulos and Petersson, Splitsort - an adaptive sorting algorithm, Information Processing Letters, 1991",
            "Knuth, The Art of Computer Programming, Vol. 3, Section 5.2 (sorting by merging)",
        ],
        workedExample:
            "For [5, 1, 4, 2, 3] the run ends as [3] because each dip drops a pair. The residue [1, 5, 2, 4] sorts to [1, 2, 4, 5], and merging with [3] gives [1, 2, 3, 4, 5].",
    },
    id: "splitsort",
    name: "Splitsort",
    category: "sorting",
    complexity: { time: "O(n log n), O(n) when nearly sorted", space: "O(n)" },
    defaultInput: [5, 1, 4, 2, 3],
    visualType: "array",
    run,
    pseudocode: [
        "start with head ← 0 and the whole array unread",
        "for each a[i]: compare a[i] with the run tail a[head-1]",
        "if a[i] ≥ tail: swap it to the run end and head ← head + 1",
        "otherwise drop both from the run: head ← head - 1",
        "sort the residue a[head..n-1]",
        "merge the run a[0..head-1] with the sorted residue",
        "done: the array is sorted",
    ],
};

export default module;
