/**
 * myszkowski-transposition.ts - Myszkowski Transposition
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Myszkowski transposition is a columnar transposition that tolerates a key
 * with repeated letters. The message is written into a rectangle row by row
 * under the key. Columns are then read in alphabetical order of the key, but
 * columns that share the same key letter are read together, row by row across
 * those columns, instead of one whole column at a time. That row-wise reading
 * of tied columns is what separates it from the plain columnar cipher.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for a message of n characters
 *   Space: O(n) for the grid and the output
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One character entity per grid cell, in row-major order.
 *   - Cells of the group being read are yellow; already read cells are green.
 *   - The final frame shows the completed ciphertext.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Uppercase the message and keep letters only. */
function normalizeText(raw: unknown): string {
    const text = typeof raw === "string" ? raw.toUpperCase().replace(/[^A-Z]/g, "") : "";
    return text.length > 0 ? text : "CRYPTANALYSIS";
}

/** Uppercase the key and keep letters only. */
function normalizeKey(raw: unknown): string {
    const key = typeof raw === "string" ? raw.toUpperCase().replace(/[^A-Z]/g, "") : "";
    return key.length > 0 ? key : "BANANA";
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string; key?: string } | null) ?? {};
    const text = normalizeText(task.text);
    const key = normalizeKey(task.key);
    const cols = key.length;
    const rows = Math.ceil(text.length / cols);
    const grid = [...text.padEnd(rows * cols, "X")];

    const groups = [...new Set([...key].sort())].map((letter) => ({
        letter,
        columns: [...key].map((ch, i) => (ch === letter ? i : -1)).filter((i) => i >= 0),
    }));

    const read = new Set<number>();
    const output: string[] = [];

    const entities = (comparing: Set<number> = new Set()): VisualEntity[] =>
        grid.map((ch, index) => {
            const row = Math.floor(index / cols);
            const col = index % cols;
            const state: EntityState = read.has(index)
                ? "sorted"
                : comparing.has(index)
                  ? "comparing"
                  : "idle";
            return {
                id: `cell-${index}`,
                type: "character" as const,
                label: ch,
                value: ch,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, keyLetter: key[col] ?? "", read: read.has(index) },
            };
        });

    const meta = (extra: Record<string, number | string | boolean | string[]> = {}) => ({
        key,
        rows,
        cols,
        ciphertext: output.join(""),
        groups: groups.map((group) => `${group.letter}:${group.columns.join(",")}`),
        ...extra,
    });

    let step = 0;
    yield {
        stepNumber: step,
        entities: entities(),
        edges: [],
        description: `Writing ${text.length} letter(s) into a ${rows} by ${cols} grid under key ${key}, padded with X.`,
        codeLineNumber: 0,
        layout: "text",
        meta: meta({ phase: "fill" }),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: entities(),
        edges: [],
        description: `Key letters sort as ${groups.map((group) => group.letter).join(", ")}; repeated letters form one group.`,
        codeLineNumber: 1,
        layout: "text",
        meta: meta({ phase: "order" }),
    };
    step += 1;

    for (const group of groups) {
        const cells: number[] = [];
        if (group.columns.length === 1) {
            const col = group.columns[0] as number;
            for (let row = 0; row < rows; row += 1) cells.push(row * cols + col);
        } else {
            for (let row = 0; row < rows; row += 1) {
                for (const col of group.columns) cells.push(row * cols + col);
            }
        }

        yield {
            stepNumber: step,
            entities: entities(new Set(cells)),
            edges: [],
            description: `Group ${group.letter} covers column(s) ${group.columns.join(", ")}.`,
            codeLineNumber: 2,
            layout: "text",
            meta: meta({ phase: "group", group: group.letter }),
        };
        step += 1;

        for (const index of cells) {
            read.add(index);
            output.push(grid[index] as string);
        }
        yield {
            stepNumber: step,
            entities: entities(new Set(cells)),
            edges: [],
            description:
                group.columns.length === 1
                    ? `Reading the single column ${group.columns[0]} from top to bottom.`
                    : `Reading the tied columns ${group.columns.join(", ")} row by row, left to right.`,
            codeLineNumber: group.columns.length === 1 ? 3 : 4,
            layout: "text",
            meta: meta({ phase: "read", group: group.letter }),
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: entities(),
            edges: [],
            description: `Appended ${cells.length} letter(s); ciphertext is now "${output.join("")}".`,
            codeLineNumber: 5,
            layout: "text",
            meta: meta({ phase: "append", group: group.letter }),
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: entities(),
        edges: [],
        description: `Myszkowski transposition complete: "${output.join("")}".`,
        codeLineNumber: 6,
        layout: "text",
        meta: meta({ phase: "done" }),
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Write the message in rows under the key, then read columns out in alphabetical key order. When two columns share a key letter the usual column-by-column order is ambiguous, so Myszkowski reads those tied columns together, sweeping each row from left to right before moving down. A key with all distinct letters reduces it to ordinary columnar transposition.",
        invariants: [
            "Every grid cell is read exactly once, so the ciphertext is a permutation of the padded plaintext.",
            "Columns are visited in nondecreasing alphabetical order of their key letters.",
            "Tied columns always advance in step, one row at a time.",
        ],
        correctness:
            "The grid holds every padded plaintext character in exactly one cell. Groups partition the columns by key letter and are processed in sorted order, and within a group each cell is appended once, either down a single column or across all tied columns per row. Therefore the output is exactly the padded message read in the described order, a bijection on positions, so decryption can invert the same order with the same key.",
        complexityRationale:
            "Filling the grid and reading every cell touches each character a constant number of times, so time is linear in the padded length. The grid, the read set, and the output each hold one entry per character, giving linear space.",
        uses: [
            "Classical pen-and-paper transposition puzzles",
            "Teaching the effect of repeated letters in columnar keys",
            "Historical examples of double transposition systems",
        ],
        references: [
            "Myszkowski, Cryptographie polonaise, 1902",
            "Kahn, The Codebreakers",
        ],
        workedExample:
            "With text CRYPTANALYSIS and key BANANA, the key groups are A (columns 2 and 4), B (column 1), and N (columns 3 and 5). Group A reads rows across columns 2 and 4, then B reads column 1 downward, then N reads rows across columns 3 and 5, producing the ciphertext.",
    },
    id: "myszkowski-transposition",
    name: "Myszkowski Transposition",
    category: "cryptography-security",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { text: "CRYPTANALYSIS", key: "BANANA" },
    visualType: "text",
    run,
    pseudocode: [
        "pad the message to a full rectangle and write it row by row",
        "order the key letters alphabetically, keeping repeats together",
        "for each distinct key letter in sorted order",
        "if the letter appears once read its column top to bottom",
        "otherwise read the tied columns row by row, left to right",
        "append each read character to the ciphertext",
        "done: return the transposed ciphertext",
    ],
};

export default module;
