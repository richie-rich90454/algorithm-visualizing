/**
 * unicode-case-folding.ts - Full Unicode Case Folding (curated subset).
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Case folding is the caseless comparison form of a string: it maps every
 * code point to a canonical lowercase-ish form, and unlike simple lowercasing
 * it may expand one code point into several. The sharp s becomes "ss", the
 * ligature "fi" becomes "fi", and the Greek final sigma folds to the ordinary
 * sigma. This module walks the input code point by code point, consults a
 * table of full-folding entries, and falls back to simple lowercasing.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) over the input code points
 *   Space: O(n) for the folded result
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 shows the input code points.
 *   - Row 1 shows the folded output produced so far.
 *   - The current code point is YELLOW (comparing).
 *   - A table expansion is PURPLE (highlight); a simple lowercase is BLUE (active).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Folding is idempotent: folding an already folded string changes nothing.
 *   - The output never contains a code point that folds to something else.
 *   - Only the curated table expands a code point; everything else lowercases.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const FULL_FOLD: Record<string, string> = {
    "ß": "ss",
    "ẞ": "ss",
    "İ": "i\u0307",
    "ſ": "s",
    "ς": "σ",
    "Σ": "σ",
    "Ϲ": "ϲ",
    "Ϻ": "ϻ",
    "ﬀ": "ff",
    "ﬁ": "fi",
    "ﬂ": "fl",
    "ﬃ": "ffi",
    "ﬄ": "ffl",
    "ﬅ": "st",
    "ﬆ": "st",
    "ŉ": "\u02BCn",
    "ǰ": "j\u030C",
    "և": "եւ",
    "ẖ": "h\u0331",
    "ẗ": "t\u0308",
    "ẘ": "w\u030A",
    "ẙ": "y\u030A",
    "ẚ": "a\u02BE",
};

function character(id: string, label: string, row: number, col: number, state: EntityState): VisualEntity {
    return {
        id,
        type: "character" as const,
        label,
        value: label,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : "Straße İΣς";
    const source = Array.from(text);

    const output: Array<{ source: string; mapped: string; fromTable: boolean }> = [];
    let folded = "";
    let index = -1;
    let step = 0;

    const frame = (line: number, description: string, currentMapped = ""): VisualFrame => {
        const entities: VisualEntity[] = [];
        source.forEach((char, position) => {
            const state: EntityState = position === index ? "comparing" : "idle";
            entities.push(character(`in-${position}`, char, 0, position, state));
        });
        output.forEach((entry, position) => {
            entities.push(
                character(
                    `out-${position}`,
                    entry.mapped,
                    1,
                    position,
                    entry.fromTable ? "highlight" : "active",
                ),
            );
        });
        const result: VisualFrame = {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "text",
            meta: {
                index,
                source: index >= 0 ? source[index] ?? "" : "",
                mapping: currentMapped,
                folded,
                fromTable: output.length > 0 ? output[output.length - 1]?.fromTable === true : false,
                inputLength: source.length,
                outputLength: output.length,
            },
        };
        step += 1;
        return result;
    };

    yield frame(0, `Start with "${text}" and an empty result.`);

    for (index = 0; index < source.length; index += 1) {
        const char = source[index] as string;
        yield frame(1, `Visit code point ${index + 1}: "${char}".`);

        const expansion = FULL_FOLD[char];
        yield frame(
            2,
            expansion === undefined
                ? `"${char}" has no full-folding entry.`
                : `"${char}" has the full-folding entry "${expansion}".`,
        );

        let mapped: string;
        let fromTable: boolean;
        if (expansion !== undefined) {
            mapped = expansion;
            fromTable = true;
            yield frame(3, `Append the table expansion "${mapped}".`, mapped);
        } else {
            mapped = char.toLowerCase();
            fromTable = false;
            yield frame(4, `Append the simple lowercase form "${mapped}".`, mapped);
        }

        output.push({ source: char, mapped, fromTable });
        folded += mapped;
        yield frame(5, `Result so far: "${folded}".`, mapped);
    }

    index = -1;
    yield frame(6, `Done: "${text}" folds to "${folded}".`);
}

const module: AlgorithmModule = {
    id: "unicode-case-folding",
    name: "Unicode Case Folding",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { text: "Straße İΣς" },
    visualType: "text",
    run,
    pseudocode: [
        "start with the input text and an empty result",
        "for each code point in the input",
        "look up its full case-folding entry",
        "if an entry exists, append the expansion",
        "otherwise append the simple lowercase form",
        "advance to the next code point",
        "done: the result is the folded string",
    ],
    education: {
        intuition:
            "Two strings are equal in a caseless comparison when their case-folded forms agree. Folding is stronger than lowercasing because some characters expand: the German sharp s must compare equal to two s letters, and typographic ligatures must compare equal to the letters they represent. A lookup table supplies those expansions and simple lowercasing covers the rest.",
        invariants: [
            "Every input code point contributes exactly one output group.",
            "A group is either a table expansion or the simple lowercase form.",
            "Folding the output again leaves it unchanged.",
        ],
        correctness:
            "The loop processes the input left to right and appends exactly one mapping per code point, so the output is the concatenation of the per-code-point folds. For the curated table the mappings follow the Unicode full case-folding data, and the fallback matches simple lowercase for code points without an expansion. Idempotence holds because every mapped code point is already in folded form.",
        complexityRationale:
            "Each code point performs one table lookup and one append, so the pass is linear in the input length. The output can be longer than the input when expansions occur, but its length is bounded by a constant factor times the input, so space stays linear.",
        uses: [
            "Case-insensitive identifiers and usernames",
            "Searching and comparing text across languages",
            "Normalizing data before hashing or deduplication",
        ],
        references: [
            "The Unicode Standard, Case Folding (Chapter 3 and the CaseFolding.txt data file)",
            "Unicode Consortium, Default Unicode Case Folding",
        ],
        workedExample:
            'For "Straße": S, t, r, a, and e lowercase to themselves, while ß expands to ss, giving "strasse". For "İΣς": İ expands to i with a combining dot, Σ and ς both fold to σ, giving "i̇σσ".',
    },
};

export default module;
