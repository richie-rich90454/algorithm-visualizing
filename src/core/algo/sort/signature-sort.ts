/**
 * signature-sort.ts - Signature Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Signature sort is a most-significant-digit radix sort that identifies
 * buckets by a hashed digit signature instead of by the digit value itself.
 * At each level a fixed-size chunk of digits is read from every key, the
 * distinct chunks are collected in a hash table, and keys are filed under
 * their signature. The signatures are then ordered numerically before each
 * bucket is sorted recursively on the next chunk.
 *
 * Hashing keeps the bucket table proportional to the number of distinct
 * chunks rather than to the size of the digit alphabet, which is why the
 * technique shines on sparse keys such as machine words or database ids.
 * This teaching version hashes chunks of two decimal digits; the original
 * packs several digits into each signature.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * d) expected, where d is the number of digit chunks
 *   Space: O(n + d) for the working sequence and the bucket table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The key whose signature is being read is YELLOW (comparing).
 *   - A key already filed in a bucket is PINK (highlight).
 *   - The ordered signature list is PURPLE (pivot) across the sequence.
 *   - A concatenated bucket is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Stable within a bucket because keys are appended in input order.
 *   - Works on any finite integers; values are shifted by the minimum so
 *     negative keys use ordinary nonnegative digits.
 *   - Deterministic: no randomness is used anywhere.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_INPUT: number[] = [170, 45, 75, 90, 802, 24, 2, 66];

/** Build the array of bar entities for a frame. */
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
 * The Signature Sort generator.
 *
 * @param input The array of integers to sort.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const source = Array.isArray(input) ? input : DEFAULT_INPUT;
    const arr: number[] = source
        .filter((value): value is number => typeof value === "number" && Number.isFinite(value))
        .map((value) => Math.trunc(value));

    let step = 0;
    let reads = 0;
    const frames: VisualFrame[] = [];

    const push = (
        values: number[],
        states: Map<number, EntityState>,
        description: string,
        line: number,
        extra: Record<string, number | string>,
    ): void => {
        frames.push({
            stepNumber: step,
            entities: makeBars(values, states),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "array",
            meta: { reads, ...extra },
        });
        step += 1;
    };

    push(
        arr,
        new Map(),
        "Signature sort starts by reading the highest digit chunk of every key.",
        0,
        { chunk: 0 },
    );

    if (arr.length <= 1) {
        push(
            arr,
            new Map(arr.map((_, index) => [index, "sorted"] as [number, EntityState])),
            arr.length === 0 ? "Empty array - nothing to sort." : "A single key is already sorted.",
            5,
            { chunks: 0 },
        );
        yield* frames;
        return;
    }

    let min = arr[0] as number;
    let max = arr[0] as number;
    for (const value of arr) {
        if (value < min) min = value;
        if (value > max) max = value;
    }
    const span = max - min;
    const digits = String(span).length;
    const chunkSize = 2;
    const chunks = Math.ceil(digits / chunkSize);

    /** The decimal digits of the shifted key, most significant first. */
    const padded = (value: number): string => String(value - min).padStart(digits, "0");

    /** The chunk at `chunkIndex`, counted from the most significant end. */
    const chunkAt = (value: number, chunkIndex: number): number => {
        const text = padded(value);
        const end = digits - chunkIndex * chunkSize;
        const start = Math.max(0, end - chunkSize);
        return Number(text.slice(start, end));
    };

    const sortSequence = (sequence: number[], chunkIndex: number): number[] => {
        if (chunkIndex >= chunks || sequence.length <= 1) {
            return [...sequence];
        }
        const buckets = new Map<number, number[]>();
        for (let index = 0; index < sequence.length; index += 1) {
            const value = sequence[index] as number;
            const signature = chunkAt(value, chunkIndex);
            reads += 1;
            push(
                sequence,
                new Map<number, EntityState>([[index, "comparing"]]),
                `Reading signature ${signature} from ${value} at chunk ${chunkIndex}.`,
                1,
                { chunk: chunkIndex, signature },
            );
            const bucket = buckets.get(signature);
            if (bucket) {
                bucket.push(value);
            } else {
                buckets.set(signature, [value]);
            }
            push(
                sequence,
                new Map<number, EntityState>([[index, "highlight"]]),
                `Filing ${value} under signature ${signature}.`,
                2,
                { chunk: chunkIndex, signature, buckets: buckets.size },
            );
        }
        const signatures = [...buckets.keys()].sort((a, b) => a - b);
        push(
            sequence,
            new Map<number, EntityState>(
                sequence.map((_, index) => [index, "pivot"] as [number, EntityState]),
            ),
            `Ordered signatures at chunk ${chunkIndex}: ${signatures.join(", ")}.`,
            3,
            { chunk: chunkIndex, buckets: signatures.length },
        );
        const merged: number[] = [];
        for (const signature of signatures) {
            const bucket = buckets.get(signature);
            if (bucket) {
                merged.push(...sortSequence(bucket, chunkIndex + 1));
            }
        }
        push(
            merged,
            new Map<number, EntityState>(
                merged.map((_, index) => [index, "sorted"] as [number, EntityState]),
            ),
            `Concatenated ${merged.length} key(s) after chunk ${chunkIndex}.`,
            4,
            { chunk: chunkIndex, buckets: signatures.length },
        );
        return merged;
    };

    const sorted = sortSequence(arr, 0);

    push(
        sorted,
        new Map<number, EntityState>(
            sorted.map((_, index) => [index, "sorted"] as [number, EntityState]),
        ),
        `Sorted ${sorted.length} key(s) after ${reads} signature read(s).`,
        5,
        { chunks },
    );

    yield* frames;
}

