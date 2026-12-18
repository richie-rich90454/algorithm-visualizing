/**
 * external-quicksort.ts - External Quicksort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * External quicksort partitions a file that does not fit in memory. It loads
 * a small buffer of pivot keys from both ends of the file, then streams the
 * remaining records once: records below the pivot set are written to the
 * front, records above it are written to the back, and records inside the
 * pivot range replace a pivot, which is flushed to the correct side. The
 * pivot set ends up in the middle, and the two sides are sorted recursively.
 * Reads are taken from whichever end keeps the write pointers from running
 * into unread records.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) expected, O(n^2) worst case
 *   Space: O(buffer) beyond the file itself
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The pivot buffer's source slots are PINK (pivot).
 *   - The record being read is YELLOW (comparing).
 *   - Slots written on the left turn GREEN (sorted); slots written on the
 *     right are PINK (highlight).
 *   - Unread records stay BLUE (active).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - One sequential pass over the file per partition, with random-access
 *     writes to the two ends.
 *   - In place on the file: only the buffer lives in memory.
 *   - Stable only if the merge of equal records is handled separately; this
 *     version is not stable.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface ExternalQuickInput {
    values?: number[];
    bufferSize?: number;
}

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

/** Reference implementation used by the tests. */
export function externalQuickValues(values: number[], bufferSize = 4): number[] {
    const a = [...values];
    const capacity = Math.max(2, Math.floor(bufferSize));
    const stack: Array<[number, number]> = [[0, a.length]];
    while (stack.length > 0) {
        const [lo, hi] = stack.pop() as [number, number];
        if (hi - lo <= 1) continue;
        let left = lo;
        let right = hi - 1;
        const half = Math.max(1, Math.min(Math.floor(capacity / 2), Math.floor((hi - lo) / 2)));
        const buffer: number[] = [];
        for (let i = 0; i < half; i += 1) buffer.push(a[lo + i] as number);
        for (let i = 0; i < half; i += 1) buffer.push(a[hi - half + i] as number);
        buffer.sort((x, y) => x - y);
        let readLeft = lo + half;
        let readRight = hi - half - 1;
        while (readLeft <= readRight) {
            let fromLeft: boolean;
            if (readLeft - left === 0) fromLeft = true;
            else if (right - readRight === 0) fromLeft = false;
            else fromLeft = left - lo <= hi - 1 - right;
            const x = fromLeft ? (a[readLeft++] as number) : (a[readRight--] as number);
            const smallest = buffer[0] as number;
            const largest = buffer[buffer.length - 1] as number;
            if (x < smallest) {
                a[left++] = x;
            } else if (x > largest) {
                a[right--] = x;
            } else {
                const canLeft = readLeft - left > 0;
                const canRight = right - readRight > 0;
                const writeLeft = canLeft && (!canRight || x - smallest <= largest - x);
                if (writeLeft) {
                    a[left++] = smallest;
                    buffer[0] = x;
                } else {
                    a[right--] = largest;
                    buffer[buffer.length - 1] = x;
                }
                buffer.sort((p, q) => p - q);
            }
        }
        const middleStart = left;
        for (const v of buffer) a[left++] = v;
        stack.push([lo, middleStart], [left, hi]);
    }
    return a;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ExternalQuickInput | null) ?? {};
    const arr = Array.isArray(task.values)
        ? [...task.values]
        : [9, 4, 12, 1, 7, 15, 3, 11, 6, 14, 2, 10];
    const capacity =
        typeof task.bufferSize === "number" ? Math.max(2, Math.floor(task.bufferSize)) : 4;
    let step = 0;
    let reads = 0;
    let writes = 0;
    let partitions = 0;

    const emit = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeBars(arr, states),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: { reads, writes, partitions, ...meta },
        };
        step += 1;
        return frame;
    };

    yield emit(
        new Map(),
        `External quicksort opens ${arr.length} record(s) with a ${capacity}-slot buffer.`,
        0,
    );

    const stack: Array<[number, number]> = [[0, arr.length]];
    while (stack.length > 0) {
        const [lo, hi] = stack.pop() as [number, number];
        if (hi - lo <= 1) continue;
        partitions += 1;
        let left = lo;
        let right = hi - 1;
        const half = Math.max(1, Math.min(Math.floor(capacity / 2), Math.floor((hi - lo) / 2)));
        const buffer: number[] = [];
        for (let i = 0; i < half; i += 1) buffer.push(arr[lo + i] as number);
        for (let i = 0; i < half; i += 1) buffer.push(arr[hi - half + i] as number);
        buffer.sort((x, y) => x - y);
        let readLeft = lo + half;
        let readRight = hi - half - 1;

        const loadStates = new Map<number, EntityState>();
        for (let i = 0; i < half; i += 1) {
            loadStates.set(lo + i, "pivot");
            loadStates.set(hi - half + i, "pivot");
        }
        for (let i = readLeft; i <= readRight; i += 1) loadStates.set(i, "active");
        yield emit(
            loadStates,
            `Partition [${lo}, ${hi}): buffer holds ${buffer.join(", ")}; ${readLeft <= readRight ? "streaming the middle" : "nothing left to stream"}.`,
            1,
            { partitionStart: lo, partitionEnd: hi, buffer: buffer.join(" ") },
        );

        while (readLeft <= readRight) {
            let fromLeft: boolean;
            if (readLeft - left === 0) fromLeft = true;
            else if (right - readRight === 0) fromLeft = false;
            else fromLeft = left - lo <= hi - 1 - right;
            const readIndex = fromLeft ? readLeft : readRight;
            const x = fromLeft ? (arr[readLeft++] as number) : (arr[readRight--] as number);
            reads += 1;

            const readStates = new Map<number, EntityState>();
            for (let i = lo; i < left; i += 1) readStates.set(i, "sorted");
            for (let i = right + 1; i < hi; i += 1) readStates.set(i, "highlight");
            for (let i = readLeft; i <= readRight; i += 1) readStates.set(i, "active");
            readStates.set(readIndex, "comparing");
            yield emit(
                readStates,
                `Read ${x} from index ${readIndex}; buffer is ${buffer.join(", ")}.`,
                2,
                { readIndex, value: x, buffer: buffer.join(" ") },
            );

            const smallest = buffer[0] as number;
            const largest = buffer[buffer.length - 1] as number;
            let written = -1;
            let line = 5;
            if (x < smallest) {
                written = left;
                arr[left++] = x;
                line = 3;
            } else if (x > largest) {
                written = right;
                arr[right--] = x;
                line = 4;
            } else {
                const canLeft = readLeft - left > 0;
                const canRight = right - readRight > 0;
                const writeLeft = canLeft && (!canRight || x - smallest <= largest - x);
                if (writeLeft) {
                    written = left;
                    arr[left++] = smallest;
                    buffer[0] = x;
                } else {
                    written = right;
                    arr[right--] = largest;
                    buffer[buffer.length - 1] = x;
                }
                buffer.sort((p, q) => p - q);
            }
            writes += 1;

            const writeStates = new Map<number, EntityState>();
            for (let i = lo; i < left; i += 1) writeStates.set(i, "sorted");
            for (let i = right + 1; i < hi; i += 1) writeStates.set(i, "highlight");
            for (let i = readLeft; i <= readRight; i += 1) writeStates.set(i, "active");
            writeStates.set(written, "swapped");
            yield emit(
                writeStates,
                line === 3
                    ? `${x} is below the pivot set; written to the left end at ${written}.`
                    : line === 4
                      ? `${x} is above the pivot set; written to the right end at ${written}.`
                      : `${x} fell inside the pivot range; flushed ${arr[written]} and kept ${x}.`,
                line,
                { writtenIndex: written, buffer: buffer.join(" ") },
            );
        }

        const middleStart = left;
        for (const v of buffer) arr[left++] = v;
        const middleStates = new Map<number, EntityState>();
        for (let i = lo; i < middleStart; i += 1) middleStates.set(i, "sorted");
        for (let i = middleStart; i < left; i += 1) middleStates.set(i, "pivot");
        for (let i = left; i < hi; i += 1) middleStates.set(i, "highlight");
        yield emit(
            middleStates,
            `Wrote the pivot set into the middle [${middleStart}, ${left}).`,
            6,
            { middleStart, middleEnd: left, buffer: buffer.join(" ") },
        );

        stack.push([lo, middleStart], [left, hi]);
        yield emit(middleStates, `Recursing on [${lo}, ${middleStart}) and [${left}, ${hi}).`, 7, {
            partitionStart: lo,
            partitionEnd: hi,
        });
    }

    const done = new Map<number, EntityState>();
    for (let i = 0; i < arr.length; i += 1) done.set(i, "sorted");
    yield emit(done, `Sorted ${arr.length} record(s) in ${partitions} partition(s).`, 8, {
        sorted: true,
        result: arr.join(" "),
    });
}

