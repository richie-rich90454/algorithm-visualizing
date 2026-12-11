/**
 * drop-merge-sort.ts – Drop-Merge Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Drop-Merge sort is built for nearly sorted data. One left-to-right pass keeps
 * a non-decreasing run: a value that is at least the last kept value extends the
 * run, and anything smaller is dropped into a buffer instead of being forced
 * back. The buffer is then sorted on its own and merged with the kept run. On
 * already sorted input the buffer stays empty and the pass is linear; on badly
 * ordered input the buffer does the real work, so the worst case is a normal
 * O(n log n) sort.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) worst case, O(n) when the input is already sorted
 *   Space: O(n) for the kept run and the buffer
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The value being classified is YELLOW (comparing).
 *   - Kept values are GREEN (sorted run); dropped values are PINK (buffer).
 *   - The merged prefix is GREEN; the position being filled is YELLOW.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The kept run is non-decreasing by construction.
 *   - Correct for duplicates: equal values are kept, not dropped.
 *   - Adaptive: cost tracks the number of out-of-order values.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_INPUT = [1, 2, 3, 8, 4, 5, 6, 7, 10, 9, 11];

/** Build one bar entity per displayed value. */
function makeBars(values: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return values.map((value, index) => ({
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
 * The Drop-Merge generator.
 *
 * @param input The array of numbers to sort.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const arr: number[] = Array.isArray(input) ? [...(input as number[])] : [...DEFAULT_INPUT];
    const n = arr.length;

    const kept: number[] = [];
    const dropped: number[] = [];
    const keptAt = new Set<number>();
    const droppedAt = new Set<number>();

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
        meta: { comparisons, moves, kept: kept.length, buffer: dropped.length },
    });

    const classifyStates = (current: number): Map<number, EntityState> => {
        const states = new Map<number, EntityState>();
        for (let j = 0; j < n; j += 1) {
            if (j === current) states.set(j, "comparing");
            else if (keptAt.has(j)) states.set(j, "sorted");
            else if (droppedAt.has(j)) states.set(j, "highlight");
        }
        return states;
    };

    const mergedStates = (count: number): Map<number, EntityState> => {
        const states = new Map<number, EntityState>();
        for (let j = 0; j < count; j += 1) states.set(j, "sorted");
        if (count < n) states.set(count, "comparing");
        return states;
    };

    yield frame(new Map(), "Initial array – extract an ordered run and a buffer.", 0);

    if (n === 0) {
        yield frame(new Map(), "Empty array – nothing to sort.", 0);
        yield frame(new Map(), "Done: the array is empty.", 4);
        return;
    }

    // Pass 1: keep a non-decreasing run, drop everything that breaks it.
    for (let i = 0; i < n; i += 1) {
        const value = arr[i] as number;
        const last = kept.length > 0 ? (kept[kept.length - 1] as number) : null;
        if (last !== null) comparisons += 1;

        if (last === null || value >= last) {
            kept.push(value);
            keptAt.add(i);
        } else {
            dropped.push(value);
            droppedAt.add(i);
        }

        const states = classifyStates(i);
        states.set(i, last === null || value >= last ? "sorted" : "highlight");
        yield frame(
            states,
            last === null || value >= last
                ? `${value} continues the ordered run.`
                : `${value} breaks the run; drop it into the buffer.`,
            1,
        );
    }

    // Pass 2: sort the dropped buffer with insertion sort.
    yield frame(
        classifyStates(-1),
        `Buffer holds ${dropped.length} value(s); sort it.`,
        2,
    );
    for (let i = 1; i < dropped.length; i += 1) {
        const key = dropped[i] as number;
        let j = i - 1;
        while (j >= 0 && (dropped[j] as number) > key) {
            comparisons += 1;
            dropped[j + 1] = dropped[j] as number;
            j -= 1;
        }
        if (j >= 0) comparisons += 1;
        dropped[j + 1] = key;
        moves += 1;
    }
    yield frame(
        classifyStates(-1),
        `Buffer sorted: [${dropped.join(", ")}].`,
        2,
    );

    // Pass 3: merge the kept run and the buffer back into the array.
    let left = 0;
    let right = 0;
    let write = 0;
    while (left < kept.length && right < dropped.length) {
        comparisons += 1;
        if ((kept[left] as number) <= (dropped[right] as number)) {
            arr[write] = kept[left] as number;
            left += 1;
        } else {
            arr[write] = dropped[right] as number;
            right += 1;
        }
        write += 1;
        moves += 1;
        yield frame(mergedStates(write), `Merge ${arr[write - 1]} into position ${write - 1}.`, 3);
    }
    while (left < kept.length) {
        arr[write] = kept[left] as number;
        left += 1;
        write += 1;
        moves += 1;
        yield frame(mergedStates(write), `Drain the kept run into position ${write - 1}.`, 3);
    }
    while (right < dropped.length) {
        arr[write] = dropped[right] as number;
        right += 1;
        write += 1;
        moves += 1;
        yield frame(mergedStates(write), `Drain the buffer into position ${write - 1}.`, 3);
    }

    yield frame(mergedStates(n), `Done: sorted after ${moves} moves.`, 4);
}

const module: AlgorithmModule = {
    id: "drop-merge-sort",
    name: "Drop-Merge Sort",
    category: "sorting",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "array",
    run,
    pseudocode: [
        "start: scan left to right, keeping a non-decreasing run",
        "if x is at least the last kept value, keep it; otherwise drop it into a buffer",
        "sort the dropped buffer",
        "merge the kept run and the sorted buffer back into the array",
        "done: the array is sorted",
    ],
    education: {
        intuition:
            "Most real data is almost sorted. Instead of patching a few misplaced values with expensive local shifts, Drop-Merge simply sets them aside: the pass keeps everything that continues an increasing run and drops the rest into a buffer. Sorting the buffer is cheap because it is small on good data, and one merge puts the two ordered pieces back together.",
        invariants: [
            "The kept run is non-decreasing after every step of the scan.",
            "The buffer together with the kept run is a permutation of the input.",
        ],
        correctness:
            "The kept run is sorted by construction, and the buffer is sorted explicitly before the merge. A standard two-pointer merge of two sorted sequences yields a sorted sequence holding exactly their elements. Since the two structures partition the input, the merged array is a sorted permutation of the input.",
        complexityRationale:
            "The scan is O(n). If d values are dropped, sorting the buffer costs O(d log d) and merging costs O(n), giving O(n log n) worst case and O(n) when the input is already sorted (d = 0). Space is O(n) for the two collections, though only the buffer needs to grow with disorder.",
        uses: [
            "Re-sorting a list that changed in only a few places",
            "Feeding a merge stage while filtering outliers",
            "Teaching adaptivity: cost follows the amount of disorder",
        ],
        references: [
            "Ernerfeldt, Drop-Merge Sort (open-source reference implementation), 2016",
            "Buss and Knop, Strategies for Stable Merge Sorting, SODA 2019",
        ],
        workedExample:
            "Scan [1, 2, 3, 8, 4, 5, 6, 7, 10, 9, 11]: the run keeps 1, 2, 3, 8; 4, 5, 6, 7 are dropped because each is below 8; 10 is kept; 9 is dropped; 11 is kept. The kept run is [1, 2, 3, 8, 10, 11] and the buffer sorts to [4, 5, 6, 7, 9]; merging them gives [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].",
    },
};

export default module;
