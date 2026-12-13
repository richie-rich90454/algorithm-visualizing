/**
 * pfordelta-compression.ts – PForDelta (Patched Frame of Reference)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * PForDelta compresses a block of non-negative integers by storing a fixed
 * number of low bits for every value. Most values are small, so the bit width
 * b is chosen from a high quantile of the bit lengths rather than from the
 * maximum. Values that need more than b bits become exceptions: their extra
 * high bits are written to a patch list together with their positions, while
 * their low bits stay in the main stream. Decoding reads the low stream and
 * then patches the exceptions back. This keeps decoding branch-free for the
 * common case and is the basis of several inverted-index posting compressors.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) to choose b, encode, and decode a block of n values
 *   Space: O(n) for the low stream plus O(x) for x exceptions
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 shows the original values.
 *   - Row 1 shows the stored low b bits.
 *   - Row 2 shows the patch list (position:high bits).
 *   - Row 3 shows the decoded values.
 *   - Exceptions are RED (error); patched values turn CYAN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Chosen b caps the common case, so most values need no patch.
 *   - Any non-negative integer is representable: large values become patches.
 *   - The block format is self-delimiting once b and the patch list are known.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Number of bits needed to write a non-negative integer. */
function bitLength(value: number): number {
    let remaining = Math.floor(Math.abs(value));
    let length = 0;
    while (remaining > 0) {
        remaining = Math.floor(remaining / 2);
        length += 1;
    }
    return length;
}

interface Block {
    values: number[];
    bitWidth: number;
    lows: number[];
    patches: Array<{ position: number; high: number }>;
    decoded: number[];
}

/** Encode and decode one block, keeping every intermediate result. */
function process(values: number[]): Block {
    const clean = values.map((value) => Math.max(0, Math.floor(value)));
    const lengths = clean.map(bitLength).sort((a, b) => a - b);
    const quantile = lengths.length > 0 ? lengths[Math.floor(0.75 * (lengths.length - 1))] ?? 0 : 0;
    const bitWidth = Math.max(0, quantile);
    const scale = 2 ** bitWidth;

    const lows: number[] = [];
    const patches: Array<{ position: number; high: number }> = [];
    clean.forEach((value, position) => {
        const low = value % scale;
        const high = Math.floor(value / scale);
        lows.push(low);
        if (high > 0) {
            patches.push({ position, high });
        }
    });

    const decoded = lows.map((low) => low);
    for (const patch of patches) {
        decoded[patch.position] = (decoded[patch.position] ?? 0) + patch.high * scale;
    }

    return { values: clean, bitWidth, lows, patches, decoded };
}

/** Build the four-row grid of cells for one frame. */
function makeCells(
    block: Block,
    options: {
        showLows?: boolean;
        markExceptions?: boolean;
        showPatches?: boolean;
        showDecoded?: boolean;
        hot?: number;
    } = {},
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    const push = (row: number, col: number, label: string, value: number | string, state: EntityState): void => {
        cells.push({
            id: `r${row}-c${col}`,
            type: "cell",
            label,
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row, col },
        });
    };

    block.values.forEach((value, col) => {
        const exception = Math.floor(value / 2 ** block.bitWidth) > 0;
        push(
            0,
            col,
            String(value),
            value,
            options.markExceptions && exception ? "error" : col === options.hot ? "comparing" : "idle",
        );
    });
    if (options.showLows) {
        block.lows.forEach((low, col) => push(1, col, String(low), low, "sorted"));
    }
    if (options.showPatches) {
        block.patches.forEach((patch, col) => {
            push(2, col, `${patch.position}:${patch.high}`, patch.high, "path");
        });
    }
    if (options.showDecoded) {
        block.decoded.forEach((value, col) => {
            const original = block.values[col] ?? 0;
            push(3, col, String(value), value, value === original ? "sorted" : "error");
        });
    }
    if (cells.length === 0) {
        push(0, 0, "(empty)", 0, "idle");
    }
    return cells;
}

