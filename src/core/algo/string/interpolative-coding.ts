/**
 * interpolative-coding.ts - Interpolative coding of a sorted integer list.
 *
 * Interpolative coding (Moffat and Stuiver) exploits the order of a sorted
 * list. The middle value is encoded relative to the current enclosing range
 * using just enough bits for that range; the left and right halves then recurse
 * with tighter bounds. When the values are clustered, the ranges shrink fast
 * and each value costs far fewer than a fixed-width code.
 *
 *   Time:  O(n log(hi - lo))
 *   Space: O(n) for the values and the produced bits
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Number of bits needed to distinguish `range` values.
 *
 * @param range Count of values in the interval.
 * @returns ceil(log2(range)), or zero for a single value.
 */
function bitWidth(range: number): number {
    let width = 0;
    let capacity = 1;
    while (capacity < range) {
        capacity *= 2;
        width += 1;
    }
    return width;
}

/**
 * Build one bar per value.
 *
 * @param values The sorted values.
 * @param states Optional index to state overrides.
 * @returns Bar entities.
 */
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
 * The interpolative coding generator.
 *
 * @param input `{ values, lo, hi }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { values?: number[]; lo?: number; hi?: number } | null) ?? {};
    const raw = Array.isArray(task.values)
        ? task.values.filter((value) => Number.isFinite(value)).map((value) => Math.trunc(value))
        : [];
    const values = raw.slice().sort((a, b) => a - b).slice(0, 32);
    const min = values.length > 0 ? (values[0] as number) : 0;
    const max = values.length > 0 ? (values[values.length - 1] as number) : 0;
    const lo = Math.min(typeof task.lo === "number" ? Math.trunc(task.lo) : min, min);
    const hi = Math.max(typeof task.hi === "number" ? Math.trunc(task.hi) : max, max);

    const bits: number[] = [];
    let step = 0;

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(values, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { lo, hi, bits: bits.length, bitstream: bits.join(""), ...meta },
    });

    yield frame(
        new Map(),
        `Interpolative coding of ${values.length} sorted value(s) inside [${lo}, ${hi}].`,
        0,
    );

    function* encode(
        i: number,
        j: number,
        lower: number,
        upper: number,
    ): Generator<VisualFrame, void, unknown> {
        if (i > j) return;
        const mid = (i + j) >> 1;
        const value = values[mid] as number;

        const sliceStates = new Map<number, EntityState>();
        for (let t = i; t <= j; t += 1) sliceStates.set(t, "highlight");
        yield frame(
            sliceStates,
            `Slice ${i}..${j} lies in [${lower}, ${upper}]; choose middle index ${mid}.`,
            1,
        );

        yield frame(
            new Map<number, EntityState>([[mid, "comparing"]]),
            `Middle value is ${value}.`,
            2,
        );

        const width = bitWidth(upper - lower + 1);
        yield frame(
            new Map<number, EntityState>([[mid, "comparing"]]),
            `The range holds ${upper - lower + 1} values, so ${width} bit(s) encode the offset.`,
            3,
        );

        const code = value - lower;
        for (let b = width - 1; b >= 0; b -= 1) bits.push(Math.floor(code / 2 ** b) % 2);
        const written = bits.slice(bits.length - width).join("");
        yield frame(
            new Map<number, EntityState>([[mid, "sorted"]]),
            `Append offset ${code} as "${written}" (${width} bit(s)).`,
            4,
            { mid, value, width, code },
        );

        if (i < mid) {
            yield frame(
                new Map<number, EntityState>([[mid, "sorted"]]),
                `Recurse on the left slice ${i}..${mid - 1} bounded above by ${value}.`,
                5,
            );
            yield* encode(i, mid - 1, lower, value);
        }
        if (mid < j) {
            yield frame(
                new Map<number, EntityState>([[mid, "sorted"]]),
                `Recurse on the right slice ${mid + 1}..${j} bounded below by ${value}.`,
                6,
            );
            yield* encode(mid + 1, j, value, upper);
        }
    }

    if (values.length > 0) yield* encode(0, values.length - 1, lo, hi);

    const done = new Map<number, EntityState>();
    values.forEach((_value, index) => done.set(index, "sorted"));
    yield frame(
        done,
        `Encoded ${values.length} value(s) into ${bits.length} bit(s): "${bits.join("")}".`,
        7,
        { totalBits: bits.length, values: values.slice() },
    );
}

/** The interpolative coding module. */
const module: AlgorithmModule = {
    id: "interpolative-coding",
    name: "Interpolative Coding",
    category: "string",
    complexity: { time: "O(n log(hi - lo))", space: "O(n)" },
    defaultInput: { values: [2, 3, 5, 8, 13, 21, 34], lo: 0, hi: 40 },
    visualType: "array",
    run,
    pseudocode: [
        "start with the sorted values and the enclosing range",
        "choose the middle index of the current slice",
        "read the value m stored at that index",
        "compute the bit width from the size of the current range",
        "append m minus the lower bound using that many bits",
        "recurse on the left slice with m as the new upper bound",
        "recurse on the right slice with m as the new lower bound",
        "done: the concatenated codes form the bitstream",
    ],
    education: {
        intuition:
            "A sorted list carries a lot of free information: every value has a known number of neighbors below and above it. Interpolative coding spends bits only for the uncertainty that remains. The middle value is coded inside the whole range, then each half is coded inside the narrower range implied by that middle value, so clustered values quickly cost almost nothing.",
        invariants: [
            "Every value in the current slice lies between the current lower and upper bounds, inclusive.",
            "The bit width at a node is exactly the number of bits needed for the current range size.",
            "The left slice is bounded above by the encoded middle value and the right slice below by it.",
        ],
        correctness:
            "The decoder walks the same recursion: it knows the slice bounds, reads the fixed-width offset, and reconstructs the middle value as lower bound plus offset. Because the encoder recurses with bounds that contain every remaining value, each offset fits in its field, and the decoder rebuilds exactly the value the encoder read. Induction on slice size shows the decoded list equals the input list.",
        complexityRationale:
            "Each value is encoded once. Its cost is the bit width of the range at that node, at most log2(hi - lo + 1), so the total is O(n log(hi - lo)). The recursion depth is O(log n) and the bit buffer holds one entry per emitted bit, giving O(n) auxiliary storage apart from the frames.",
        uses: [
            "Compressing inverted indexes and posting lists",
            "Storing sorted document identifiers in search engines",
            "Succinct encodings of monotone integer sequences",
        ],
        references: [
            "Moffat and Stuiver, Binary Interpolative Coding for Effective Index Compression, Information Retrieval 3 (2000)",
            "Moffat and Turpin, Compression and Coding Algorithms, Chapter 4",
        ],
        workedExample:
            "For [2, 3, 5] inside [0, 6], the middle value 3 is coded in 3 bits as 011. The left slice [2] is bounded by [0, 3], so it costs 2 bits as 10, and the right slice [5] bounded by [3, 6] costs 2 bits as 10. Seven bits replace three fixed-width values, and decoding 011, 10, 10 recovers 3, 2, 5.",
    },
};

export default module;
