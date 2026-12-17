/**
 * glidesort.ts – Glidesort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Glidesort is an adaptive, stable merge sort. It first scans the input for
 * natural runs: a nondecreasing stretch is kept as-is, while a strictly
 * decreasing stretch is reversed into ascending order. Each run is finished
 * with insertion sort. The runs are then merged pairwise, and every merge
 * works from both ends at once: the smaller of the two run fronts is written
 * to the front of the output, and the larger of the two run backs is written
 * to the back. Filling two slots per comparison pass is the "glide" that
 * makes the merge cheaper on data that is already partially ordered.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) worst/average, O(n) best (one already ordered run)
 *   Space: O(n) for the merge buffer and the run table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - A discovered run is PINK (highlight); a reversed run flashes RED.
 *   - The pair being compared is YELLOW (comparing).
 *   - A slot just written is RED (swapped); leftover copies turn GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Stable: the front takes the left run on ties, the back takes the right
 *     run on ties, so equal keys never cross.
 *   - Adaptive: ordered runs are detected instead of being re-sorted.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build the array of bar entities for a frame.
 *
 * @param arr The current array values, in display order.
 * @param states Optional index → state overrides for this frame.
 * @returns An array of bars with unset positions for the layout engine to fill.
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
 * The Glidesort generator.
 *
 * @param input The array of numbers to sort.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const arr = Array.isArray(input)
        ? [...(input as number[])]
        : [9, 4, 4, 7, 1, 12, 5, 3, 8, 2, 6, 11];
    const n = arr.length;

    let step = 0;
    let comparisons = 0;
    let moves = 0;

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(arr, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { comparisons, moves },
    });

    yield frame(new Map(), "Initial array – Glidesort starts by finding natural runs.", 0);

    // ------------------------------------------------------------------
    // Phase 1: find natural runs. Ascending runs are kept, strictly
    // descending runs are reversed in place.
    // ------------------------------------------------------------------
    let runEnds: number[] = [];
    let start = 0;

    while (start < n) {
        let end = start + 1;
        const first = arr[start];
        const second = arr[start + 1];

        if (first !== undefined && second !== undefined && second < first) {
            // Strictly decreasing run: extend, then reverse it.
            while (end < n) {
                const cur = arr[end];
                const prev = arr[end - 1];
                if (cur === undefined || prev === undefined || cur >= prev) {
                    break;
                }
                end += 1;
            }
            for (let a = start, b = end - 1; a < b; a += 1, b -= 1) {
                const left = arr[a] as number;
                const right = arr[b] as number;
                arr[a] = right;
                arr[b] = left;
                moves += 1;
            }
            runEnds.push(end);
            const states = new Map<number, EntityState>();
            for (let k = start; k < end; k += 1) {
                states.set(k, "swapped");
            }
            yield frame(states, `Reversed the descending run [${start}, ${end}).`, 1);
        } else {
            // Nondecreasing run: extend while the next value does not drop.
            while (end < n) {
                const cur = arr[end];
                const prev = arr[end - 1];
                if (cur === undefined || prev === undefined || cur < prev) {
                    break;
                }
                end += 1;
            }
            runEnds.push(end);
            const states = new Map<number, EntityState>();
            for (let k = start; k < end; k += 1) {
                states.set(k, "highlight");
            }
            yield frame(states, `Found the ascending run [${start}, ${end}).`, 1);
        }

        start = end;
    }

    // ------------------------------------------------------------------
    // Phase 2: insertion-sort each run. Most runs are already ordered, so
    // this mainly shows the invariant "the run is sorted".
    // ------------------------------------------------------------------
    for (let r = 0; r < runEnds.length; r += 1) {
        const lo = r === 0 ? 0 : (runEnds[r - 1] as number);
        const hi = runEnds[r] as number;

        for (let i = lo + 1; i < hi; i += 1) {
            const key = arr[i];
            if (key === undefined) {
                continue;
            }
            let j = i - 1;
            while (j >= lo) {
                const cur = arr[j];
                if (cur === undefined || cur <= key) {
                    break;
                }
                arr[j + 1] = cur;
                moves += 1;
                yield frame(
                    new Map<number, EntityState>([
                        [j, "comparing"],
                        [j + 1, "swapped"],
                    ]),
                    `Shift ${cur} right to make room for ${key}.`,
                    2,
                );
                j -= 1;
            }
            arr[j + 1] = key;
        }

        yield frame(
            new Map<number, EntityState>([
                [lo, "sorted"],
                [Math.max(lo, hi - 1), "sorted"],
            ]),
            `Run [${lo}, ${hi}) is now ordered.`,
            2,
        );
    }

    // ------------------------------------------------------------------
    // Phase 3: merge adjacent runs bottom up, from both ends at once.
    // ------------------------------------------------------------------
    while (runEnds.length > 1) {
        const nextEnds: number[] = [];

        for (let r = 0; r < runEnds.length; r += 2) {
            if (r + 1 >= runEnds.length) {
                // Odd run out: carry it to the next round unchanged.
                nextEnds.push(runEnds[r] as number);
                break;
            }

            const lo = r === 0 ? 0 : (runEnds[r - 1] as number);
            const mid = runEnds[r] as number;
            const hi = runEnds[r + 1] as number;

            const mergeStates = new Map<number, EntityState>();
            for (let k = lo; k < hi; k += 1) {
                mergeStates.set(k, "highlight");
            }
            yield frame(
                mergeStates,
                `Merging runs [${lo}, ${mid}) and [${mid}, ${hi}) from both ends.`,
                3,
            );

            const src = arr.slice();
            let i = lo;
            let j = mid;
            let p = mid - 1;
            let q = hi - 1;
            let outLo = lo;
            let outHi = hi - 1;

            while (i <= p && j <= q) {
                const leftFront = src[i];
                const rightFront = src[j];
                if (leftFront === undefined || rightFront === undefined) {
                    break;
                }
                comparisons += 1;

                if (leftFront <= rightFront) {
                    arr[outLo] = leftFront;
                    moves += 1;
                    yield frame(
                        new Map<number, EntityState>([
                            [outLo, "swapped"],
                            [i, "comparing"],
                            [j, "comparing"],
                        ]),
                        `Front: ${leftFront} ≤ ${rightFront}, so ${leftFront} goes to ${outLo}.`,
                        4,
                    );
                    i += 1;
                } else {
                    arr[outLo] = rightFront;
                    moves += 1;
                    yield frame(
                        new Map<number, EntityState>([
                            [outLo, "swapped"],
                            [i, "comparing"],
                            [j, "comparing"],
                        ]),
                        `Front: ${rightFront} < ${leftFront}, so ${rightFront} goes to ${outLo}.`,
                        4,
                    );
                    j += 1;
                }
                outLo += 1;

                // Fill the back slot too, while both runs still have elements.
                if (i <= p && j <= q && outLo <= outHi) {
                    const leftBack = src[p];
                    const rightBack = src[q];
                    if (leftBack === undefined || rightBack === undefined) {
                        break;
                    }
                    comparisons += 1;

                    if (leftBack > rightBack) {
                        arr[outHi] = leftBack;
                        moves += 1;
                        yield frame(
                            new Map<number, EntityState>([
                                [outHi, "swapped"],
                                [p, "comparing"],
                                [q, "comparing"],
                            ]),
                            `Back: ${leftBack} > ${rightBack}, so ${leftBack} goes to ${outHi}.`,
                            5,
                        );
                        p -= 1;
                    } else {
                        // On a tie the right element must stay later, so it
                        // takes the back slot and stability is preserved.
                        arr[outHi] = rightBack;
                        moves += 1;
                        yield frame(
                            new Map<number, EntityState>([
                                [outHi, "swapped"],
                                [p, "comparing"],
                                [q, "comparing"],
                            ]),
                            `Back: ${rightBack} ≥ ${leftBack}, so ${rightBack} goes to ${outHi}.`,
                            5,
                        );
                        q -= 1;
                    }
                    outHi -= 1;
                }
            }

            while (i <= p) {
                const value = src[i];
                if (value === undefined) {
                    break;
                }
                arr[outLo] = value;
                moves += 1;
                yield frame(
                    new Map<number, EntityState>([[outLo, "sorted"]]),
                    `Copied leftover ${value} to ${outLo}.`,
                    6,
                );
                i += 1;
                outLo += 1;
            }
            while (j <= q) {
                const value = src[j];
                if (value === undefined) {
                    break;
                }
                arr[outLo] = value;
                moves += 1;
                yield frame(
                    new Map<number, EntityState>([[outLo, "sorted"]]),
                    `Copied leftover ${value} to ${outLo}.`,
                    6,
                );
                j += 1;
                outLo += 1;
            }

            nextEnds.push(hi);
        }

        runEnds = nextEnds;
    }

    const doneStates = new Map<number, EntityState>(arr.map((_, index) => [index, "sorted"]));
    yield frame(doneStates, `Array sorted with ${comparisons} comparisons and ${moves} moves.`, 7);
}

/** The Glidesort module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Find the order that is already there. Glidesort keeps ascending stretches, flips descending stretches, and only then merges neighboring runs. Each merge fills the smallest remaining value at the front and the largest at the back, so two positions settle per pass.",
        invariants: [
            "Every run in the run table is nondecreasing before merging starts.",
            "After each merge round, the surviving runs partition the array in order.",
            "The front pointer of each merged run never passes its back pointer.",
        ],
        correctness:
            "Reversing a strictly decreasing run makes it ascending without changing its multiset. Insertion sort finishes each run. A merge is correct because the smallest remaining element is always at one of the two run fronts, and the largest is always at one of the two run backs; writing them to the matching output ends preserves order. Ties at the front favor the left run and ties at the back favor the right run, which keeps equal keys stable.",
        complexityRationale:
            "Run detection is linear. Merging halves the number of runs each round, and each element is moved once per round, for O(n log n) total work over O(log n) rounds. The merge buffer holds n elements and the run table holds O(n) ends, so space is O(n). An input that is already one run needs a single linear scan.",
        uses: [
            "General-purpose stable sorting of partially ordered data",
            "Merging large sorted streams where stability matters",
            "Teaching adaptive sorting and bidirectional merging",
        ],
        references: [
            "Bergdoll, Glidesort: a stable adaptive sort, 2023",
            "Powers, Sorting out sorting: powersort and adaptive mergesort, 2022",
            "Knuth, The Art of Computer Programming, Vol. 3, Section 5.2.4",
        ],
        workedExample:
            "For [9, 4, 4, 7, 1, 12], the first descending run [9, 4] reverses to [4, 9], then [4, 7] and [1, 12] are ascending runs. Insertion sort leaves the runs ordered. Merging [4, 9] with [4, 7] writes 4 to the front and 9 to the back, then 4 and 7 fill the middle, giving [4, 4, 7, 9].",
    },
    id: "glidesort",
    name: "Glidesort",
    category: "sorting",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: [9, 4, 4, 7, 1, 12, 5, 3, 8, 2, 6, 11],
    visualType: "array",
    run,
    pseudocode: [
        "start: copy the array and scan for natural runs",
        "grow a run while nondecreasing, or reverse a strictly decreasing run",
        "insertion-sort each run so it is fully ordered",
        "while more than one run remains: merge the next pair of runs",
        "compare the run fronts; write the smaller value to the front slot",
        "compare the run backs; write the larger value to the back slot (stable on ties)",
        "copy whatever remains of the two runs into the open slots",
        "done: a single sorted run fills the array",
    ],
};

export default module;
