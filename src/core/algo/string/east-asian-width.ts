/**
 * east-asian-width.ts - Display width of a string in terminal columns.
 *
 * Terminals are grids of fixed-width cells, so counting code points is wrong:
 * combining marks occupy no cell, East Asian ideographs and fullwidth forms
 * occupy two, and control characters occupy none. This module classifies each
 * code point with the East Asian Width property (a compact range table) plus
 * the combining and control ranges, and sums the widths.
 *
 *   Time:  O(n) for n code points
 *   Space: O(1) beyond the input
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Range {
    from: number;
    to: number;
}

const ZERO_WIDTH: Range[] = [
    { from: 0x0300, to: 0x036f },
    { from: 0x0483, to: 0x0489 },
    { from: 0x0591, to: 0x05bd },
    { from: 0x0610, to: 0x061a },
    { from: 0x064b, to: 0x065f },
    { from: 0x0670, to: 0x0670 },
    { from: 0x06d6, to: 0x06dc },
    { from: 0x0e31, to: 0x0e31 },
    { from: 0x0e34, to: 0x0e3a },
    { from: 0x1ab0, to: 0x1aff },
    { from: 0x1dc0, to: 0x1dff },
    { from: 0x200b, to: 0x200f },
    { from: 0x2028, to: 0x202e },
    { from: 0x20d0, to: 0x20ff },
    { from: 0xfe00, to: 0xfe0f },
    { from: 0xfe20, to: 0xfe2f },
    { from: 0xfeff, to: 0xfeff },
];

const WIDE: Range[] = [
    { from: 0x1100, to: 0x115f },
    { from: 0x2e80, to: 0x303e },
    { from: 0x3041, to: 0x33ff },
    { from: 0x3400, to: 0x4dbf },
    { from: 0x4e00, to: 0x9fff },
    { from: 0xa000, to: 0xa4cf },
    { from: 0xa960, to: 0xa97f },
    { from: 0xac00, to: 0xd7a3 },
    { from: 0xf900, to: 0xfaff },
    { from: 0xfe10, to: 0xfe19 },
    { from: 0xfe30, to: 0xfe6f },
    { from: 0xff00, to: 0xff60 },
    { from: 0xffe0, to: 0xffe6 },
    { from: 0x16fe0, to: 0x16fe4 },
    { from: 0x17000, to: 0x18cd5 },
    { from: 0x1b000, to: 0x1b2fb },
    { from: 0x1f004, to: 0x1f004 },
    { from: 0x1f0cf, to: 0x1f0cf },
    { from: 0x1f18e, to: 0x1f18e },
    { from: 0x1f191, to: 0x1f19a },
    { from: 0x1f200, to: 0x1f251 },
    { from: 0x1f300, to: 0x1f64f },
    { from: 0x1f680, to: 0x1f6ff },
    { from: 0x1f900, to: 0x1f9ff },
    { from: 0x1fa70, to: 0x1faff },
    { from: 0x20000, to: 0x2fffd },
    { from: 0x30000, to: 0x3fffd },
];

function inRanges(code: number, ranges: Range[]): boolean {
    return ranges.some((range) => code >= range.from && code <= range.to);
}

function widthOf(code: number): number {
    if (code < 0x20 || (code >= 0x7f && code <= 0x9f)) return 0;
    if (inRanges(code, ZERO_WIDTH)) return 0;
    if (inRanges(code, WIDE)) return 2;
    return 1;
}

function classify(code: number): string {
    if (code < 0x20 || (code >= 0x7f && code <= 0x9f)) return "control";
    if (inRanges(code, ZERO_WIDTH)) return "combining";
    if (inRanges(code, WIDE)) return "wide";
    return "narrow";
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const cfg = (input as { text?: string } | null) ?? {};
    const text = typeof cfg.text === "string" ? cfg.text.slice(0, 40) : "a\u0301b\u65e5";
    const chars = [...text];
    let total = 0;
    let focus = -1;
    let step = 0;

    const frame = (line: number, description: string, meta: Record<string, number | string> = {}): VisualFrame => {
        const entities: VisualEntity[] = chars.map((ch, index) => {
            const code = ch.codePointAt(0) ?? 0;
            const kind = classify(code);
            const width = widthOf(code);
            return {
                id: `ch-${index}`,
                type: "character" as const,
                label: ch,
                value: ch,
                state: (index === focus ? "active" : index < focus ? "sorted" : "idle") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { index, codePoint: code, kind, width },
            };
        });
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "text",
            meta: { text, total, ...meta },
        };
    };

    yield frame(0, `Measure the display width of "${text}".`);
    step += 1;

    for (let index = 0; index < chars.length; index += 1) {
        focus = index;
        const ch = chars[index] as string;
        const code = ch.codePointAt(0) ?? 0;
        const kind = classify(code);
        const width = widthOf(code);
        yield frame(1, `Read code point U+${code.toString(16).toUpperCase().padStart(4, "0")} "${ch}".`, { codePoint: code });
        step += 1;
        if (kind === "control" || kind === "combining") {
            yield frame(2, kind === "control" ? "A control character takes no column." : "A combining mark takes no column.", { kind });
        } else if (kind === "wide") {
            yield frame(3, "An East Asian wide or fullwidth character takes two columns.", { kind });
        } else {
            yield frame(4, "A narrow character takes one column.", { kind });
        }
        step += 1;
        total += width;
    }

    focus = -1;
    yield frame(5, `Done: "${text}" is ${total} column(s) wide.`, { width: total });
}

const mod: AlgorithmModule = {
    id: "east-asian-width",
    name: "East Asian Display Width",
    category: "string",
    complexity: { time: "O(n)", space: "O(1)" },
    defaultInput: { text: "a\u0301b\u65e5" },
    visualType: "text",
    run,
    pseudocode: [
        "start with a total width of zero",
        "read the next code point",
        "control and combining code points take zero columns",
        "East Asian wide and fullwidth code points take two columns",
        "every other code point takes one column",
        "done: report the total width",
    ],
    education: {
        intuition:
            "A terminal draws text into a grid of cells. Most Latin letters take one cell, but a combining accent shares a cell with its base letter, a CJK ideograph or a fullwidth form needs two, and control codes need none. Summing a width per code point gives the number of cells the string occupies.",
        invariants: [
            "The total is the sum of the widths of the code points read so far.",
            "A combining mark never adds a column of its own.",
            "Wide and fullwidth code points always add exactly two columns.",
        ],
        correctness:
            "The classifier assigns every code point to exactly one of control, combining, wide, or narrow, and the width function returns 0, 0, 2, or 1 respectively. Adding these per code point is exactly the definition of display width used by terminals, so the final total is the number of cells needed. Reading by code point rather than by UTF-16 unit keeps surrogate pairs such as emoji at a single width.",
        complexityRationale:
            "Each code point is classified once, and each classification scans a constant-size range table, so the time is linear in the number of code points. Only the running total is stored.",
        uses: [
            "Aligning tables and boxes in terminal output",
            "Truncating or padding text without splitting wide characters",
            "Implementing wcwidth-style helpers in editors and CLIs",
        ],
        references: [
            "The Unicode Standard, East Asian Width property (UAX #11)",
            "Markus Kuhn, EAST ASIAN WIDTH documentation, 2007",
            "The Unicode Standard, Chapter 2 (general structure)",
        ],
        workedExample:
            "For \"a\u0301b\u65e5\", a is narrow (1), the combining acute takes no column, b is narrow (1), and the ideograph is wide (2), for a total of 4 columns.",
    },
};

export default mod;
