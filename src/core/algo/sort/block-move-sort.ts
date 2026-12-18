/**
 * block-move-sort.ts - Genome Block Move Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Genome rearrangements compare two orderings of the same genes. A block move
 * cuts one contiguous block of genes and pastes it somewhere else, which is
 * exactly the cut-and-paste edit used when a chromosome gains a segment at a
 * new location. This module sorts a permutation by fixing a prefix left to
 * right: it finds the block that starts with the next wanted gene and already
 * continues with the following wanted genes in order, then moves that whole
 * block to the front of the unfixed region.
 *
 * Moving a maximal matching block instead of a single gene keeps the trace
 * short and shows why block moves are more powerful than adjacent swaps.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n²) - up to n scans and splices, each touching O(n) elements
 *   Space: O(n) for the working copy
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The block chosen for the move is PINK (highlight).
 *   - The wanted gene at the front of the block is YELLOW (comparing).
 *   - The moved block flashes RED (swapped) as it lands.
 *   - The fixed prefix turns GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every move preserves the multiset of genes.
 *   - The fixed prefix never moves again, so the loop runs at most n rounds.
 *   - A block move is a special case of a block interchange, but it never
 *     needs a second buffer, which is why it models a single cut-and-paste.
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
 * Pure reference implementation: fix the prefix by moving the longest block
 * that matches the next wanted values in order.
 */
export function blockMoveSortValues(values: number[]): number[] {
    const a = [...values];
    const target = [...a].sort((x, y) => x - y);
    let i = 0;
    while (i < a.length) {
        if (a[i] === target[i]) {
            i += 1;
            continue;
        }
        const want = target[i] as number;
        const j = a.indexOf(want, i);
        if (j < 0) {
            break;
        }
        let len = 1;
        while (i + len < a.length && j + len < a.length && a[j + len] === target[i + len]) {
            len += 1;
        }
        const block = a.splice(j, len);
        a.splice(i, 0, ...block);
        i += len;
    }
    return a;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const arr = Array.isArray(input) ? [...(input as number[])] : [3, 1, 2, 5, 4, 6];
    const target = [...arr].sort((x, y) => x - y);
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

    yield emit(new Map(), "Genome blocks out of order - fix the prefix with block moves.", 0);

    let i = 0;
    while (i < arr.length) {
        if (arr[i] === target[i]) {
            yield emit(
                new Map([[i, "sorted"]]),
                `Gene ${arr[i]} already sits at position ${i}.`,
                2,
                { i },
            );
            i += 1;
            continue;
        }

        const want = target[i] as number;
        const j = arr.indexOf(want, i);
        yield emit(
            new Map([
                [i, "comparing"],
                [j, "highlight"],
            ]),
            `Wanted gene ${want} found at position ${j}.`,
            1,
            {
                i,
                j,
            },
        );

        let len = 1;
        while (i + len < arr.length && j + len < arr.length && arr[j + len] === target[i + len]) {
            len += 1;
        }

        const choose = new Map<number, EntityState>();
        for (let t = j; t < j + len; t += 1) choose.set(t, "highlight");
        choose.set(j, "comparing");
        yield emit(
            choose,
            `Block [${j}..${j + len - 1}] already matches the next ${len} wanted value(s).`,
            3,
            { i, j, blockLength: len },
        );

        const block = arr.splice(j, len);
        arr.splice(i, 0, ...block);
        moves += 1;

        const moved = new Map<number, EntityState>();
        for (let t = i; t < i + len; t += 1) moved.set(t, "swapped");
        yield emit(moved, `Move the block to position ${i}: ${block.join(", ")}.`, 4, {
            i,
            j,
            blockLength: len,
        });

        const fixed = new Map<number, EntityState>();
        for (let t = 0; t < i + len; t += 1) fixed.set(t, "sorted");
        yield emit(fixed, `Prefix [0..${i + len - 1}] is now fixed.`, 5, { fixed: i + len });

        i += len;
    }

    yield emit(
        new Map(arr.map((_, index) => [index, "sorted"] as [number, EntityState])),
        `Sorted with ${moves} block move(s).`,
        6,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A block move cuts a contiguous run of genes and pastes it at a new position, the same edit a chromosome sees when a segment jumps to another locus. If the next wanted gene is surrounded by an already consecutive run, moving that whole run fixes several positions at once. Repeating the move on the shrinking unfixed suffix sorts the permutation.",
        invariants: [
            "The prefix A[0..i-1] is sorted and never changes again.",
            "Every move preserves the multiset of genes.",
            "The wanted gene is always found at or after i because the prefix is already correct.",
        ],
        correctness:
            "At the start of a round the prefix holds the i smallest genes in order, so the next wanted gene occurs at some j >= i. The chosen block equals target[i..i+len-1] in order, so moving it to i makes those len positions correct and shifts the intervening genes right without losing any. The fixed prefix grows by len >= 1 each round, so the loop terminates with the whole array sorted.",
        complexityRationale:
            "Each round scans the remaining suffix for the wanted gene, O(n), and performs a splice that moves O(n) elements, so the worst case is O(n²). The working copy holds n genes, O(n) space.",
        uses: [
            "Modeling cut-and-paste genome rearrangements",
            "Teaching block-based permutation algorithms",
            "Comparing block moves with block interchanges and reversals",
        ],
        references: [
            "Pevzner, Computational Molecular Biology, genome rearrangement chapter",
            "Bafna and Pevzner, Sorting by Transpositions, SIAM Journal on Discrete Mathematics, 1998",
        ],
        workedExample:
            "Start [3, 1, 2, 5, 4, 6]. At i = 0 the wanted gene 1 is at index 1 and is followed by 2, so move [1, 2] to the front: [1, 2, 3, 5, 4, 6]. Position 2 already holds 3. At i = 3 the wanted gene 4 is at index 4, so move [4] to index 3: [1, 2, 3, 4, 5, 6]. The remaining positions are already correct.",
    },
    id: "block-move-sort",
    name: "Genome Block Move Sort",
    category: "sorting",
    complexity: { time: "O(n²)", space: "O(n)" },
    defaultInput: [3, 1, 2, 5, 4, 6],
    visualType: "array",
    run,
    pseudocode: [
        "start: a permutation of genes, fix the prefix left to right",
        "find the next wanted gene at position j ≥ i",
        "if A[i] already holds it, extend the fixed prefix",
        "take the maximal run A[j..j+L-1] that matches the wanted values in order",
        "move that block to position i (a single cut-and-paste)",
        "mark the newly fixed prefix as sorted",
        "done: every gene is in increasing order",
    ],
};

export default module;
