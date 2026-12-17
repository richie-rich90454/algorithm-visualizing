/**
 * genome-block-interchange-sort.ts – Genome Block Interchange Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Genome rearrangements compare two orderings of the same genes. A block
 * interchange is one of the classic operations: pick two disjoint blocks of
 * genes and exchange them, leaving everything between and around them in
 * order. This module sorts a permutation by repeatedly taking the next wanted
 * gene and interchanging the block in front of it with the single-gene block
 * that holds it, which rotates it into place.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n²) – up to n interchanges, each moving O(n) elements
 *   Space: O(n) for the working copy (the visualized array is in place)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The block that will move left is PINK (highlight).
 *   - The wanted gene is YELLOW (comparing) before the exchange.
 *   - Both exchanged blocks flash RED (swapped) afterwards.
 *   - The fixed prefix turns GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every operation preserves the multiset of genes.
 *   - The fixed prefix never moves again.
 *   - Block interchanges are a standard measure of genome rearrangement
 *     distance, so the trace also counts a valid rearrangement sequence.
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
 * Pure reference implementation: sort by interchanging a block with the
 * single-gene block that holds the next wanted gene.
 */
export function blockInterchangeSortValues(values: number[]): number[] {
    const a = [...values];
    const target = [...a].sort((x, y) => x - y);
    for (let i = 0; i < a.length; i += 1) {
        if (a[i] === target[i]) continue;
        const j = a.indexOf(target[i] as number, i + 1);
        if (j < 0) continue;
        const left = a.slice(i, j);
        const right = a.slice(j, j + 1);
        a.splice(i, j - i + 1, ...right, ...left);
    }
    return a;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const arr = Array.isArray(input) ? [...(input as number[])] : [1, 4, 2, 7, 5, 3, 6];
    const target = [...arr].sort((x, y) => x - y);
    let step = 0;
    let interchanges = 0;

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
            meta: { interchanges, ...extra },
        };
        step += 1;
        return frame;
    };

    yield emit(new Map(), "Genome blocks out of order – sort them by block interchanges.", 0);

    for (let i = 0; i < arr.length; i += 1) {
        const want = target[i] as number;
        const j = arr.indexOf(want, i);
        yield emit(
            new Map([[i, "comparing"]]),
            `Wanted gene ${want}: scan forward from position ${i}.`,
            1,
            {
                i,
                j,
            },
        );

        if (j === i || j < 0) {
            yield emit(new Map([[i, "sorted"]]), `Gene ${want} already sits at position ${i}.`, 2, {
                i,
            });
            continue;
        }

        const leftLength = j - i;
        const choose = new Map<number, EntityState>();
        for (let t = i; t < j; t += 1) choose.set(t, "highlight");
        choose.set(j, "comparing");
        yield emit(choose, `Choose block A = [${i}..${j - 1}] and block B = [${j}..${j}].`, 3, {
            i,
            j,
            blockA: leftLength,
            blockB: 1,
        });

        const left = arr.slice(i, j);
        const right = arr.slice(j, j + 1);
        arr.splice(i, j - i + 1, ...right, ...left);
        interchanges += 1;

        const swapped = new Map<number, EntityState>();
        for (let t = i; t <= j; t += 1) swapped.set(t, "swapped");
        yield emit(swapped, `Interchange A and B: ${want} moves to position ${i}.`, 4, { i, j });

        const fixed = new Map<number, EntityState>();
        for (let t = 0; t <= i; t += 1) fixed.set(t, "sorted");
        yield emit(fixed, `Prefix [0..${i}] is now fixed.`, 5, { fixed: i + 1 });
    }

    yield emit(
        new Map(arr.map((_, index) => [index, "sorted"] as [number, EntityState])),
        `Sorted with ${interchanges} block interchange(s).`,
        6,
    );
}

const module: AlgorithmModule = {
    id: "genome-block-interchange-sort",
    name: "Genome Block Interchange Sort",
    category: "sorting",
    complexity: { time: "O(n²)", space: "O(n)" },
    defaultInput: [1, 4, 2, 7, 5, 3, 6],
    visualType: "array",
    run,
    pseudocode: [
        "start: a permutation of genes to arrange in increasing order",
        "for i ← 0 to n-1: locate the position j of the next wanted gene",
        "if A[i] already holds it: advance to the next position",
        "choose block A = [i..j-1] and block B = [j..j]",
        "interchange the blocks: A B becomes B A",
        "mark the newly fixed prefix as sorted",
        "done: every gene is back in increasing order",
    ],
    education: {
        intuition:
            "Genome rearrangements move whole blocks of genes at once. If the gene that belongs at position i is sitting at position j, exchanging the block before it with that single gene rotates it into place without touching anything already fixed. The same operation is a standard unit of genome distance, so the sort also builds a valid rearrangement sequence.",
        invariants: [
            "The prefix A[0..i-1] is sorted and never changes again.",
            "The multiset of genes is preserved by every interchange.",
            "The wanted gene is always found at or after i because the prefix is already correct.",
        ],
        correctness:
            "At step i the prefix holds exactly the i smallest genes in order, so the wanted gene must be at some j >= i. Interchanging [i..j-1] with [j..j] puts it at i and shifts the intervening genes right without dropping any. The fixed prefix grows by one each round, so after n rounds the whole array is sorted.",
        complexityRationale:
            "Each round scans the remaining suffix, O(n), and performs a splice that moves O(n) elements, so the worst case is O(n²). The working copy holds n genes, O(n) space.",
        uses: [
            "Modeling genome rearrangements in comparative genomics",
            "Teaching block-based permutation algorithms",
            "Estimating rearrangement distance between two gene orders",
        ],
        references: [
            "Christie, Sorting Permutations by Block-Interchanges, Information Processing Letters, 1996",
            "Pevzner, Computational Molecular Biology, genome rearrangement chapter",
        ],
        workedExample:
            "Start [1, 4, 2, 7, 5, 3, 6]. Position 0 already holds 1. At i = 1 the wanted gene 2 is at index 2, so interchange A = [4] with B = [2], giving [1, 2, 4, 7, 5, 3, 6]. At i = 2 the wanted gene 3 is at index 5, so exchange [4, 7, 5] with [3], giving [1, 2, 3, 4, 7, 5, 6]. Continuing the same way finishes at [1, 2, 3, 4, 5, 6, 7].",
    },
};

export default module;
