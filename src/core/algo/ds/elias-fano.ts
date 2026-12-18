/**
 * elias-fano.ts – Elias-Fano Succinct Encoding of a Monotone Sequence
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Elias-Fano stores a sorted sequence of n integers from [0, U) in close to
 * n * (2 + log2(U/n)) bits while still supporting random access in O(1) and
 * successor queries in O(log U). Each value x is split at the low-bit boundary
 * l = floor(log2(U/n)):
 *
 *   - the low l bits are packed verbatim, n * l bits total;
 *   - the high part h = x >> l goes into a unary bit vector: the i-th one sits
 *     at position h_i + i, so the gap between consecutive ones encodes h.
 *
 * Because h_i is non-decreasing, the unary vector is monotone and exactly n
 * bits are set. Decoding x_i reads the i-th one (select) and concatenates
 * (position - i) with the stored low bits.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Build:  O(n)
 *   Access: O(1) with select support, O(log U) by scanning the unary vector
 *   Space:  O(n + U/2^l) bits
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 holds the packed low bits.
 *   - Row 1 holds the unary high-bit vector.
 *   - The bits used by the current access are YELLOW (comparing), the
 *     decoded value is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Exactly n bits of the upper vector are set.
 *   - The upper vector is monotone: one positions strictly increase.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface EliasFanoTask {
    values?: number[];
    universe?: number;
    accesses?: number[];
}

/** A built Elias-Fano index for one monotone sequence. */
interface EliasFano {
    n: number;
    universe: number;
    lowWidth: number;
    lowBits: number[];
    upper: number[];
    ones: number[];
}

/**
 * Build the Elias-Fano encoding.
 *
 * @param values Non-decreasing values in [0, universe).
 * @param universe Optional universe size; defaults to max + 1.
 */
function buildEliasFano(values: number[], universe?: number): EliasFano {
    const n = values.length;
    const maxValue = n === 0 ? 0 : (values[n - 1] ?? 0);
    const U = Math.max(universe ?? maxValue + 1, maxValue + 1, 1);
    const lowWidth = n === 0 ? 0 : Math.max(0, Math.floor(Math.log2(U / n)));
    const lowMask = lowWidth >= 31 ? 0x7fffffff : (1 << lowWidth) - 1;

    const lowBits: number[] = [];
    const highs: number[] = [];
    for (const value of values) {
        const low = value & lowMask;
        for (let bit = lowWidth - 1; bit >= 0; bit -= 1) {
            lowBits.push((low >>> bit) & 1);
        }
        highs.push(value >>> lowWidth);
    }

    const upperLength = (highs[n - 1] ?? -1) + n + 1;
    const upper = new Array<number>(Math.max(upperLength, 0)).fill(0);
    for (let i = 0; i < n; i += 1) {
        upper[(highs[i] ?? 0) + i] = 1;
    }

    const ones: number[] = [];
    for (let pos = 0; pos < upper.length; pos += 1) {
        if (upper[pos] === 1) {
            ones.push(pos);
        }
    }

    return { n, universe: U, lowWidth, lowBits, upper, ones };
}

/**
 * Decode the i-th value.
 *
 * @param ef The Elias-Fano index.
 * @param i Which value to decode.
 */
function access(ef: EliasFano, i: number): number {
    const high = (ef.ones[i] ?? 0) - i;
    let low = 0;
    for (let bit = 0; bit < ef.lowWidth; bit += 1) {
        low = (low << 1) | (ef.lowBits[i * ef.lowWidth + bit] ?? 0);
    }
    return (high << ef.lowWidth) | low;
}

/**
 * Build the two bit rows as grid cells.
 *
 * @param ef The Elias-Fano index.
 * @param active Set of `row:col` positions to highlight.
 * @param decoded Optional decoded value shown on the first low-bit cell.
 */
function makeCells(
    ef: EliasFano,
    active: Set<string> = new Set(),
    decoded?: number,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    const push = (row: number, col: number, bit: number): void => {
        const state: EntityState = active.has(`${row}:${col}`) ? "comparing" : "unvisited";
        cells.push({
            id: `ef-${row}-${col}`,
            type: "cell",
            label: String(bit),
            value: bit,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row, col },
        });
    };
    for (let col = 0; col < ef.lowBits.length; col += 1) {
        push(0, col, ef.lowBits[col] ?? 0);
    }
    for (let col = 0; col < ef.upper.length; col += 1) {
        push(1, col, ef.upper[col] ?? 0);
    }
    if (decoded !== undefined && cells[0]) {
        cells[0].label = `${cells[0].label} → ${decoded}`;
        cells[0].state = "sorted";
    }
    return cells;
}

