/**
 * simple8b.ts – SIMPLE8B Integer Packing
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * SIMPLE8B packs a list of non-negative integers into 64-bit words. Each word
 * carries a 4-bit selector and a 60-bit payload. The selector names one of 16
 * layouts – from 240 implicit zeros down to a single 60-bit value – so a word
 * spends its bits only on the values it actually holds.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Encode / decode: O(values)
 *   Space:           O(values / values-per-word)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 is the input sequence, row 1 the decoded output.
 *   - Row 2 shows each packed word with its selector and layout.
 *   - The values being packed are YELLOW (comparing); written words are GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every word decodes to exactly the values that were packed into it.
 *   - A value must be below 2^60 to fit the widest layout.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface Mode {
    count: number;
    width: number;
}

const MODES: Mode[] = [
    { count: 240, width: 0 },
    { count: 120, width: 0 },
    { count: 60, width: 1 },
    { count: 30, width: 2 },
    { count: 20, width: 3 },
    { count: 15, width: 4 },
    { count: 12, width: 5 },
    { count: 10, width: 6 },
    { count: 8, width: 7 },
    { count: 7, width: 8 },
    { count: 6, width: 10 },
    { count: 5, width: 12 },
    { count: 4, width: 15 },
    { count: 3, width: 20 },
    { count: 2, width: 30 },
    { count: 1, width: 60 },
];

const PAYLOAD_MASK = (1n << 60n) - 1n;

interface PackedWord {
    selector: number;
    word: bigint;
    values: number[];
}

function normalizeValues(input: number[] | undefined): number[] {
    const raw = Array.isArray(input)
        ? input
        : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 100, 200, 300];
    return raw
        .slice(0, 512)
        .map((value) =>
            Number.isFinite(value)
                ? Math.max(0, Math.min(Number.MAX_SAFE_INTEGER, Math.floor(value)))
                : 0,
        );
}

function fits(values: number[], start: number, mode: Mode): boolean {
    if (start + mode.count > values.length) {
        return false;
    }
    const limit = mode.width === 0 ? 0n : (1n << BigInt(mode.width)) - 1n;
    for (let i = 0; i < mode.count; i += 1) {
        if (BigInt(values[start + i] as number) > limit) {
            return false;
        }
    }
    return true;
}

function pack(values: number[], start: number, selector: number): PackedWord {
    const mode = MODES[selector] as Mode;
    const chosen = values.slice(start, start + mode.count);
    let payload = 0n;
    for (let i = 0; i < chosen.length; i += 1) {
        payload |= BigInt(chosen[i] as number) << BigInt(i * mode.width);
    }
    return {
        selector,
        word: (BigInt(selector) << 60n) | (payload & PAYLOAD_MASK),
        values: chosen,
    };
}

function encode(values: number[]): PackedWord[] {
    const words: PackedWord[] = [];
    let start = 0;
    while (start < values.length) {
        let selector = MODES.length - 1;
        for (let candidate = 0; candidate < MODES.length; candidate += 1) {
            if (fits(values, start, MODES[candidate] as Mode)) {
                selector = candidate;
                break;
            }
        }
        words.push(pack(values, start, selector));
        start += (MODES[selector] as Mode).count;
    }
    return words;
}

function hex(word: bigint): string {
    return `0x${word.toString(16)}`;
}

function valueCells(
    values: number[],
    row: number,
    consumed = 0,
    hot: Set<number> = new Set(),
): VisualEntity[] {
    return values.map((value, index) => ({
        id: `v-${row}-${index}`,
        type: "cell" as const,
        label: String(value),
        value,
        state: (hot.has(index)
            ? "comparing"
            : index < consumed
              ? "sorted"
              : "unvisited") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col: index, kind: row === 0 ? "input" : "decoded" },
    }));
}

function wordCells(words: PackedWord[], hot = -1): VisualEntity[] {
    return words.map((entry, index) => {
        const mode = MODES[entry.selector] as Mode;
        return {
            id: `word-${index}`,
            type: "cell" as const,
            label: `s${entry.selector}:${mode.count}×${mode.width}`,
            value: hex(entry.word),
            state: (index === hot ? "comparing" : "sorted") as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                row: 2,
                col: index,
                selector: entry.selector,
                count: mode.count,
                width: mode.width,
            },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { values?: number[] } | null) ?? {};
    const values = normalizeValues(task.values);
    const words = encode(values);
    const decoded = words.flatMap((entry) => entry.values);
    let step = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        entities: VisualEntity[],
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities:
            entities.length > 0
                ? entities
                : [
                      {
                          id: "empty-note",
                          type: "cell" as const,
                          label: "(empty)",
                          value: 0,
                          state: "idle" as EntityState,
                          x: 0,
                          y: 0,
                          width: 0,
                          height: 0,
                          metadata: { row: 0, col: 0 },
                      },
                  ],
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: {
            words: words.map((entry) => hex(entry.word)),
            selectors: words.map((entry) => entry.selector),
            decoded,
            ...extra,
        },
    });

    yield frame("Empty word list; the input cursor sits at position 0.", 0, []);
    step += 1;

    let cursor = 0;
    for (let index = 0; index < words.length; index += 1) {
        const entry = words[index] as PackedWord;
        const mode = MODES[entry.selector] as Mode;
        const hot = new Set(entry.values.map((_, offset) => cursor + offset));
        yield frame(
            `Take the next ${entry.values.length} value${entry.values.length === 1 ? "" : "s"} from the input.`,
            1,
            valueCells(values, 0, cursor, hot),
            { cursor },
        );
        step += 1;
        yield frame(
            `Selector ${entry.selector} is the largest layout that fits: ${mode.count} × ${mode.width} bit${mode.width === 1 ? "" : "s"}.`,
            2,
            valueCells(values, 0, cursor, hot),
            { cursor, selector: entry.selector },
        );
        step += 1;
        yield frame(
            `Pack [${entry.values.join(", ")}] into the 60-bit payload, lowest value in the lowest bits.`,
            3,
            valueCells(values, 0, cursor, hot),
            { cursor, selector: entry.selector, payload: hex(entry.word & PAYLOAD_MASK) },
        );
        step += 1;
        yield frame(
            `Write selector ${entry.selector} in front of the payload to form ${hex(entry.word)}.`,
            4,
            [...valueCells(values, 0, cursor, hot), ...wordCells(words.slice(0, index + 1), index)],
            { cursor, selector: entry.selector },
        );
        step += 1;
        cursor += entry.values.length;
        yield frame(
            `Advance the cursor to ${cursor} of ${values.length}.`,
            5,
            [...valueCells(values, 0, cursor), ...wordCells(words.slice(0, index + 1))],
            { cursor },
        );
        step += 1;
    }

    yield frame(
        `Decode: read each selector, then ${words.length === 1 ? "its" : "its"} count fields of the chosen width.`,
        6,
        [...valueCells(values, 0, values.length), ...valueCells(decoded, 1, decoded.length), ...wordCells(words)],
        { roundTrip: decoded.join(",") === values.join(",") },
    );
    step += 1;

    yield frame(
        `Done: ${values.length} value${values.length === 1 ? "" : "s"} packed into ${words.length} word${words.length === 1 ? "" : "s"} and decoded back exactly.`,
        7,
        [...valueCells(values, 0, values.length), ...valueCells(decoded, 1, decoded.length), ...wordCells(words)],
        { roundTrip: decoded.join(",") === values.join(",") },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Most posting lists are small non-negative integers with bursts of tiny values. SIMPLE8B gives each 64-bit word a 4-bit selector that says how many values it holds and how wide each one is, then spends the other 60 bits on those values. Narrow values pack many per word; a rare huge value gets a whole word.",
        invariants: [
            "Every word decodes to exactly the values packed into it.",
            "The selector's count times its width never exceeds 60.",
            "Concatenating the decoded words reproduces the input sequence.",
        ],
        correctness:
            "The encoder only chooses a layout when all of the next count values fit in its width, and it packs them at fixed offsets. The decoder reads the same selector and extracts the same offsets in the same order, so each word round-trips. The cursor advances by exactly count, so concatenation covers the input once, and the widest layout always accepts one value, so encoding never gets stuck.",
        complexityRationale:
            "Each word consumes at least one value and performs a constant amount of work per packed value, so encoding and decoding are linear. The number of words is at most the number of values and at least values divided by 240, which is the compression range.",
        uses: [
            "Compressed posting lists in search engines",
            "Time-series and column-store integer blocks",
            "Inverted indexes that mix tiny and occasional large ids",
        ],
        references: [
            "Anh and Moffat, \"Index compression using 64-bit words\", Software: Practice and Experience 2010",
            "Lemire and Boytsov, \"Decoding billions of integers per second through vectorization\", Software: Practice and Experience 2015",
        ],
        workedExample:
            "Packing 0 through 15 then 100, 200, 300: selector 5 holds fifteen 4-bit values (0 through 14), and selector 12 holds four 15-bit values (15, 100, 200, 300). Two words decode back to the nineteen inputs.",
    },
    id: "simple8b",
    name: "SIMPLE8B Integer Packing",
    category: "data-structures",
    complexity: { time: "O(values)", space: "O(values / per-word)" },
    defaultInput: {
        values: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 100, 200, 300],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "start with an empty word list and the input cursor at zero",
        "take the next values from the input",
        "choose the widest-count selector that fits them all",
        "pack the chosen values into the 60-bit payload, low bits first",
        "write the 4-bit selector in front of the payload",
        "advance the cursor and repeat until the input is exhausted",
        "decode by reading the selector, then count fields of width bits",
        "done: the words round-trip to the original sequence",
    ],
};

export default module;
