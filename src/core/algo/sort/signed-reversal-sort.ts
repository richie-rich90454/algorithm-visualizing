/**
 * signed-reversal-sort.ts - Signed Reversal Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A signed reversal flips a contiguous segment of a signed sequence and
 * negates every sign inside it. This is the standard model for a chromosomal
 * inversion in genome rearrangement: the genes in the segment reverse their
 * order, and each gene's orientation flips. The greedy sort places the next
 * smallest magnitude at the front. If it is on the wrong side, one reversal
 * brings it forward; if it arrives with a negative sign, a one-element
 * reversal flips it. The placed prefix is never touched again.
 *
 * The goal used here is non-decreasing magnitude with every sign positive, so
 * the module also accepts duplicates and zeros instead of requiring a signed
 * permutation of 1..n.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) – up to two O(n) reversals per position
 *   Space: O(1) beyond the visualized array
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The label shows a magnitude with '+' or '-' for its orientation.
 *   - The reversed segment flashes RED (swapped).
 *   - A one-element sign flip is YELLOW (active).
 *   - The fixed prefix turns GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A reversal preserves the multiset of magnitudes and reverses their order.
 *   - Every element in the prefix is positive and no larger than any later one.
 *   - The number of reversals is at most two per position.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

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

/** Reverse arr[from..to] and negate every sign in that segment. */
function reverseAndNegate(arr: number[], from: number, to: number): void {
    for (let left = from, right = to; left < right; left += 1, right -= 1) {
        const tmp = arr[left] as number;
        arr[left] = arr[right] as number;
        arr[right] = tmp;
    }
    for (let index = from; index <= to; index += 1) {
        const flipped = -(arr[index] as number);
        arr[index] = flipped === 0 ? 0 : flipped;
    }
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const arr = Array.isArray(input) ? [...(input as number[])] : [3, -1, 2, -4];
    const n = arr.length;
    const target = arr.map((value) => Math.abs(value)).sort((a, b) => a - b);
    let step = 0;
    let comparisons = 0;
    let reversals = 0;

    const frame = (
        codeLineNumber: number,
        description: string,
        states: Map<number, EntityState> = new Map(),
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(arr, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { comparisons, reversals, ...extra },
    });

    yield frame(
        0,
        "Signed reversal sort: the goal is sorted magnitudes with positive signs.",
        new Map(),
    );
    step += 1;

    for (let i = 0; i < n; i += 1) {
        const want = target[i] as number;
        yield frame(1, `Pass ${i}: place magnitude ${want}.`, new Map([[i, "highlight"]]), { i });
        step += 1;

        let at = -1;
        for (let j = i; j < n; j += 1) {
            comparisons += 1;
            if (Math.abs(arr[j] as number) === want) {
                at = j;
                break;
            }
        }

        if (at < 0) {
            yield frame(
                5,
                `Magnitude ${want} is missing; leave position ${i} alone.`,
                new Map([[i, "error"]]),
                { i },
            );
            step += 1;
            continue;
        }

        yield frame(2, `Found magnitude ${want} at position ${at}.`, new Map([[at, "comparing"]]), {
            i,
            at,
        });
        step += 1;

        if (at > i) {
            reverseAndNegate(arr, i, at);
            reversals += 1;
            const states = new Map<number, EntityState>();
            for (let j = i; j <= at; j += 1) {
                states.set(j, "swapped");
            }
            yield frame(3, `Reverse ${i}..${at} and negate every sign in it.`, states, { i, at });
            step += 1;
        }

        if ((arr[i] as number) < 0) {
            reverseAndNegate(arr, i, i);
            reversals += 1;
            yield frame(
                4,
                `Flip the sign of the value at position ${i}.`,
                new Map([[i, "active"]]),
                { i },
            );
            step += 1;
        } else {
            yield frame(5, `Position ${i} already holds +${want}.`, new Map([[i, "sorted"]]), {
                i,
            });
            step += 1;
        }
    }

    const done = new Map<number, EntityState>(arr.map((_, index) => [index, "sorted"]));
    yield frame(6, `Done: sorted with ${reversals} signed reversal(s).`, done);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A signed reversal is a cut-and-flip: take a stretch of the sequence, reverse its order, and turn every element around. To sort, fix the smallest remaining magnitude first. One reversal can bring it to the front, and a one-element reversal can fix its sign, so each position costs at most two moves and never disturbs the prefix already finished.",
        invariants: [
            "The multiset of magnitudes is unchanged by every reversal.",
            "After pass i, positions 0 through i hold the i+1 smallest magnitudes, all positive.",
            "A reversal of i..p only touches positions at or after i, so the fixed prefix is preserved.",
        ],
        correctness:
            "Assume the prefix through i-1 is correct. The wanted magnitude is somewhere at or after i. Reversing i..at moves it to position i and may change its sign; negating the segment does not change any magnitude. If the value at i is negative, reversing the single element i flips only its sign. Both operations leave the prefix untouched, so position i becomes the next magnitude with a positive sign. Induction on i gives the sorted result, and the multiset invariant guarantees no value is lost.",
        complexityRationale:
            "Each pass scans the remaining suffix, O(n), and performs at most two reversals of length O(n). Across n passes this is O(n^2) time. The reversal is done in place with two indices, so only constant auxiliary space is used beyond the visualized array.",
        uses: [
            "Genome rearrangement models using signed permutations and inversions",
            "Teaching the difference between unsigned and signed reversal distance",
            "Pancake-style puzzles where flips also change orientation",
        ],
        references: [
            "Bafna and Pevzner, Genome Rearrangements and Sorting by Reversals, 1996",
            "Bergeron, A very elementary presentation of the Hannenhalli-Pevzner theory, 2005",
        ],
        workedExample:
            "For [3, -1, 2, -4], pass 0 wants magnitude 1 and finds it at position 1. Reversing 0..1 gives [1, -3, 2, -4]. Pass 1 wants 2 at position 2, so reversing 1..2 gives [1, -2, 3, -4], then flipping position 1 gives [1, 2, 3, -4]. Pass 2 already has 3, and pass 3 flips -4 to 4, leaving [1, 2, 3, 4].",
    },
    id: "signed-reversal-sort",
    name: "Signed Reversal Sort",
    category: "sorting",
    complexity: { time: "O(n²)", space: "O(1)" },
    defaultInput: [3, -1, 2, -4],
    visualType: "array",
    run,
    pseudocode: [
        "copy the signed values and build the sorted magnitudes",
        "for i from 0 to n-1",
        "find p ≥ i with |A[p]| equal to the next magnitude",
        "if p > i, reverse A[i..p] and negate every sign",
        "if A[i] < 0, reverse A[i..i] to flip its sign",
        "otherwise the prefix through i is already correct",
        "done: magnitudes are sorted and every sign is positive",
    ],
};

export default module;
