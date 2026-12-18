/**
 * blitsort.ts - Blitsort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Blitsort is a stable merge sort that avoids a full auxiliary array. It sorts
 * short blocks with insertion sort, then merges adjacent runs. Inside a merge it
 * copies only the smaller run into a buffer and writes the merged result back.
 * A branchless monobound binary search finds whole chunks of the other run that
 * can be moved at once, so ordered stretches are skipped instead of compared
 * element by element. The run width doubles until the array is one sorted run.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) comparisons and moves
 *   Space: O(n) for the buffer (at most the smaller run, <= n/2 elements)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The pair of runs being merged is YELLOW (comparing).
 *   - A pair whose boundary is already ordered is GREEN (sorted) and skipped.
 *   - A merged run is PINK (highlight) and the final array is GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Stable: ties take the left element in a forward merge and the right
 *     element in a backward merge.
 *   - The buffer never exceeds half the merged range.
 *   - Binary-search skipping helps most when the runs are partly ordered.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build the array of bar entities for a frame.
 *
 * @param arr The values to display, in display order.
 * @param states Optional index to state overrides for this frame.
 * @returns Bar entities with neutral positions that the layout engine fills in.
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
 * Insertion sort a[lo..hi).
 *
 * @returns The number of element comparisons performed.
 */
function insertionSort(a: number[], lo: number, hi: number): number {
    let comparisons = 0;
    for (let i = lo + 1; i < hi; i += 1) {
        const value = a[i] as number;
        let j = i - 1;
        while (j >= lo) {
            comparisons += 1;
            if ((a[j] as number) <= value) {
                break;
            }
            a[j + 1] = a[j] as number;
            j -= 1;
        }
        a[j + 1] = value;
    }
    return comparisons;
}

/**
 * First index in the sorted range a[lo..hi) whose value is >= target.
 *
 * Branchless: every iteration halves the remaining range, so the loop always
 * runs exactly ceil(log2(hi - lo)) times.
 */
function monoboundLowerBound(a: number[], lo: number, hi: number, target: number): number {
    let n = hi - lo;
    while (n > 1) {
        const half = n >>> 1;
        if ((a[lo + half - 1] as number) < target) {
            lo += half;
        }
        n -= half;
    }
    return n === 1 && (a[lo] as number) < target ? lo + 1 : lo;
}

/**
 * First index in the sorted range a[lo..hi) whose value is > target.
 *
 * Branchless, with the same fixed iteration count as the lower bound.
 */
function monoboundUpperBound(a: number[], lo: number, hi: number, target: number): number {
    let n = hi - lo;
    while (n > 1) {
        const half = n >>> 1;
        if ((a[lo + half - 1] as number) <= target) {
            lo += half;
        }
        n -= half;
    }
    return n === 1 && (a[lo] as number) <= target ? lo + 1 : lo;
}

interface MergeCost {
    comparisons: number;
    moves: number;
}

/**
 * Stable merge of the adjacent sorted runs a[lo..mid) and a[mid..hi).
 *
 * The smaller run is copied to a buffer; the larger run stays in place. Chunks
 * that are already ordered are located with a monobound binary search and
 * moved in one go.
 */
function blitMerge(a: number[], lo: number, mid: number, hi: number): MergeCost {
    let comparisons = 0;
    let moves = 0;

    if (lo >= mid || mid >= hi || (a[mid - 1] as number) <= (a[mid] as number)) {
        return { comparisons, moves };
    }

    if (mid - lo <= hi - mid) {
        const buf = a.slice(lo, mid);
        let i = 0;
        let j = mid;
        let k = lo;
        while (i < buf.length && j < hi) {
            comparisons += 1;
            const buffered = buf[i] as number;
            const right = a[j] as number;
            if (buffered <= right) {
                a[k] = buffered;
                i += 1;
                k += 1;
                moves += 1;
            } else {
                const stop = monoboundLowerBound(a, j, hi, buffered);
                while (j < stop) {
                    a[k] = a[j] as number;
                    j += 1;
                    k += 1;
                    moves += 1;
                }
            }
        }
        while (i < buf.length) {
            a[k] = buf[i] as number;
            i += 1;
            k += 1;
            moves += 1;
        }
    } else {
        const buf = a.slice(mid, hi);
        let i = mid - 1;
        let j = buf.length - 1;
        let k = hi - 1;
        while (i >= lo && j >= 0) {
            comparisons += 1;
            const buffered = buf[j] as number;
            const left = a[i] as number;
            if (buffered >= left) {
                a[k] = buffered;
                j -= 1;
                k -= 1;
                moves += 1;
            } else {
                const stop = monoboundUpperBound(a, lo, i + 1, buffered);
                for (let p = i; p >= stop; p -= 1) {
                    a[k] = a[p] as number;
                    k -= 1;
                    moves += 1;
                }
                i = stop - 1;
            }
        }
        while (j >= 0) {
            a[k] = buf[j] as number;
            j -= 1;
            k -= 1;
            moves += 1;
        }
    }

    return { comparisons, moves };
}

