/**
 * signed-transposition-sort.ts - Signed Transposition Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A signed permutation records each gene together with its orientation: a
 * positive value points one way and a negative value points the other. A
 * transposition cuts a contiguous block and pastes it elsewhere; in the signed
 * model the block may also be reversed, which flips the sign of every gene in
 * it. This module sorts toward +1, +2, ..., +n by taking the longest block at
 * the next wanted gene that is already consecutive, either forward or reversed,
 * and moving it into the unfixed prefix.
 *
 * The signed model matters because a reversal is often the only way to repair
 * orientation, and a block that is reversed after the move can fix several
 * genes at once.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n²) - up to n rounds, each scanning and splicing O(n) elements
 *   Space: O(n) for the working copy
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The block chosen for the move is PINK (highlight).
 *   - The wanted gene is YELLOW (comparing).
 *   - A moved block flashes RED (swapped); a reversal also flips its signs.
 *   - The fixed prefix turns GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every move preserves the multiset of absolute values.
 *   - The fixed prefix never moves again, so the loop runs at most n rounds.
 *   - Sorting a signed permutation is a standard genome rearrangement task:
 *     signs encode strand orientation.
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

/** The block chosen for one move: its start, length, and whether it is flipped. */
interface Move {
    from: number;
    length: number;
    flipped: boolean;
}

/**
 * Pick the longest matching block at the next wanted gene.
 *
 * Forward runs are positive and increasing. Reversed runs are negative and
 * descending in absolute value, so reversing and negating them produces the
 * wanted values in order.
 */
function chooseMove(a: number[], i: number, j: number): Move {
    const want = i + 1;
    let forward = 0;
    if ((a[j] as number) > 0) {
        while (j + forward < a.length && a[j + forward] === want + forward) {
            forward += 1;
        }
    }

    let reversed = 0;
    let start = j;
    if ((a[j] as number) < 0) {
        while (
            start - 1 >= i &&
            (a[start - 1] as number) < 0 &&
            Math.abs(a[start - 1] as number) === Math.abs(a[start] as number) + 1
        ) {
            start -= 1;
        }
        const length = j - start + 1;
        let ok = true;
        for (let t = 0; t < length; t += 1) {
            if (a[start + t] !== -(want + (length - 1 - t))) {
                ok = false;
                break;
            }
        }
        if (ok) {
            reversed = length;
        }
    }

    if (forward === 0 && reversed === 0) {
        return { from: j, length: 1, flipped: true };
    }
    if (forward >= reversed) {
        return { from: j, length: forward, flipped: false };
    }
    return { from: j - reversed + 1, length: reversed, flipped: true };
}

/** Apply a move to an array in place and return the moved values. */
function applyMove(a: number[], move: Move, to: number): number[] {
    const block = a.splice(move.from, move.length);
    const placed = move.flipped ? block.reverse().map((v) => -v) : block;
    a.splice(to, 0, ...placed);
    return placed;
}

/**
 * Pure reference implementation: sort a signed permutation to +1, +2, ..., +n.
 */
