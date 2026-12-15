/**
 * pigpen-cipher.ts – Pigpen (Masonic) Cipher
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Pigpen replaces each letter with the piece of a grid that surrounds it. Two
 * grids are used: a tic-tac-toe board for A–I and a diagonal cross for J–R.
 * A second pass over the same grids, marked with a dot, covers S–Z. Because
 * every letter is a distinct region of a fixed drawing, the cipher is a simple
 * substitution that needs no key, and the dot doubles the alphabet.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n characters
 *   Space: O(n) for the ciphertext
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Encoding shows plaintext on the left and the symbols on the right.
 *   - Decoding shows the symbols on the left and recovered text on the right.
 *   - The current letter or symbol is YELLOW (comparing).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The mapping is a bijection between A–Z and the 26 chosen symbols.
 *   - Non-letters pass through unchanged.
 *   - The dotted symbols are the undotted ones with a dot appended.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

/**
 * The teaching version of the pigpen alphabet. The first nine symbols are the
 * tic-tac-toe junctions, the next nine are the regions of the diagonal cross,
 * and the final eight are the tic-tac-toe junctions with a dot.
 */
const ALPHABET: Array<[string, string]> = [
    ["A", "┌"],
    ["B", "┬"],
    ["C", "┐"],
    ["D", "├"],
    ["E", "┼"],
    ["F", "┤"],
    ["G", "└"],
    ["H", "┴"],
    ["I", "┘"],
    ["J", "◤"],
    ["K", "△"],
    ["L", "◥"],
    ["M", "◁"],
    ["N", "◇"],
    ["O", "▷"],
    ["P", "◣"],
    ["Q", "▽"],
    ["R", "◢"],
    ["S", "┌·"],
    ["T", "┬·"],
    ["U", "┐·"],
    ["V", "├·"],
    ["W", "┼·"],
    ["X", "┤·"],
    ["Y", "└·"],
    ["Z", "┴·"],
];

const LETTER_TO_SYMBOL = new Map(ALPHABET);
const SYMBOL_TO_LETTER = new Map(ALPHABET.map(([letter, symbol]) => [symbol, letter]));

/**
 * Build the character entities for the source and the result.
 *
 * @param left Text shown before the arrow.
 * @param right Text shown after the arrow.
 * @param activeChar Index in the left text to highlight, or -1.
 */
function view(left: string, right: string, activeChar = -1): VisualEntity[] {
    const display = `${left} => ${right}`;
    return makeCharacters(display).map((char) => {
        const index = Number(char.metadata["index"]);
        let state: EntityState = "idle";
        if (index < left.length) {
            state = index === activeChar ? "comparing" : "sorted";
        } else if (index > left.length + 3) {
            state = "sorted";
        }
        return { ...char, state };
    });
}

