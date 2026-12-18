/**
 * dcj-sort.ts – Double-Cut-and-Join Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The double-cut-and-join (DCJ) operation cuts two adjacencies of a genome and
 * rejoins the four loose ends in one of two ways. It generalizes reversals
 * (inversions), transpositions, translocations, fusions, and fissions, which
 * makes it the standard unit-cost model in comparative genomics.
 *
 * This module sorts a signed permutation into 1..n with a greedy DCJ
 * selection. For the next target t it finds t somewhere at or after the fixed
 * prefix. If t is negative, one segment reversal brings it forward and flips
 * its sign at the same time. If t is already positive, one transposition moves
 * it to the front of the unsorted region without touching any sign. Either
 * move fixes one more position, so at most n operations are needed.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n²) – locating the target and applying one DCJ are O(n)
 *   Space: O(n) – the working copy of the permutation
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the signed genes; the label prints the magnitude and sign.
 *   - The located gene is YELLOW (comparing); the touched segment flashes RED
 *     (swapped).
 *   - The fixed prefix turns GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every move is a single DCJ, so the cost model is consistent.
 *   - The multiset of magnitudes is invariant under every move.
 *   - The prefix invariant makes the greedy terminate in at most n-1 DCJs.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_PERMUTATION = [3, -1, 4, -2];

/** Accept a signed permutation of 1..n; otherwise fall back to the default. */
function readPermutation(input: unknown): number[] {
    if (Array.isArray(input)) {
        const values = (input as unknown[]).filter(
            (value): value is number =>
                typeof value === "number" && Number.isInteger(value) && value !== 0,
        );
        const magnitudes = values.map((value) => Math.abs(value)).sort((a, b) => a - b);
        if (values.length > 0 && magnitudes.every((magnitude, index) => magnitude === index + 1)) {
            return [...values];
        }
    }
    return [...DEFAULT_PERMUTATION];
}

function makeBars(arr: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return arr.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `${Math.abs(value)}${value < 0 ? "-" : "+"}`,
        value,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, magnitude: Math.abs(value), positive: value >= 0 },
    }));
}

/** One DCJ reversal: reverse A[from..to] and negate every sign inside. */
function reverseAndNegate(arr: number[], from: number, to: number): void {
    for (let left = from, right = to; left < right; left += 1, right -= 1) {
        const tmp = arr[left] as number;
        arr[left] = arr[right] as number;
        arr[right] = tmp;
    }
    for (let index = from; index <= to; index += 1) {
        arr[index] = -(arr[index] as number);
    }
}

