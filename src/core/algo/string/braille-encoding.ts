/**
 * braille-encoding.ts - English Grade 1 Braille Encoding.
 *
 * A Braille cell is six dots in a 2 by 3 grid. Letters use fixed dot
 * patterns; a capital sign marks the next cell as uppercase, and a number
 * sign turns the next run of letters a through j into the digits 1 to 9 and
 * 0. Grade 1 (uncontracted) Braille is a direct cell-by-cell transcription,
 * which makes it a clean example of an encoding with modal state.
 *
 *   Time:  O(n) for n characters
 *   Space: O(n) for the cell sequence
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

/** Dot numbers use the layout 1 4 / 2 5 / 3 6. */
const DOT_BIT: Record<number, number> = { 1: 0x01, 2: 0x02, 3: 0x04, 4: 0x08, 5: 0x10, 6: 0x20 };

const LETTER_DOTS: Record<string, number[]> = {
    a: [1], b: [1, 2], c: [1, 4], d: [1, 4, 5], e: [1, 5],
    f: [1, 2, 4], g: [1, 2, 4, 5], h: [1, 2, 5], i: [2, 4], j: [2, 4, 5],
    k: [1, 3], l: [1, 2, 3], m: [1, 3, 4], n: [1, 3, 4, 5], o: [1, 3, 5],
    p: [1, 2, 3, 4], q: [1, 2, 3, 4, 5], r: [1, 2, 3, 5], s: [2, 3, 4], t: [2, 3, 4, 5],
    u: [1, 3, 6], v: [1, 2, 3, 6], w: [2, 4, 5, 6], x: [1, 3, 4, 6], y: [1, 3, 4, 5, 6], z: [1, 3, 5, 6],
};

const PUNCTUATION_DOTS: Record<string, number[]> = {
    ",": [2],
    ".": [2, 5, 6],
    "?": [2, 3, 6],
    "!": [2, 3, 5],
    ";": [2, 3],
    ":": [2, 5],
    "'": [3],
    "-": [3, 6],
};

const CAPITAL_DOTS = [6];
const NUMBER_DOTS = [3, 4, 5, 6];
const DIGIT_LETTER = ["j", "a", "b", "c", "d", "e", "f", "g", "h", "i"];

function mask(dots: number[]): number {
    return dots.reduce((bits, dot) => bits | (DOT_BIT[dot] ?? 0), 0);
}

function cell(dots: number[]): string {
    return String.fromCodePoint(0x2800 + mask(dots));
}

const LETTER_CELL = new Map(Object.entries(LETTER_DOTS).map(([letter, dots]) => [letter, cell(dots)]));

interface EmitResult {
    output: string;
    cells: number;
    dots: number;
}

function* encodeSteps(text: string): Generator<{ codeLine: number; description: string; output: string; cells: number; dots: number; appended: number }, EmitResult, void> {
    let output = "";
    let cells = 0;
    let dots = 0;

    const push = (dotsList: number[]): string => {
        const glyph = dotsList.length === 0 ? " " : cell(dotsList);
        output += glyph;
        if (dotsList.length > 0) {
            cells += 1;
            dots += dotsList.length;
        }
        return glyph;
    };

    let i = 0;
    while (i < text.length) {
        const ch = text[i] as string;
        const lower = ch.toLowerCase();
        if (/[A-Za-z]/.test(ch)) {
            if (ch !== lower) {
                const glyph = push(CAPITAL_DOTS);
                yield {
                    codeLine: 1,
                    description: `"${ch}" is uppercase: emit the capital sign ${glyph} first.`,
                    output,
                    cells,
                    dots,
                    appended: 1,
                };
            }
            const dotsList = LETTER_DOTS[lower] as number[];
            const before = output.length;
            const glyph = push(dotsList);
            yield {
                codeLine: 0,
                description: `"${lower}" -> ${glyph} (dots ${dotsList.join(", ")}).`,
                output,
                cells,
                dots,
                appended: output.length - before,
            };
            i += 1;
            continue;
        }
        if (ch >= "0" && ch <= "9") {
            const run: string[] = [];
            while (i < text.length && (text[i] as string) >= "0" && (text[i] as string) <= "9") {
                run.push(text[i] as string);
                i += 1;
            }
            const sign = push(NUMBER_DOTS);
            yield {
                codeLine: 2,
                description: `Digit run "${run.join("")}": emit one number sign ${sign}.`,
                output,
                cells,
                dots,
                appended: 1,
            };
            for (const digit of run) {
                const letter = DIGIT_LETTER[Number(digit)] as string;
                const dotsList = LETTER_DOTS[letter] as number[];
                const glyph = push(dotsList);
                yield {
                    codeLine: 2,
                    description: `Digit ${digit} uses "${letter}" -> ${glyph}.`,
                    output,
                    cells,
                    dots,
                    appended: 1,
                };
            }
            continue;
        }
        if (ch === " ") {
            const glyph = push([]);
            yield {
                codeLine: 3,
                description: `Space -> blank cell "${glyph}".`,
                output,
                cells,
                dots,
                appended: 1,
            };
            i += 1;
            continue;
        }
        const punctuation = PUNCTUATION_DOTS[ch];
        if (punctuation !== undefined) {
            const glyph = push(punctuation);
            yield {
                codeLine: 3,
                description: `Punctuation "${ch}" -> ${glyph} (dots ${punctuation.join(", ")}).`,
                output,
                cells,
                dots,
                appended: 1,
            };
            i += 1;
            continue;
        }
        i += 1;
    }

    yield {
        codeLine: 4,
        description: `Append complete: ${cells} cells, ${dots} dots total.`,
        output,
        cells,
        dots,
        appended: 0,
    };
    return { output, cells, dots };
}