const module: AlgorithmModule = {
    id: "external-quicksort",
    name: "External Quicksort",
    category: "sorting",
    complexity: { time: "O(n log n) expected", space: "O(buffer)" },
    defaultInput: { values: [9, 4, 12, 1, 7, 15, 3, 11, 6, 14, 2, 10], bufferSize: 4 },
    visualType: "array",
    run,
    pseudocode: [
        "start with the whole array on external storage",
        "load half a buffer from each end and sort it as the pivot set",
        "while unread elements remain, read the next one",
        "if it is below the pivot set, write it to the left",
        "if it is above the pivot set, write it to the right",
        "otherwise swap it into the pivot set and write out a pivot",
        "when the input is exhausted, write the pivot set into the middle",
        "recurse on both sides of the partition",
        "done: every partition has at most one element",
    ],
    education: {
        intuition:
            "Quicksort's partition is a streaming operation: every record is compared once against a pivot and pushed to one side. External quicksort keeps that idea but holds a whole sorted set of pivots in a small buffer, so each record is classified as low, high, or in-between without ever loading the file. Records in between displace a boundary pivot, which is flushed to the side it belongs on. The file acts as its own scratch space because the buffer's source slots are free.",
        invariants: [
            "Every record written to the left is smaller than every pivot still in the buffer.",
            "Every record written to the right is larger than every pivot still in the buffer.",
            "The write pointers never pass the unread region; the buffer always occupies the gap.",
        ],
        correctness:
            "When a record is below the smallest pivot it is written to the left, and the smallest pivot never decreases, so left records stay below all pivots. Symmetrically, right records stay above all pivots. A record inside the pivot range replaces a boundary pivot, preserving the range. When the stream is exhausted, the free gap is exactly buffer-sized and receives the sorted pivots, so the file is split into a low part, a sorted middle, and a high part. Recursing on the two parts finishes the file.",
        complexityRationale:
            "Each partition reads and writes every record in its range once, which is O(m) for a range of m records. With a pivot set sampled from the range, the expected split is balanced, giving O(n log n) expected work over all levels. A pathological pivot set can leave one side almost as large as the parent, giving O(n^2) worst case. Only the buffer of size B is kept in memory, so the extra space is O(B).",
        uses: [
            "Sorting files larger than memory with only a small buffer",
            "Database systems that sort on disk with bounded random-access memory",
            "Teaching how quicksort's partition adapts to external memory",
        ],
        references: [
            "NIST Dictionary of Algorithms and Data Structures, external quicksort",
            "Knuth, The Art of Computer Programming, Vol. 3, Section 5.4 (external sorting)",
            "CLRS, Introduction to Algorithms, Chapter 7 (quicksort)",
        ],
        workedExample:
            "With buffer size 4 and [9, 4, 12, 1, 7, 15, 3, 11, 6, 14, 2, 10], the buffer starts as the sorted pair [9, 10] from the ends, grows to four pivots as records are read, and writes 4, 1, 2 to the left and 12, 15, 14 to the right. The pivots land in the middle and the two sides are partitioned again with the same buffer.",
    },
};

export default module;