/** One DCJ transposition: move the block A[from] in front of A[to]. */
function transpose(arr: number[], from: number, to: number): void {
    const [block] = arr.splice(from, 1);
    if (block !== undefined) arr.splice(to, 0, block);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const arr = readPermutation(input);
    const n = arr.length;
    let step = 0;
    let dcj = 0;

    const frame = (
        line: number,
        description: string,
        states: Map<number, EntityState> = new Map(),
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(arr, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: { dcj, length: n, ...extra },
    });

    yield frame(0, `Start with the signed permutation [${arr.join(", ")}]; the target is 1..${n}.`);

    for (let i = 0; i < n; i += 1) {
        const target = i + 1;
        let at = i;
        while (at < n && Math.abs(arr[at] as number) !== target) at += 1;

        if (at >= n) {
            yield frame(
                1,
                `Target ${target} is missing; stop at position ${i}.`,
                new Map([[i, "error"]]),
                {
                    found: false,
                },
            );
            break;
        }

        const found = arr[at] as number;
        yield frame(
            1,
            `Target ${target} is at position ${at} as ${Math.abs(found)}${found < 0 ? "-" : "+"}.`,
            new Map([
                [i, "highlight"],
                [at, "comparing"],
            ]),
            { found: true, target, at },
        );

        if (found < 0) {
            reverseAndNegate(arr, i, at);
            dcj += 1;
            const states = new Map<number, EntityState>();
            for (let k = i; k <= at; k += 1) states.set(k, "swapped");
            yield frame(
                2,
                `Reversal DCJ on ${i}..${at}: the segment reverses and every sign flips, so ${target} becomes positive at ${i}.`,
                states,
                { operation: "reversal", from: at, to: i, target },
            );
        } else if (at > i) {
            transpose(arr, at, i);
            dcj += 1;
            const states = new Map<number, EntityState>();
            for (let k = i; k <= at; k += 1) states.set(k, "swapped");
            yield frame(
                3,
                `Transposition DCJ: move ${target} from ${at} to ${i} and shift the block right.`,
                states,
                { operation: "transposition", from: at, to: i, target },
            );
        }

        const placedStates = new Map<number, EntityState>();
        for (let k = 0; k <= i; k += 1) placedStates.set(k, "sorted");
        yield frame(
            4,
            `Position ${i} is fixed at ${target}; continue with target ${target + 1}.`,
            placedStates,
            {
                operation: "none",
                target,
            },
        );
    }

    const doneStates = new Map<number, EntityState>(arr.map((_, index) => [index, "sorted"]));
    yield frame(5, `Done: the identity after ${dcj} DCJ operation(s).`, doneStates);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A DCJ is one cut-and-rejoin of two adjacencies, which covers reversals, moves, fusions, and fissions. To sort, fix the genes from left to right: bring the next target forward. A reversal both moves it and repairs its sign when it is flipped; a transposition slides it into place when it already points the right way.",
        invariants: [
            "Positions before the current index hold 1..i in order and positive.",
            "Every move is a single DCJ and preserves the multiset of magnitudes.",
            "After the move at index i, the fixed prefix grows by one.",
        ],
        correctness:
            "At index i the target i+1 exists at some position at ≥ i. If it is negative, the reversal of i..at moves it to i and negates it, so it becomes +(i+1); the prefix is untouched. If it is positive and at > i, the transposition moves it to i without changing signs; the prefix is untouched. If it is already at i and positive, nothing is needed. Induction on i gives the identity after at most n steps.",
        complexityRationale:
            "Finding the target scans O(n), and applying either DCJ copies or reverses O(n) entries. At most n iterations run, so the time is O(n²). The permutation is stored in one array, O(n) space.",
        uses: [
            "Genome rearrangement models in comparative genomics",
            "Teaching the general cut-and-rejoin operation",
            "A baseline for optimal DCJ distance algorithms",
        ],
        references: [
            "Yancopoulos, Attie, and Friedberg, Efficient sorting of genomic permutations by translocation, inversion and block interchange, Bioinformatics, 2005",
            "Bergeron, Mixtacki, and Stoye, A unifying view of genome rearrangements, WABI 2006",
        ],
        workedExample:
            "For [3, -1, 4, -2], target 1 is at position 1 as -1: reverse 0..1 and negate, giving [1, -3, 4, -2]. Target 2 is at position 3 as -2: reverse 1..3 and negate, giving [1, 2, -4, 3]. Target 3 is at position 3 as +3: transpose it to position 2, giving [1, 2, 3, -4]. Target 4 at position 3 is -4: reverse 3..3 to get [1, 2, 3, 4].",
    },
    id: "dcj-sort",
    name: "DCJ Sort",
    category: "sorting",
    complexity: { time: "O(n²)", space: "O(n)" },
    defaultInput: [...DEFAULT_PERMUTATION],
    visualType: "array",
    run,
    pseudocode: [
        "start with a signed permutation A and a fixed prefix of length i ← 0",
        "for target t ← 1 to n: locate j ≥ i with |A[j]| = t",
        "if A[j] < 0: reverse A[i..j] and negate every sign (a reversal DCJ)",
        "else if j > i: move A[j] to position i (a transposition DCJ)",
        "fix position i and continue with t + 1",
        "done: A is the identity permutation",
    ],
};

export default module;
