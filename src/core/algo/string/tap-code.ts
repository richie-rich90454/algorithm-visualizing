/**
 * tap-code.ts – Tap Code (Knock Code)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Tap code places the alphabet in a 5x5 grid and signals each letter as a
 * number of taps for its row, a pause, then a number of taps for its column.
 * The grid merges K into C, so there are exactly 25 entries. It was used by
 * prisoners because it needs nothing but a surface to knock on.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – each character is looked up once
 *   Space: O(1) for the grid plus O(n) for the output
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The 5x5 grid is drawn as cells.
 *   - The cell for the current letter is PINK (active).
 *   - Cells in the same row or column are YELLOW (comparing).
 *   - Cells already used are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Row and column taps are separated by a pause; letters are separated by
 *     a longer pause.
 *   - K is indistinguishable from C by design, so decoding is ambiguous for
 *     those two letters.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** The 25 letters of the grid; K is merged into C. */
const ALPHABET = "ABCDEFGHIJLMNOPQRSTUVWXYZ";

/**
 * Build the 5x5 grid.
 *
 * @param used Letters already encoded.
 * @param active Letter under the cursor, or "".
 * @returns Cell entities with one-based row and column metadata.
 */
function makeCells(used: Set<string>, active = ""): VisualEntity[] {
    const cells: VisualEntity[] = [];
    const activeIndex = active === "" ? -1 : ALPHABET.indexOf(active);
    const activeRow = activeIndex < 0 ? -1 : Math.floor(activeIndex / 5);
    const activeCol = activeIndex < 0 ? -1 : activeIndex % 5;
    for (let index = 0; index < ALPHABET.length; index += 1) {
        const row = Math.floor(index / 5);
        const col = index % 5;
        const letter = ALPHABET.charAt(index);
        let state: EntityState = "unvisited";
        if (letter === active) {
            state = "active";
        } else if (row === activeRow || col === activeCol) {
            state = "comparing";
        } else if (used.has(letter)) {
            state = "sorted";
        }
        cells.push({
            id: `cell-${row}-${col}`,
            type: "cell",
            label: row === 0 && col === 2 ? "C/K" : letter,
            value: letter,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: row + 1, col: col + 1 },
        });
    }
    return cells;
}

/**
 * The tap code encoder generator.
 *
 * @param input `{ text }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : "TAP CODE";

    const taps: string[] = [];
    const used = new Set<string>();
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(used),
        edges: [],
        description: `Encoding "${text}" as tap code.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { taps: "", letters: 0 },
    };
    step += 1;

    for (let i = 0; i < text.length; i += 1) {
        const raw = text.charAt(i);
        const upper = raw.toUpperCase();

        yield {
            stepNumber: step,
            entities: makeCells(used),
            edges: [],
            description: `Next character: "${raw}".`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { taps: taps.join(" / "), letters: taps.length },
        };
        step += 1;

        if (upper < "A" || upper > "Z") {
            yield {
                stepNumber: step,
                entities: makeCells(used),
                edges: [],
                description: `"${raw}" is not a letter, so it is skipped.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: { taps: taps.join(" / "), letters: taps.length },
            };
            step += 1;
            continue;
        }

        const letter = upper === "K" ? "C" : upper;
        const index = ALPHABET.indexOf(letter);
        const row = Math.floor(index / 5) + 1;
        const col = (index % 5) + 1;

        yield {
            stepNumber: step,
            entities: makeCells(used, letter),
            edges: [],
            description: upper === "K"
                ? `K shares the cell of C at row ${row}, column ${col}.`
                : `${letter} is at row ${row}, column ${col}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { row, col, taps: taps.join(" / "), letters: taps.length },
        };
        step += 1;

        taps.push(`${".".repeat(row)} ${".".repeat(col)}`);
        used.add(letter);

        yield {
            stepNumber: step,
            entities: makeCells(used),
            edges: [],
            description: `Appended ${row} tap(s), a pause, and ${col} tap(s).`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { row, col, taps: taps.join(" / "), letters: taps.length },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(used),
        edges: [],
        description: `Tap code of "${text}" is "${taps.join(" / ")}".`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { taps: taps.join(" / "), letters: taps.length },
    };
}

/** The tap code module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition: "Two counts identify a letter: which row it is in and which column. Tapping the row count, pausing, then tapping the column count is enough for a listener to write the letter down.",
        invariants: [
            "Every letter maps to a row count and a column count between 1 and 5.",
            "The same grid is used for encoding and decoding.",
            "K is never emitted separately because it shares the C cell.",
        ],
        correctness: "After K is merged, the 25 remaining letters occupy the 25 cells exactly once. The row and column counts are the cell's coordinates, so a decoder that counts taps and indexes the same grid recovers the letter, except that C and K are indistinguishable.",
        complexityRationale: "Each character costs one scan of a constant 25-letter grid, and the emitted tap string grows by at most ten characters per letter. Time and output are therefore linear in the message length.",
        uses: [
            "Covert communication where writing is impossible",
            "Teaching coordinate-based encoding",
            "Puzzle and escape-room ciphers",
        ],
        references: [
            "Kahn, The Codebreakers, revised edition (knock code history)",
            "Singh, The Code Book, 1999",
        ],
        workedExample: "H is row 2, column 3, so it is signaled as two taps, a pause, and three taps: \".. ...\". E is row 1, column 5: \". .....\". \"HE\" becomes \".. ... / . .....\".",
    },
    id: "tap-code",
    name: "Tap Code",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    // Contains a space, so the skip branch appears.
    defaultInput: { text: "TAP CODE" },
    visualType: "grid",
    run,
    pseudocode: [
        "build the 5x5 grid with K merged into C",
        "take the next letter of the message",
        "skip anything that is not a letter",
        "find the letter's row and column",
        "append row dots, a pause, and column dots",
        "done: return the tap sequence",
    ],
};

export default module;