/**
 * The pigpen encoder and decoder generator.
 *
 * @param input `{ text }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : "HELLO WORLD";

    let step = 0;
    let ciphertext = "";
    const symbols: string[] = [];

    yield {
        stepNumber: step,
        entities: view(text, ciphertext),
        edges: [],
        description: `Substitute each letter of "${text}" with its pigpen region.`,
        codeLineNumber: 0,
        layout: "text",
        meta: { text, ciphertext },
    };
    step += 1;

    for (let i = 0; i < text.length; i += 1) {
        const char = text[i] as string;
        const letter = char.toUpperCase();
        const symbol = LETTER_TO_SYMBOL.get(letter);

        yield {
            stepNumber: step,
            entities: view(text, ciphertext, i),
            edges: [],
            description: symbol
                ? `"${char}" sits in one cell of the ${letter <= "I" ? "tic-tac-toe" : letter <= "R" ? "diagonal-cross" : "dotted tic-tac-toe"} grid.`
                : `"${char}" is not a letter, so it passes through.`,
            codeLineNumber: 1,
            layout: "text",
            meta: { char, letter, symbol: symbol ?? char },
        };
        step += 1;

        if (!symbol) {
            ciphertext += char;
            continue;
        }

        yield {
            stepNumber: step,
            entities: view(text, ciphertext, i),
            edges: [],
            description: `Draw the walls of that cell: ${symbol}.`,
            codeLineNumber: 2,
            layout: "text",
            meta: { char, letter, symbol },
        };
        step += 1;

        ciphertext += symbol;
        symbols.push(symbol);
        yield {
            stepNumber: step,
            entities: view(text, ciphertext, i),
            edges: [],
            description: `Append ${symbol}; the ciphertext has ${symbols.length} symbol(s).`,
            codeLineNumber: 3,
            layout: "text",
            meta: { char, letter, symbol, ciphertext },
        };
        step += 1;
    }

    let decoded = "";
    let decodeOffset = 0;
    while (decodeOffset < ciphertext.length) {
        const two = ciphertext.slice(decodeOffset, decodeOffset + 2);
        const one = ciphertext.slice(decodeOffset, decodeOffset + 1);
        const symbol = SYMBOL_TO_LETTER.has(two) ? two : SYMBOL_TO_LETTER.has(one) ? one : null;
        const start = decodeOffset;

        yield {
            stepNumber: step,
            entities: view(ciphertext, decoded, start),
            edges: [],
            description: symbol
                ? `Match ${symbol} against the grid drawing.`
                : `"${one}" is not a grid symbol, so it is copied through.`,
            codeLineNumber: 4,
            layout: "text",
            meta: { symbol: symbol ?? one, index: start },
        };
        step += 1;

        if (symbol) {
            const dotted = symbol.endsWith("·");
            yield {
                stepNumber: step,
                entities: view(ciphertext, decoded, start),
                edges: [],
                description: dotted ? "The dot means this is the second pass." : "No dot, so this is the first pass.",
                codeLineNumber: 5,
                layout: "text",
                meta: { symbol, dotted },
            };
            step += 1;

            const letter = SYMBOL_TO_LETTER.get(symbol) ?? "?";
            decoded += letter;
            decodeOffset += symbol.length;
            yield {
                stepNumber: step,
                entities: view(ciphertext, decoded, start),
                edges: [],
                description: `The cell is "${letter}"; the recovered text is "${decoded}".`,
                codeLineNumber: 6,
                layout: "text",
                meta: { symbol, letter, decoded },
            };
            step += 1;
        } else {
            decoded += one;
            decodeOffset += 1;
            yield {
                stepNumber: step,
                entities: view(ciphertext, decoded, start),
                edges: [],
                description: `Keep "${one}"; the recovered text is "${decoded}".`,
                codeLineNumber: 6,
                layout: "text",
                meta: { passthrough: one, decoded },
            };
            step += 1;
        }
    }

    yield {
        stepNumber: step,
        entities: view(text, ciphertext),
        edges: [],
        description: `"${text}" became ${ciphertext}, which decodes back to "${decoded}".`,
        codeLineNumber: 7,
        layout: "text",
        meta: { text, ciphertext, decoded },
    };
}

/** The pigpen module, registered with the engine. */
const module: AlgorithmModule = {
    id: "pigpen-cipher",
    name: "Pigpen Cipher",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    // Two words and a space exercise letters from both grids and passthrough.
    defaultInput: { text: "HELLO WORLD" },
    visualType: "text",
    run,
    pseudocode: [
        "start with the two pigpen grids and the plaintext",
        "for each letter, pick its grid and cell",
        "draw the walls of the cell, adding a dot for the second pass",
        "append the symbol to the ciphertext",
        "to decode, match each symbol back to a cell",
        "the dot tells whether it came from the second pass",
        "emit the letter for that cell",
        "done: return the ciphertext and the recovered text",
    ],
    education: {
        intuition:
            "Think of a tic-tac-toe board. Each of its nine spaces is surrounded by a unique combination of lines, so the drawing of that space can stand for a letter. A second grid in the shape of an X supplies nine more symbols, and repeating both grids with a dot supplies the rest of the alphabet. To decrypt, you look at the lines around the symbol and read off the cell.",
        invariants: [
            "Every letter A–Z has exactly one symbol and every symbol has exactly one letter.",
            "A dotted symbol belongs to the second pass and an undotted one to the first.",
            "Characters that are not letters are copied unchanged.",
        ],
        correctness:
            "The map from letters to symbols is a bijection over the 26 letters, which can be checked by counting distinct symbols. Encoding applies the map character by character, and decoding applies its inverse to the same symbols in the same order, so every letter round-trips. Non-letters are never placed in the map and are copied on both paths, so they also survive.",
        complexityRationale:
            "Each character performs one constant-time map lookup, and each symbol performs one more during decoding. The ciphertext grows by at most two characters per letter, so both time and space are linear.",
        uses: [
            "Puzzle hunts and escape rooms",
            "Teaching substitution ciphers",
            "Historical Masonic and fraternal records",
        ],
        references: [
            "Kahn, D. (1967). The Codebreakers. Macmillan, Chapter 2 (freemason ciphers)",
            "Gardner, M. (1972). Codes, Ciphers and Secret Writing. Dover",
            "Singh, S. (1999). The Code Book. Doubleday",
        ],
        workedExample:
            'For "AB", A is the top-left junction ┌ and B is the top-middle junction ┬, so the ciphertext is ┌┬ and it decodes back to "AB".',
    },
};

export default module;