const module: AlgorithmModule = {
    id: "signature-sort",
    name: "Signature Sort",
    category: "sorting",
    complexity: { time: "O(n·d)", space: "O(n + d)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "array",
    run,
    pseudocode: [
        "start at the highest digit chunk of the keys",
        "for each key: read its digit chunk and hash it to a signature",
        "file the key into the bucket for that signature",
        "order the signatures numerically and recurse into each bucket",
        "concatenate the sorted buckets back into one sequence",
        "done: the sequence is sorted",
    ],
    education: {
        intuition:
            "Signature sort is radix sort with a hash table in front of the buckets. Instead of reserving one slot per possible digit, it gives a short signature to each distinct chunk it actually sees, files keys under that signature, and only then orders the signatures by value. The recursive sort continues on the next chunk of each key.",
        invariants: [
            "Every key in a bucket shares the same signature for the chunks processed so far.",
            "Buckets are concatenated in increasing signature order, so earlier buckets hold smaller prefixes.",
            "Keys with equal signatures keep their relative input order.",
        ],
        correctness:
            "At one level, keys are grouped by an exact prefix chunk. Ordering the groups by signature value puts every key with a smaller prefix before every key with a larger one. Recursing inside each group orders the remaining chunks, so by induction on the chunk index the whole sequence is sorted once the last chunk is consumed.",
        complexityRationale:
            "Each level reads every key once and performs one hash-table lookup and insert, which is O(1) expected per key. With d chunks the expected time is O(n·d). The working sequence and the bucket table hold O(n) entries, and recursion needs O(d) frames, giving O(n + d) space.",
        uses: [
            "Sorting large integer keys on a word RAM",
            "Ordering sparse identifiers such as database keys",
            "String and byte-sequence sorting where the alphabet is uneven",
        ],
        references: [
            "Andersson, Hagerup, Nilsson, and Raman, Sorting in linear time? (STOC 1995; JCSS 1998)",
            "Knuth, The Art of Computer Programming, Vol. 3, Section 5.2 (radix sorting)",
            "Sedgewick and Wayne, Algorithms, Chapter 5 (string sorts)",
        ],
        workedExample:
            "For [170, 45, 75, 90, 802, 24, 2, 66], subtracting the minimum 2 gives keys 168, 43, 73, 88, 800, 22, 0, 64. The top two-digit chunk files 800 alone, then the next level separates the rest, and the last level orders the ties. The final sequence is [2, 24, 45, 66, 75, 90, 170, 802].",
    },
};

export default module;
