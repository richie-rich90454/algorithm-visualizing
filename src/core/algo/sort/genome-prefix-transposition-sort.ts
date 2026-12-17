/**
 * genome-prefix-transposition-sort.ts – Genome Prefix Transposition Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A prefix transposition cuts the block at the front of the sequence and
 * inserts it somewhere later. This is a restricted genome rearrangement: the
 * moved block must start at position 0. To sort, the algorithm fixes the
 * largest remaining gene at the right end of the live window: if that gene is
 * at position j, moving the prefix [0..j] to the back of the window leaves it
 * exactly at the window's last position. The window then shrinks by one.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n²) – n rounds, each scanning and moving O(n) elements
 *   Space: O(n) for the working copy (the visualized array is in place)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The live window is the unsorted prefix; the fixed suffix is GREEN.
 *   - The largest value in the window is YELLOW (comparing).
 *   - The prefix about to move is PINK (highlight).
 *   - After the move the relocated block flashes RED (swapped).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every move is a legal prefix transposition (the block starts at 0).
 *   - The fixed suffix is never touched again.
 *   - At most n-1 moves are needed, matching the selection-style strategy.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Build the array of bar entities for a frame. */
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
 * Pure reference: sort by repeatedly moving the prefix that ends at the
 * maximum of the live window to the end of that window.
 */
export function prefixTranspositionSortValues(values: number[]): number[] {
    const a = [...values];
    for (let end = a.length - 1; end > 0; end -= 1) {
        let j = 0;
        for (let t = 1; t <= end; t += 1) {
            if ((a[t] as number) > (a[j] as number)) j = t;
        }
        if (j === end) continue;
        const prefix = a.slice(0, j + 1);
        const middle = a.slice(j + 1, end + 1);
        a.splice(0, end + 1, ...middle, ...prefix);
    }
    return a;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const arr = Array.isArray(input) ? [...(input as number[])] : [3, 2, 1, 4];
    let step = 0;
    let moves = 0;

    const emit = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeBars(arr, states),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: { moves, ...extra },
        };
        step += 1;
        return frame;
    };

    yield emit(new Map(), "Start: a gene order waiting to be arranged.", 0);

    for (let end = arr.length - 1; end > 0; end -= 1) {
        const windowStates = new Map<number, EntityState>();
        for (let t = 0; t <= end; t += 1) windowStates.set(t, "idle");
        for (let t = end + 1; t < arr.length; t += 1) windowStates.set(t, "sorted");
        yield emit(windowStates, `Live window [0..${end}]; the suffix after it is fixed.`, 1, {
            end,
        });

        let j = 0;
        for (let t = 1; t <= end; t += 1) {
            if ((arr[t] as number) > (arr[j] as number)) j = t;
        }
        yield emit(
            new Map([[j, "comparing"]]),
            `Largest in the window is ${arr[j]} at index ${j}.`,
            2,
            {
                end,
                j,
            },
        );

        if (j === end) {
            yield emit(
                new Map([[end, "sorted"]]),
                `${arr[end]} is already at the window's end.`,
                3,
                {
                    end,
                    j,
                },
            );
            yield emit(new Map([[end, "sorted"]]), `Shrink the window to [0..${end - 1}].`, 6, {
                end,
            });
            continue;
        }

        const prefixStates = new Map<number, EntityState>();
        for (let t = 0; t <= j; t += 1) prefixStates.set(t, "highlight");
        yield emit(prefixStates, `Choose the prefix [0..${j}] as the block to move.`, 4, {
            end,
            j,
        });

        const prefix = arr.slice(0, j + 1);
        const middle = arr.slice(j + 1, end + 1);
        arr.splice(0, end + 1, ...middle, ...prefix);
        moves += 1;

        const movedStates = new Map<number, EntityState>();
        for (let t = 0; t < middle.length; t += 1) movedStates.set(t, "idle");
        for (let t = middle.length; t <= end; t += 1) movedStates.set(t, "swapped");
        movedStates.set(end, "sorted");
        yield emit(
            movedStates,
            `Prefix transposition: [${prefix.join(", ")}] moved behind [${middle.join(", ")}].`,
            5,
            { end, j },
        );
        yield emit(
            new Map([[end, "sorted"]]),
            `${arr[end]} is fixed; shrink the window to [0..${end - 1}].`,
            6,
            {
                end,
            },
        );
    }

    yield emit(
        new Map(arr.map((_, index) => [index, "sorted"] as [number, EntityState])),
        `Sorted with ${moves} prefix transposition(s).`,
        7,
    );
}

const module: AlgorithmModule = {
    id: "genome-prefix-transposition-sort",
    name: "Genome Prefix Transposition Sort",
    category: "sorting",
    complexity: { time: "O(n²)", space: "O(n)" },
    defaultInput: [3, 2, 1, 4],
    visualType: "array",
    run,
    pseudocode: [
        "start: a gene order to arrange in increasing order",
        "for end ← n-1 down to 1: the suffix after end is already fixed",
        "find j, the position of the maximum in A[0..end]",
        "if j = end: the maximum is already in place, shrink the window",
        "choose the prefix A[0..j] as the block to move",
        "transpose it after position end: A[0..j] moves to the back of the window",
        "the maximum now rests at end; shrink the window",
        "done: every position holds its sorted value",
    ],
    education: {
        intuition:
            "A prefix transposition can only grab the front of the sequence and drop it later. To exploit that, look at the largest gene still inside the working window. Grabbing the prefix that ends exactly at that gene and dropping it at the end of the window parks the largest gene in its final spot. Repeating on a one-shorter window sorts everything.",
        invariants: [
            "The suffix A[end+1..n-1] is sorted and holds the largest values.",
            "Every operation is a prefix transposition: the moved block starts at index 0.",
            "The multiset of genes is preserved by every move.",
        ],
        correctness:
            "After the move, the maximum of A[0..end] sits at index end, which is its correct final position because all fixed values are at least as large. The window shrinks by one without disturbing the fixed suffix, so induction over the window size leaves the whole array sorted.",
        complexityRationale:
            "Finding the maximum scans the window, O(n), and the splice moves O(n) elements, O(n) per round. With n rounds the total is O(n²). The working copy is O(n) space.",
        uses: [
            "Modeling prefix-restricted genome rearrangements",
            "Teaching how a restricted operation changes a greedy strategy",
            "Comparing prefix transposition distance with general transposition",
        ],
        references: [
            "Dias and Meidanis, Sorting by Prefix Transpositions, 2002",
            "Pevzner, Computational Molecular Biology, genome rearrangement chapter",
        ],
        workedExample:
            "Start [3, 2, 1, 4]. The window is the whole array and 4 is already at the end, so it is fixed. For [3, 2, 1] the maximum 3 is at index 0: move prefix [3] behind [2, 1] to get [2, 1, 3, 4]. For [2, 1] the maximum 2 is at index 0: move [2] behind [1] to get [1, 2, 3, 4].",
    },
};

export default module;
