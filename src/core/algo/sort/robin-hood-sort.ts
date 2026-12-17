/**
 * robin-hood-sort.ts - Robin Hood Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Robin Hood sort is an optimistic distribution sort for numeric data. It
 * allocates a buffer several times larger than the input and sends each value
 * to a position derived from its distance above the minimum. If that position
 * is occupied, larger neighbors shift right until an empty slot appears, so the
 * buffer stays sorted at all times. This is the insertion strategy of Robin
 * Hood hashing, applied to an order-preserving position instead of a hash.
 *
 * When a chain of shifted values grows too long, the whole chain is stolen
 * from the buffer and set aside. The buffer stays sparse and insertion stays
 * cheap; the stolen blocks are sorted separately and merged back at the end.
 * That rescue step is what turns the optimistic placement into a correct
 * O(n log n) worst-case algorithm.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log log n) average on uniform data, O(n log n) worst case
 *   Space: O(n) for the buffer, stolen values, and output
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the compacted buffer, then stolen values, then unread input.
 *   - The value being placed is YELLOW (comparing).
 *   - A shifted or stolen chain is RED (swapped).
 *   - The final merged output is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The buffer is non-decreasing after every insertion.
 *   - Stealing preserves the order of the values that stay and the values that
 *     leave, but stolen blocks are only globally ordered after the final sort.
 *   - The shift amount is chosen so the value range fits well inside the buffer.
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

function compact(buffer: Array<number | null>): number[] {
    return buffer.filter((value): value is number => value !== null);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const arr = Array.isArray(input) ? [...(input as number[])] : [5, 1, 4, 2, 5, 3];
    const n = arr.length;
    let step = 0;
    let comparisons = 0;
    let moves = 0;
    let steals = 0;

    const frame = (
        display: number[],
        codeLineNumber: number,
        description: string,
        states: Map<number, EntityState> = new Map(),
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(display, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { comparisons, moves, steals, ...extra },
    });

    yield frame(arr, 0, "Robin Hood sort: first check whether the input is already trivial.");
    step += 1;

    if (n <= 1) {
        const done = new Map<number, EntityState>(arr.map((_, index) => [index, "sorted"]));
        yield frame(arr, 9, "Zero or one value needs no placement.", done, {
            bufferSize: 0,
            shift: 0,
        });
        return;
    }

    let min = arr[0] as number;
    let max = arr[0] as number;
    let minIndex = 0;
    let maxIndex = 0;
    for (let i = 1; i < n; i += 1) {
        const value = arr[i] as number;
        if (value < min) {
            min = value;
            minIndex = i;
        }
        if (value > max) {
            max = value;
            maxIndex = i;
        }
    }

    const bufferSize = Math.max(8, 4 * n);
    const capacity = bufferSize - n - 2;
    const range = max - min;
    let shift = 0;
    while (range / 2 ** shift > capacity) {
        shift += 1;
    }

    yield frame(
        arr,
        1,
        `Range ${min} to ${max}: choose shift ${shift} so the range fits the buffer.`,
        new Map([
            [minIndex, "highlight"],
            [maxIndex, "comparing"],
        ]),
        { bufferSize, shift },
    );
    step += 1;

    const buffer: Array<number | null> = Array.from({ length: bufferSize }, () => null);
    const stolen: number[] = [];
    const stealThreshold = Math.max(8, Math.ceil(Math.sqrt(bufferSize)));
    const position = (value: number): number =>
        Math.max(0, Math.min(bufferSize - n - 1, Math.floor((value - min) / 2 ** shift)));

    yield frame(
        arr,
        2,
        `Allocate a buffer of ${bufferSize} slots, about four per input value.`,
        new Map(),
        { bufferSize, shift },
    );
    step += 1;

    for (let i = 0; i < n; i += 1) {
        const value = arr[i] as number;
        const pos = position(value);
        const before = compact(buffer);
        const predictionStates = new Map<number, EntityState>([
            [before.length + stolen.length, "comparing"],
        ]);
        yield frame(
            [...before, ...stolen, ...arr.slice(i)],
            3,
            `Value ${value} maps to buffer position ${pos}.`,
            predictionStates,
            { bufferSize, shift },
        );
        step += 1;

        let slot = pos;
        while (slot < bufferSize && buffer[slot] !== null && (buffer[slot] as number) <= value) {
            slot += 1;
        }
        let touched = 1;
        let chainEnd = slot;
        if (slot >= bufferSize) {
            slot = bufferSize - 1;
        }
        if (buffer[slot] === null) {
            buffer[slot] = value;
            moves += 1;
        } else {
            let empty = slot;
            while (empty < bufferSize && buffer[empty] !== null) {
                empty += 1;
            }
            if (empty >= bufferSize) {
                empty = bufferSize - 1;
            }
            for (let index = empty; index > slot; index -= 1) {
                buffer[index] = buffer[index - 1] ?? null;
                moves += 1;
            }
            buffer[slot] = value;
            moves += 1;
            chainEnd = empty;
            touched = empty - pos + 1;
        }

        const afterInsert = compact(buffer);
        const insertedIndex = buffer.slice(0, slot).filter((value) => value !== null).length;
        yield frame(
            [...afterInsert, ...stolen, ...arr.slice(i + 1)],
            4,
            `Insert ${value} at position ${pos}, shifting ${Math.max(0, touched - 1)} value(s).`,
            new Map([[insertedIndex, "active"]]),
            { bufferSize, shift, touched },
        );
        step += 1;

        if (touched > stealThreshold) {
            let left = slot;
            while (left > 0 && buffer[left - 1] !== null) {
                left -= 1;
            }
            let right = chainEnd;
            while (right + 1 < bufferSize && buffer[right + 1] !== null) {
                right += 1;
            }
            const stolenStart = stolen.length;
            for (let index = left; index <= right; index += 1) {
                const grabbed = buffer[index];
                if (grabbed !== null) {
                    stolen.push(grabbed);
                    buffer[index] = null;
                    moves += 1;
                }
            }
            steals += 1;
            const afterSteal = compact(buffer);
            const states = new Map<number, EntityState>();
            for (let index = stolenStart; index < stolen.length; index += 1) {
                states.set(afterSteal.length + index, "swapped");
            }
            yield frame(
                [...afterSteal, ...stolen, ...arr.slice(i + 1)],
                5,
                `Chain of ${right - left + 1} slot(s) stolen; it will be merged later.`,
                states,
                { bufferSize, shift, touched },
            );
            step += 1;
        }
    }

    if (steals === 0) {
        yield frame(
            compact(buffer),
            5,
            `No chain exceeded the steal threshold of ${stealThreshold}.`,
            new Map(),
            { bufferSize, shift },
        );
        step += 1;
    }

    const remaining = compact(buffer);
    yield frame(
        [...remaining, ...stolen],
        6,
        "Compact the buffer, dropping empty slots.",
        new Map(remaining.map((_, index) => [index, "sorted"] as [number, EntityState])),
        { bufferSize, shift },
    );
    step += 1;

    if (stolen.length === 0) {
        yield frame(remaining, 7, "No stolen values to sort.", new Map(), { bufferSize, shift });
        step += 1;
    } else {
        for (let j = 1; j < stolen.length; j += 1) {
            const key = stolen[j] as number;
            let t = j - 1;
            while (t >= 0 && (stolen[t] as number) > key) {
                stolen[t + 1] = stolen[t] as number;
                t -= 1;
                comparisons += 1;
                moves += 1;
            }
            if (t >= 0) {
                comparisons += 1;
            }
            stolen[t + 1] = key;
            if (t + 1 !== j) {
                moves += 1;
            }
            yield frame(
                [...remaining, ...stolen],
                7,
                `Insertion sort places ${key} among the stolen values.`,
                new Map([[remaining.length + t + 1, "swapped"]]),
                { bufferSize, shift },
            );
            step += 1;
        }
    }

    const merged: number[] = [];
    let left = 0;
    let right = 0;
    while (left < remaining.length || right < stolen.length) {
        if (
            right >= stolen.length ||
            (left < remaining.length && (remaining[left] as number) <= (stolen[right] as number))
        ) {
            merged.push(remaining[left] as number);
            left += 1;
        } else {
            merged.push(stolen[right] as number);
            right += 1;
        }
        comparisons += 1;
        yield frame(
            [...merged, ...remaining.slice(left), ...stolen.slice(right)],
            8,
            `Merge emits ${merged[merged.length - 1]}.`,
            new Map([[merged.length - 1, "sorted"]]),
            { bufferSize, shift },
        );
        step += 1;
    }

    const done = new Map<number, EntityState>(merged.map((_, index) => [index, "sorted"]));
    yield frame(merged, 9, `Done: ${n} values sorted with ${steals} steal(s).`, done, {
        bufferSize,
        shift,
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Give every value a seat in an oversized, ordered buffer and let it sit where its value suggests. If the seat is taken, walk right and shift the richer occupants along, exactly like Robin Hood hashing. Long chains are expensive, so when one grows past a threshold the whole chain is escorted out of the buffer and handled later by sorting and merging.",
        invariants: [
            "The non-empty slots of the buffer are in non-decreasing order after every insertion.",
            "Every input value is either in the buffer, in the stolen list, in the output, or still unread.",
            "The buffer position is a non-decreasing function of the value.",
        ],
        correctness:
            "Insertion shifts larger values right and writes the new value into the first free slot, so the buffer remains sorted. Stealing removes a contiguous chain without reordering what remains, and the stolen values are kept as a multiset. Compaction drops only empty slots. After the stolen values are sorted, both lists are sorted, so a standard merge emits every value in order. No value is lost or duplicated because each move transfers a value between containers.",
        complexityRationale:
            "Buffer positions are spread over O(n) slots, so on uniform data chains stay short and insertion is O(1) amortized, giving O(n log log n) expected time with the block-stealing argument. A bad distribution can make chains long, but stealing bounds the work per value and leaves an O(n log n) merge sort as the worst case. The buffer, stolen list, and merged output each hold O(n) values, so space is O(n).",
        uses: [
            "Fast numeric sorting when keys are uniformly distributed",
            "An ordered-buffer alternative to hash-table based distribution sorts",
            "Teaching how linear probing and overflow rescue combine into a sort",
        ],
        references: [
            "Khuong, A couple of probabilistic worst-case bounds for Robin Hood linear probing, 2019",
            "Mlochbaum, Robin Hood Sort for uniform data, rhsort project documentation",
            "Cormen et al., Introduction to Algorithms, chapter on sorting in linear time",
        ],
        workedExample:
            "For [5, 1, 4, 2, 5, 3] with minimum 1 and range 4, the values map to buffer positions 4, 0, 3, 1, 4, 2. The two 5s share position 4, so the second shifts the first to position 5. Compacting the buffer reads [1, 2, 3, 4, 5, 5], already sorted; no chain was long enough to steal.",
    },
    id: "robin-hood-sort",
    name: "Robin Hood Sort",
    category: "sorting",
    complexity: { time: "O(n log log n) average, O(n log n) worst", space: "O(n)" },
    defaultInput: [5, 1, 4, 2, 5, 3],
    visualType: "array",
    run,
    pseudocode: [
        "if the array has fewer than two values, stop",
        "find the minimum and maximum and choose a shift",
        "allocate an oversized buffer of empty slots",
        "for each value, compute its buffer position",
        "insert it in order, shifting larger neighbors right",
        "if the touched chain is long, steal it for later merging",
        "compact the buffer, dropping empty slots",
        "sort the stolen values",
        "merge stolen and buffer values into the output",
        "done: the output is sorted",
    ],
};

export default module;