/**
 * The Elias-Fano generator.
 *
 * @param input `{ values, universe?, accesses? }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as EliasFanoTask | null) ?? {};
    const values = [...(task.values ?? [3, 4, 7, 13, 14, 15, 21, 25, 30, 31])]
        .map((value) => (Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0))
        .sort((a, b) => a - b);
    const universe = task.universe ?? 32;
    const accesses = task.accesses ?? [0, 3, 5, 9];

    const ef = buildEliasFano(values, universe);
    let step = 0;

    yield {
        stepNumber: step,
        entities: values.map((value, index) => ({
            id: `value-${index}`,
            type: "cell",
            label: String(value),
            value,
            state: "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: index },
        })),
        edges: [],
        description: `Monotone sequence of ${values.length} values – split at the low-bit boundary.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { n: ef.n, universe: ef.universe },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(ef),
        edges: [],
        description: `l = ${ef.lowWidth} low bits per value; the upper vector has ${ef.ones.length} ones.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { n: ef.n, lowWidth: ef.lowWidth, upperLength: ef.upper.length },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(ef),
        edges: [],
        description: `Packed ${ef.lowBits.length} low bits and set ${ef.ones.length} one bits in the upper vector.`,
        codeLineNumber: 2,
        layout: "grid",
        meta: { n: ef.n, lowBits: ef.lowBits.length, ones: ef.ones.length },
    };
    step += 1;

    const decoded: number[] = [];
    for (const index of accesses) {
        if (index < 0 || index >= ef.n) {
            continue;
        }
        const active = new Set<string>();
        const selectPosition = ef.ones[index] ?? 0;
        active.add(`1:${selectPosition}`);
        for (let bit = 0; bit < ef.lowWidth; bit += 1) {
            active.add(`0:${index * ef.lowWidth + bit}`);
        }
        yield {
            stepNumber: step,
            entities: makeCells(ef, active),
            edges: [],
            description: `Access ${index}: the i-th one sits at upper position ${selectPosition}, so high = ${selectPosition - index}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: {
                index,
                select: selectPosition,
                high: selectPosition - index,
            },
        };
        step += 1;
        const value = access(ef, index);
        decoded.push(value);
        yield {
            stepNumber: step,
            entities: makeCells(ef, active, value),
            edges: [],
            description: `Access ${index}: decode low field ${index} against high ${selectPosition - index} to get ${value}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: {
                index,
                select: selectPosition,
                high: selectPosition - index,
                value,
            },
        };
        step += 1;
    }

    const all: number[] = [];
    for (let i = 0; i < ef.n; i += 1) {
        all.push(access(ef, i));
    }

    yield {
        stepNumber: step,
        entities: makeCells(ef),
        edges: [],
        description: `Round trip decoded [${all.join(", ")}] from the succinct encoding.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: {
            n: ef.n,
            lowWidth: ef.lowWidth,
            upperLength: ef.upper.length,
            decoded: all,
            accesses: decoded,
        },
    };
}

/** The Elias-Fano module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A sorted sequence has structure to exploit: write each value as a high part and a low part. Keep the low parts verbatim, and encode the high parts as the gaps between ones in a unary bit vector. Most of the space disappears because the gaps are small, yet the i-th value is recoverable by reading the i-th one and the matching low bits.",
        invariants: [
            "The upper bit vector contains exactly n ones, one per value.",
            "The i-th one is at position high_i + i, so the ones are strictly increasing.",
            "The low field is exactly l bits per value, with l = floor(log2(U/n)).",
            "Decoding never changes the sequence: access(i) equals the original i-th value.",
        ],
        correctness:
            "Since the values are non-decreasing, the high parts are non-decreasing, so placing the i-th one at high_i + i keeps the vector monotone and lets the i-th one be located by select. Subtracting i from that position recovers high_i exactly, and the low bits are stored in the same index order, so the concatenation of high and low reconstructs x_i bit for bit.",
        complexityRationale:
            "Construction makes one pass over n values, appending l low bits and setting one upper bit each, so it is linear. The upper vector is at most U/2^l + n bits and the low array is n*l bits, giving the stated near-optimal space. With a rank/select directory an access is constant time; scanning the unary vector to the i-th one is O(log U) because the average gap is U/n.",
        uses: [
            "Inverted indexes and posting-list compression",
            "Succinct data structures and wavelet trees over large alphabets",
            "Compressed suffix arrays and FM-indexes",
            "Storing monotone integer sequences such as document ids",
        ],
        references: [
            'P. Elias, "Efficient Storage and Retrieval by Content and Address of Static Files", Journal of the ACM, 1974',
            'R. Fano, "On the Number of Bits Required to Implement an Associative Memory", Computation Structures Group Memo 61, MIT, 1971',
            'G. Ottaviano and R. Venturini, "Partitioned Elias-Fano Indexes", SIGIR, 2014',
        ],
        workedExample:
            "For [3, 4, 7, 13, 14, 15, 21, 25, 30, 31] with U = 32 and n = 10, l = floor(log2(3.2)) = 1. The highs are [1, 2, 3, 6, 7, 7, 10, 12, 15, 15] and the low bits are the parities. The unary vector sets ones at 1, 3, 5, 9, 11, 12, 16, 19, 23, 24. Accessing i = 3 reads the 4th one at 9, so high = 9 - 3 = 6, low = 1, and the value is 13.",
    },
    id: "elias-fano",
    name: "Elias-Fano Encoding",
    category: "data-structures",
    complexity: { time: "O(n) build, O(1) access", space: "O(n + U/2^l) bits" },
    defaultInput: {
        values: [3, 4, 7, 13, 14, 15, 21, 25, 30, 31],
        universe: 32,
        accesses: [0, 3, 5, 9],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "sort the sequence and choose U greater than every value",
        "l ← floor(log2(U / n)) – the number of low bits",
        "for each value x: store x mod 2^l and set the (x >> l) + i-th upper bit",
        "access(i): p ← position of the i-th one in upper; high ← p - i",
        "low ← the i-th low field; return (high << l) or low",
    ],
};

export default module;