/** Width of the insertion-sorted blocks and the first merge pass. */
const BLOCK = 8;

/**
 * The Blitsort generator.
 *
 * @param input The array of numbers to sort.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const arr = Array.isArray(input)
        ? [...(input as number[])]
        : [8, 7, 6, 5, 4, 3, 2, 1, 17, 18, 19, 20, 13, 14, 15, 16, 9, 10, 11, 12];
    const n = arr.length;

    let step = 0;
    let comparisons = 0;
    let moves = 0;
    let merges = 0;

    const rangeStates = (
        ranges: Array<[number, number]>,
        state: EntityState,
        extra: Map<number, EntityState> = new Map(),
    ): Map<number, EntityState> => {
        const states = new Map<number, EntityState>(extra);
        for (const [start, end] of ranges) {
            for (let i = start; i < end; i += 1) {
                states.set(i, state);
            }
        }
        return states;
    };

    yield {
        stepNumber: step,
        entities: makeBars(arr),
        edges: [],
        description: "Read the array before Blitsort starts.",
        codeLineNumber: 0,
        layout: "array",
        meta: { comparisons, moves, merges },
    };
    step += 1;

    for (let lo = 0; lo < n; lo += BLOCK) {
        comparisons += insertionSort(arr, lo, Math.min(lo + BLOCK, n));
    }

    {
        const ranges: Array<[number, number]> = [];
        for (let lo = 0; lo < n; lo += BLOCK) {
            ranges.push([lo, Math.min(lo + BLOCK, n)]);
        }
        yield {
            stepNumber: step,
            entities: makeBars(arr, rangeStates(ranges, "highlight")),
            edges: [],
            description: `Insertion sorted blocks of ${BLOCK}; each block is now a stable run.`,
            codeLineNumber: 0,
            layout: "array",
            meta: { comparisons, moves, merges },
        };
        step += 1;
    }

    if (n > BLOCK) {
        let width = BLOCK;
        yield {
            stepNumber: step,
            entities: makeBars(arr),
            edges: [],
            description: `Start merging with run width ${width}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { comparisons, moves, merges, width },
        };
        step += 1;

        while (width < n) {
            yield {
                stepNumber: step,
                entities: makeBars(arr),
                edges: [],
                description: `Pass at width ${width}: merge adjacent runs pairwise.`,
                codeLineNumber: 2,
                layout: "array",
                meta: { comparisons, moves, merges, width },
            };
            step += 1;

            for (let lo = 0; lo < n; lo += 2 * width) {
                const mid = Math.min(lo + width, n);
                const hi = Math.min(lo + 2 * width, n);
                if (mid >= hi) {
                    continue;
                }

                yield {
                    stepNumber: step,
                    entities: makeBars(
                        arr,
                        rangeStates(
                            [
                                [lo, mid],
                                [mid, hi],
                            ],
                            "comparing",
                        ),
                    ),
                    edges: [],
                    description: `Pair [${lo}, ${mid}) with [${mid}, ${hi}).`,
                    codeLineNumber: 3,
                    layout: "array",
                    meta: { comparisons, moves, merges, width },
                };
                step += 1;

                if ((arr[mid - 1] as number) <= (arr[mid] as number)) {
                    yield {
                        stepNumber: step,
                        entities: makeBars(arr, rangeStates([[lo, hi]], "sorted")),
                        edges: [],
                        description: "The boundary is already ordered: skip this pair.",
                        codeLineNumber: 4,
                        layout: "array",
                        meta: { comparisons, moves, merges, width },
                    };
                    step += 1;
                    continue;
                }

                const bufferSize = Math.min(mid - lo, hi - mid);
                yield {
                    stepNumber: step,
                    entities: makeBars(
                        arr,
                        rangeStates(
                            [
                                [lo, mid],
                                [mid, hi],
                            ],
                            "pivot",
                        ),
                    ),
                    edges: [],
                    description: `Buffer the smaller run (${bufferSize} elements) and merge.`,
                    codeLineNumber: 5,
                    layout: "array",
                    meta: { comparisons, moves, merges, width, bufferSize },
                };
                step += 1;

                const cost = blitMerge(arr, lo, mid, hi);
                comparisons += cost.comparisons;
                moves += cost.moves;
                merges += 1;

                yield {
                    stepNumber: step,
                    entities: makeBars(arr, rangeStates([[lo, hi]], "highlight")),
                    edges: [],
                    description: `Merged [${lo}, ${hi}) with ${cost.comparisons} comparisons and ${cost.moves} moves.`,
                    codeLineNumber: 5,
                    layout: "array",
                    meta: { comparisons, moves, merges, width, bufferSize },
                };
                step += 1;
            }

            width *= 2;

            yield {
                stepNumber: step,
                entities: makeBars(arr),
                edges: [],
                description: `Double the run width to ${width}.`,
                codeLineNumber: 6,
                layout: "array",
                meta: { comparisons, moves, merges, width },
            };
            step += 1;
        }
    }

    const finalStates = new Map<number, EntityState>();
    for (let i = 0; i < n; i += 1) {
        finalStates.set(i, "sorted");
    }
    yield {
        stepNumber: step,
        entities: makeBars(arr, finalStates),
        edges: [],
        description: `Done: the whole array is one sorted run after ${merges} merges.`,
        codeLineNumber: 7,
        layout: "array",
        meta: { comparisons, moves, merges, sorted: true },
    };
}

/** The Blitsort module, registered with the engine. */
const module: AlgorithmModule = {
    id: "blitsort",
    name: "Blitsort",
    category: "sorting",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: [8, 7, 6, 5, 4, 3, 2, 1, 17, 18, 19, 20, 13, 14, 15, 16, 9, 10, 11, 12],
    visualType: "array",
    run,
    pseudocode: [
        "read the array and insertion sort blocks of 8",
        "width ← 8",
        "while width < n:",
        "    for each adjacent pair of runs of length width:",
        "        if the boundary is already ordered: skip this pair",
        "        buffer the smaller run and merge with monobound binary search",
        "    width ← 2 × width",
        "done: the whole array is one sorted run",
    ],
    education: {
        intuition:
            "Blitsort is a stable merge sort that avoids a full auxiliary array. It sorts short blocks with insertion sort, then merges adjacent runs; inside a merge it copies only the smaller run into a buffer and writes the merged result back. A branchless monobound binary search finds whole chunks of the other run that can be moved at once, so ordered stretches are skipped instead of compared element by element.",
        invariants: [
            "Before the pass at width w, every run of length w is sorted and stable.",
            "Ties keep their original order: a forward merge takes the left element first, a backward merge takes the right element first.",
            "The buffer never holds more than the smaller of the two runs.",
        ],
        correctness:
            "Insertion sort turns each block into a sorted stable run. The blit merge of two adjacent sorted runs is a stable merge: it copies the smaller run aside and writes back in order, using binary search only to move chunks that are already correctly ordered. Doubling the width until it covers n leaves one sorted stable run.",
        complexityRationale:
            "There are O(log n) merge passes and a merge costs O(n) comparisons and moves, so O(n log n) time. The buffer holds at most the smaller run, at most n/2 elements, so O(n) auxiliary space. Binary-search skipping lowers the comparison count on partly ordered data.",
        uses: [
            "Stable sorting with bounded auxiliary memory",
            "Merging sorted runs that arrive from external storage",
            "Teaching binary-search-assisted merging",
        ],
        references: [
            "Katajainen, Pasanen and Teuhola, Practical In-Place Merging, 1996",
            "Bentley and McIlroy, Engineering a Sort Function, 1993",
        ],
        workedExample:
            "Merge [1, 4, 9] with [2, 3, 10]. The left run is buffered. 1 is written before 2. Comparing 4 with 2, the binary search finds that 2 and 3 are below 4, so both are moved in one chunk, then 4 is written. The rest follow, giving [1, 2, 3, 4, 9, 10].",
    },
};

export default module;