export function signedTranspositionSortValues(values: number[]): number[] {
    const a = [...values];
    let i = 0;
    while (i < a.length) {
        if (a[i] === i + 1) {
            i += 1;
            continue;
        }
        const want = i + 1;
        let j = i;
        while (j < a.length && Math.abs(a[j] as number) !== want) {
            j += 1;
        }
        if (j >= a.length) {
            break;
        }
        const move = chooseMove(a, i, j);
        applyMove(a, move, i);
        i += move.length;
    }
    return a;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const arr = Array.isArray(input) ? [...(input as number[])] : [2, -1, -4, 3];
    let step = 0;
    let moves = 0;
    let flips = 0;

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
            meta: { moves, flips, ...extra },
        };
        step += 1;
        return frame;
    };

    yield emit(
        new Map(),
        "Signed genome: positive and negative genes, target is +1, +2, ..., +n.",
        0,
    );

    let i = 0;
    while (i < arr.length) {
        if (arr[i] === i + 1) {
            yield emit(
                new Map([[i, "sorted"]]),
                `Gene +${arr[i]} already sits at position ${i}.`,
                2,
                { i },
            );
            i += 1;
            continue;
        }

        const want = i + 1;
        let j = i;
        while (j < arr.length && Math.abs(arr[j] as number) !== want) {
            j += 1;
        }
        yield emit(
            new Map([
                [i, "comparing"],
                [j, "highlight"],
            ]),
            `Wanted gene ${want} (any sign) found at position ${j} as ${arr[j]}.`,
            1,
            { i, j },
        );

        const move = chooseMove(arr, i, j);
        const choose = new Map<number, EntityState>();
        for (let t = move.from; t < move.from + move.length; t += 1) {
            choose.set(t, "highlight");
        }
        choose.set(move.from, "comparing");
        yield emit(
            choose,
            move.flipped
                ? `Block [${move.from}..${move.from + move.length - 1}] is reversed: flip it while moving.`
                : `Block [${move.from}..${move.from + move.length - 1}] is already in forward order.`,
            3,
            { i, j, blockLength: move.length, flipped: move.flipped },
        );

        const placed = applyMove(arr, move, i);
        moves += 1;
        if (move.flipped) {
            flips += 1;
        }

        const moved = new Map<number, EntityState>();
        for (let t = i; t < i + move.length; t += 1) {
            moved.set(t, "swapped");
        }
        yield emit(
            moved,
            `Move the block to position ${i}: ${placed.map((v) => (v > 0 ? `+${v}` : String(v))).join(", ")}.`,
            4,
            { from: move.from, to: i, length: move.length, flipped: move.flipped },
        );

        const fixed = new Map<number, EntityState>();
        for (let t = 0; t < i + move.length; t += 1) {
            fixed.set(t, "sorted");
        }
        yield emit(fixed, `Prefix [0..${i + move.length - 1}] is now fixed.`, 5, {
            fixed: i + move.length,
        });

        i += move.length;
    }

    yield emit(
        new Map(arr.map((_, index) => [index, "sorted"] as [number, EntityState])),
        `Sorted with ${moves} transposition(s) and ${flips} reversal(s).`,
        6,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A signed permutation is a genome: each gene has a direction, and reversing a block flips all of its directions. A transposition moves a block, optionally reversed, so one operation can repair both the order and the orientation of several genes. The greedy strategy takes the longest block at the next wanted gene that is already consecutive, forward or reversed, and splices it into the unfixed prefix.",
        invariants: [
            "The prefix A[0..i-1] equals +1, +2, ..., +i and never changes again.",
            "Every move preserves the multiset of absolute gene values.",
            "The next wanted gene always occurs at or after i because the prefix is already correct.",
        ],
        correctness:
            "At the start of a round the prefix is correct, so the wanted value i+1 occurs at some j >= i. The chosen block is exactly +(i+1), ..., +(i+L) after the optional reversal, so moving it to i makes L positions correct and shifts the intervening genes right without losing any. The fixed prefix grows by L >= 1 each round, so the loop terminates with every gene positive and increasing.",
        complexityRationale:
            "Each round scans the remaining suffix, O(n), and splices a block, which moves O(n) elements, so the worst case is O(n²). The working copy holds n genes, O(n) space.",
        uses: [
            "Modeling genome rearrangements with strand orientation",
            "Teaching signed permutation algorithms",
            "Estimating rearrangement distance with transpositions and reversals",
        ],
        references: [
            "Bafna and Pevzner, Sorting by Transpositions, SIAM Journal on Discrete Mathematics, 1998",
            "Pevzner, Computational Molecular Biology, genome rearrangement chapter",
        ],
        workedExample:
            "Start [2, -1, -4, 3]. Position 0 wants +1 and finds -1 at index 1, so flip [ -1 ] to the front: [1, 2, -4, 3]. Position 1 already holds +2. Position 2 wants +3 and finds 3 at index 3, so move [3] to index 2: [1, 2, 3, -4]. Finally -4 is reversed to +4, giving [1, 2, 3, 4].",
    },
    id: "signed-transposition-sort",
    name: "Signed Transposition Sort",
    category: "sorting",
    complexity: { time: "O(n²)", space: "O(n)" },
    defaultInput: [2, -1, -4, 3],
    visualType: "array",
    run,
    pseudocode: [
        "start: a signed permutation, target is +1, +2, ..., +n",
        "find the next wanted value ±(i+1) at position j ≥ i",
        "if A[i] = +(i+1), extend the fixed prefix",
        "find the longest run at j that is already consecutive, forward or reversed",
        "move the chosen block to i, reversing it when its orientation is negative",
        "mark the newly fixed prefix as sorted",
        "done: every gene is positive and increasing",
    ],
};

export default module;
