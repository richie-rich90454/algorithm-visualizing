/**
 * star-transposition-sort.ts – Star Transposition Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A star transposition swaps the element at position 0 (the hub) with the
 * element at any other position. Those swaps are the edges of the star graph,
 * a well-known interconnection network. This module sorts by fixing positions
 * from the right: for position pos, locate the value that belongs there inside
 * the live window [0..pos]. If it sits at p, swap the hub with p and then the
 * hub with pos, which parks the value at pos and leaves the hub holding the
 * value that used to be there. When the value already sits at 0, a single hub
 * swap places it.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n²) – n rounds, each scanning and swapping within the window
 *   Space: O(n) for the working copy and the move log
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The fixed suffix is GREEN (sorted).
 *   - The live window is IDLE; the hub is always position 0.
 *   - The value being located is YELLOW (comparing).
 *   - Positions touched by a swap flash RED (swapped).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every move is a star transposition: one endpoint is always position 0.
 *   - The fixed suffix is never touched again.
 *   - Duplicate values are handled by matching the sorted multiset.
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

function swap(arr: number[], a: number, b: number): void {
    const tmp = arr[a] as number;
    arr[a] = arr[b] as number;
    arr[b] = tmp;
}

export interface StarTranspositionResult {
    result: number[];
    moves: Array<[number, number]>;
}

/**
 * Pure reference: sort by repeatedly parking the target value at the right
 * edge using only swaps that touch the hub at index 0.
 */
export function starTranspositionSortValues(values: number[]): StarTranspositionResult {
    const arr = [...values];
    const target = [...values].sort((a, b) => a - b);
    const moves: Array<[number, number]> = [];

    for (let pos = arr.length - 1; pos >= 1; pos -= 1) {
        let p = pos;
        for (let i = 0; i <= pos; i += 1) {
            if (arr[i] === target[pos]) {
                p = i;
                break;
            }
        }
        if (p === pos) continue;
        if (p === 0) {
            swap(arr, 0, pos);
            moves.push([0, pos]);
        } else {
            swap(arr, 0, p);
            moves.push([0, p]);
            swap(arr, 0, pos);
            moves.push([0, pos]);
        }
    }
    return { result: arr, moves };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const arr = Array.isArray(input) ? [...(input as number[])] : [2, 0, 3, 1];
    const target = [...arr].sort((a, b) => a - b);
    let step = 0;
    let moves = 0;

    const emit = (
        states: Map<number, EntityState>,
        description: string,
        line: number,
        extra: Record<string, number> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeBars(arr, states),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "array",
            meta: { moves, ...extra },
        };
        step += 1;
        return frame;
    };

    yield emit(new Map(), "Start: the hub is position 0 and the goal is the sorted order.", 0);

    for (let pos = arr.length - 1; pos >= 1; pos -= 1) {
        const fixed = new Map<number, EntityState>();
        for (let i = pos + 1; i < arr.length; i += 1) fixed.set(i, "sorted");
        yield emit(fixed, `Round for position ${pos}: the suffix after it is already fixed.`, 1, {
            pos,
        });

        let p = pos;
        for (let i = 0; i <= pos; i += 1) {
            if (arr[i] === target[pos]) {
                p = i;
                break;
            }
        }
        yield emit(
            new Map([[p, "comparing"]]),
            `${target[pos]} belongs at ${pos} and currently sits at ${p}.`,
            2,
            { pos, p },
        );

        if (p === pos) {
            yield emit(new Map([[pos, "sorted"]]), `${target[pos]} is already in place.`, 3, {
                pos,
                p,
            });
            continue;
        }

        if (p === 0) {
            swap(arr, 0, pos);
            moves += 1;
            yield emit(
                new Map([
                    [0, "swapped"],
                    [pos, "swapped"],
                ]),
                `Hub swap: A[0] and A[${pos}] exchange.`,
                4,
                { pos, p },
            );
        } else {
            swap(arr, 0, p);
            moves += 1;
            yield emit(
                new Map([
                    [0, "swapped"],
                    [p, "swapped"],
                ]),
                `Hub swap: lift A[${p}] to position 0.`,
                5,
                { pos, p },
            );
            swap(arr, 0, pos);
            moves += 1;
            yield emit(
                new Map([
                    [0, "swapped"],
                    [pos, "swapped"],
                ]),
                `Hub swap: place the value at ${pos}.`,
                6,
                { pos, p },
            );
        }
    }

    yield emit(
        new Map(arr.map((_, index) => [index, "sorted" as EntityState])),
        `Sorted with ${moves} star transposition(s).`,
        7,
    );
}

const module: AlgorithmModule = {
    id: "star-transposition-sort",
    name: "Star Transposition Sort",
    category: "sorting",
    complexity: { time: "O(n²)", space: "O(n)" },
    defaultInput: [2, 0, 3, 1],
    visualType: "array",
    run,
    pseudocode: [
        "start: A and its sorted target T",
        "for pos ← n-1 down to 1: the suffix after pos is already fixed",
        "find the first p ≤ pos with A[p] = T[pos]",
        "if p = pos: the value is already in place, continue",
        "if p = 0: swap A[0] and A[pos] (a star transposition)",
        "else: swap A[0] and A[p] to lift the value to the hub",
        "then swap A[0] and A[pos] to place it",
        "done: A equals T",
    ],
    education: {
        intuition:
            "The hub at position 0 is the only element that can be exchanged with any other, so it acts as a buffer. Parking the largest remaining value on the right, using the hub to carry it there, fixes one position per round.",
        invariants: [
            "Positions pos+1 through n-1 already match the sorted target.",
            "Every move exchanges the hub with exactly one other position.",
            "The multiset of values is unchanged by every swap.",
        ],
        correctness:
            "The target value for pos is guaranteed to occur inside [0..pos] because the suffix is already correct and the multiset matches T. The two hub swaps move it from p to pos while only disturbing the hub and p, both inside the live window. After the round, the suffix grows by one, so induction leaves A equal to T.",
        complexityRationale:
            "There are n rounds; each scans the window for O(n) work, and each performs at most two swaps. The total is O(n²) time. The working copy and move log are O(n) space.",
        uses: [
            "Routing and sorting on star interconnection networks",
            "Modeling genome rearrangements with a fixed hub element",
            "Teaching why a restricted swap set still sorts",
        ],
        references: [
            "Akers, Harel, and Krishnamurthy, A Group-Theoretic Model for Symmetric Interconnection Networks, IEEE Transactions on Computers, 1989",
            "Knuth, The Art of Computer Programming, Vol. 3, Section 5.1 (permutation sorting)",
        ],
        workedExample:
            "For [2, 0, 3, 1], position 3 needs 3, found at index 2: swap(0,2) gives [3,0,2,1], then swap(0,3) gives [1,0,2,3]. Position 2 already holds 2. Position 1 needs 1, found at the hub: swap(0,1) finishes with [0,1,2,3].",
    },
};

export default module;