/** The PForDelta generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { values?: number[] } | null) ?? {};
    const values = task.values ?? [12, 5, 100, 7, 3, 42, 9, 1];
    const block = process(values);

    let stepNumber = 0;
    const frame = (
        description: string,
        line: number,
        cells: VisualEntity[],
        meta: Record<string, string | number | string[] | number[]>,
    ): VisualFrame => ({
        stepNumber: stepNumber++,
        entities: cells,
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta,
    });

    yield frame(
        `Block of ${block.values.length} values: ${block.values.join(", ")}.`,
        0,
        makeCells(block, { hot: 0 }),
        { bitWidth: 0, exceptions: 0, values: block.values },
    );

    yield frame(
        `Bit lengths sorted, then the 75th percentile sets b = ${block.bitWidth}.`,
        1,
        makeCells(block, { markExceptions: true, hot: 0 }),
        { bitWidth: block.bitWidth, exceptions: block.patches.length, values: block.values },
    );

    yield frame(
        `Store the low ${block.bitWidth} bits of every value in the main stream.`,
        2,
        makeCells(block, { showLows: true }),
        { bitWidth: block.bitWidth, exceptions: block.patches.length, lows: block.lows },
    );

    yield frame(
        `${block.patches.length} values exceed b bits and are marked as exceptions.`,
        3,
        makeCells(block, { showLows: true, markExceptions: true }),
        {
            bitWidth: block.bitWidth,
            exceptions: block.patches.length,
            positions: block.patches.map((patch) => patch.position),
        },
    );

    yield frame(
        `Patch list: ${block.patches.map((patch) => `${patch.position}:${patch.high}`).join(", ") || "(empty)"}.`,
        4,
        makeCells(block, { showLows: true, showPatches: true }),
        {
            bitWidth: block.bitWidth,
            exceptions: block.patches.length,
            patches: block.patches.map((patch) => `${patch.position}:${patch.high}`),
        },
    );

    yield frame(
        "Decoding starts by copying the low stream back into each position.",
        5,
        makeCells(block, { showLows: true, showDecoded: true }),
        { bitWidth: block.bitWidth, exceptions: block.patches.length, decoded: block.decoded },
    );

    for (const patch of block.patches) {
        yield frame(
            `Patch position ${patch.position}: add ${patch.high} * 2^${block.bitWidth} to recover ${block.values[patch.position]}.`,
            6,
            makeCells(block, {
                showLows: true,
                showPatches: true,
                showDecoded: true,
                hot: patch.position,
            }),
            {
                bitWidth: block.bitWidth,
                exceptions: block.patches.length,
                position: patch.position,
                high: patch.high,
            },
        );
    }

    const exact = block.decoded.every((value, index) => value === block.values[index]);
    yield frame(
        exact
            ? `Done: decoded block matches the original (${block.decoded.join(", ")}).`
            : "Done: a mismatch remains and the patch list is incomplete.",
        7,
        makeCells(block, { showLows: true, showDecoded: true }),
        {
            bitWidth: block.bitWidth,
            exceptions: block.patches.length,
            decoded: block.decoded,
            exact: exact ? "yes" : "no",
        },
    );
}

/** The PForDelta module, registered with the engine. */
const module: AlgorithmModule = {
    id: "pfordelta-compression",
    name: "PForDelta Compression",
    category: "data-structures",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { values: [12, 5, 100, 7, 3, 42, 9, 1] },
    visualType: "grid",
    run,
    pseudocode: [
        "read block of values and choose a bit width b",
        "sort bit lengths and take a high quantile as b",
        "store the low b bits of every value in the main stream",
        "mark values whose high part is nonzero as exceptions",
        "append each exception's position and high bits to the patch list",
        "decode: read b-bit lows for each position",
        "patch exceptions by adding their high bits back in",
        "done: decoded block equals the original values",
    ],
    education: {
        intuition:
            "Most integers in a posting list are small. Rather than sizing every value for the largest one, PForDelta sizes the block for a high quantile and stores the few oversized values as patches: their low bits stay in place, and their extra high bits go to a side list keyed by position.",
        invariants: [
            "Every value's low b bits are present in the main stream.",
            "The patch list contains exactly the positions whose high part is nonzero.",
            "Decoding a block reproduces the original values exactly.",
        ],
        correctness:
            "For each position, value = low + high * 2^b is an exact decomposition of a non-negative integer. The main stream stores every low, and the patch list stores every nonzero high with its position. Adding each high back at its position therefore reconstructs every value exactly, whether or not it was an exception.",
        complexityRationale:
            "Choosing b sorts n bit lengths, O(n log n) in the worst case, or O(n) with bucket counts since bit lengths are bounded by the word size. Encoding and decoding each touch n lows and at most n patches, so both are linear. Space is one low per value plus one patch per exception.",
        uses: [
            "Inverted-index posting-list compression in search engines",
            "Bitmap and columnar storage blocks that mix small and large integers",
            "Sketch and log buffers where most counters stay small",
        ],
        references: [
            "Zukowski, Heman, Nes, Boncz, Super-Scalar RAM-CPU Cache Compression, ICDE 2006",
            "Lemire and Boytsov, Decoding billions of integers per second through vectorization, 2015",
        ],
        workedExample:
            "Values 12, 5, 100, 7, 3, 42, 9, 1 have bit lengths 4, 3, 7, 3, 2, 6, 4, 1. The 75th percentile is 4, so b = 4. The lows are 12, 5, 4, 7, 3, 10, 9, 1 and the patches are 2:6 and 5:2. Patching gives 4 + 6*16 = 100 and 10 + 2*16 = 42, restoring the block.",
    },
};

export default module;