function makeText(text: string, highlight = 0): VisualEntity[] {
    const states = new Map<number, EntityState>();
    for (let i = 0; i < text.length; i += 1) {
        states.set(i, i >= text.length - highlight ? "comparing" : "sorted");
    }
    return makeCharacters(text).map((entity) => {
        const index = Number(entity.metadata["index"]);
        return { ...entity, state: states.get(index) ?? "idle" };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : "Hello, World 2026!";
    const steps = encodeSteps(text);
    let result: EmitResult | undefined;
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCharacters(text).map((entity) => ({ ...entity, state: "idle" as const })),
        edges: [],
        description: `Encode "${text}" as English Grade 1 Braille.`,
        codeLineNumber: 0,
        layout: "text",
        meta: { cells: 0, dots: 0 },
    };
    step += 1;

    for (;;) {
        const next = steps.next();
        if (next.done) {
            result = next.value;
            break;
        }
        const snapshot = next.value;
        yield {
            stepNumber: step,
            entities: makeText(snapshot.output, snapshot.appended),
            edges: [],
            description: snapshot.description,
            codeLineNumber: snapshot.codeLine,
            layout: "text",
            meta: { cells: snapshot.cells, dots: snapshot.dots },
        };
        step += 1;
    }

    const output = result?.output ?? "";
    yield {
        stepNumber: step,
        entities: makeText(output, output.length).map((entity) => ({
            ...entity,
            state: "sorted" as const,
        })),
        edges: [],
        description: `Done: ${text.length} characters became ${result?.cells ?? 0} Braille cells.`,
        codeLineNumber: 5,
        layout: "text",
        meta: { cells: result?.cells ?? 0, dots: result?.dots ?? 0, output },
    };
}

const module: AlgorithmModule = {
    id: "braille-encoding",
    name: "Braille Encoding",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { text: "Hello, World 2026!" },
    visualType: "text",
    run,
    pseudocode: [
        "for each character, look up its Braille cell (letters a-z)",
        "if it is an uppercase letter, emit the capital sign first",
        "if it is a digit, emit the number sign once per digit run, then map 1-9,0 to a-j",
        "punctuation and space use their own cells",
        "append every emitted cell to the output",
        "done: report the cell sequence and the number of cells",
    ],
    education: {
        intuition:
            "Braille writes text with a six-dot cell. Most letters are one fixed cell, but some information is modal: a capital sign changes the next letter, and a number sign turns the next letters into digits. Encoding is therefore a small state machine that emits indicator cells before the cells they modify.",
        invariants: [
            "Every output cell is one of the 64 patterns in the Braille block U+2800 to U+283F.",
            "A capital sign is immediately followed by the cell of its letter.",
            "A number sign is emitted once per digit run and covers the letters a through j that follow.",
        ],
        correctness:
            "Each character is classified once: a letter maps through the fixed table, a digit maps to its a-j counterpart after the number sign, and punctuation maps through its own table. The indicators are exactly the ones Grade 1 Braille defines, and a decoder that reads them in order reconstructs the original characters. Because the tables are one-to-one on the supported set, the encoding is lossless there.",
        complexityRationale:
            "Each input character is visited once and appends a constant number of cells. Digit runs are scanned once as a whole. The output grows by at most two cells per input character, so time and space are both O(n).",
        uses: [
            "Producing Grade 1 Braille for refreshable displays",
            "Teaching the indicator model behind Braille literacy",
            "Accessibility tooling that converts plain text to tactile output",
        ],
        references: [
            "The Braille Authority of North America, English Braille, American Edition",
            "Unicode Consortium, The Unicode Standard, Braille Patterns block U+2800 to U+283F",
        ],
        workedExample:
            'For "Hi 2" the cells are capital sign, h, i, space, number sign, b. The h is dots 1,2,5 and the b is dots 1,2, which the number sign reads as the digit 2.',
    },
};

export default module;
