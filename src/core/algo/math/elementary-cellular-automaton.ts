/**
 * elementary-cellular-automaton.ts – Elementary Cellular Automaton
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An elementary cellular automaton is a line of binary cells updated in
 * parallel. Each cell looks at its left neighbor, itself, and its right
 * neighbor, forming one of eight triples; a single rule number from 0 to 255
 * stores the next value for each triple as one bit. Wrapping the line into a
 * circle keeps the boundary uniform, and stacking generations produces the
 * space-time diagram. Rule 110 is famously Turing complete.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(generations · width)
 *   Space: O(generations · width)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Live cells are BLUE (active) and dead cells are idle.
 *   - The row being computed is YELLOW (comparing).
 *   - The appended row turns GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every generation is a deterministic function of the previous one.
 *   - A rule is symmetric when its bit pattern reads the same reversed.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** One step of the automaton on a circular row. */
function evolve(row: number[], rule: number): number[] {
    const n = row.length;
    return row.map((_, i) => {
        const left = row[(i - 1 + n) % n] ?? 0;
        const self = row[i] ?? 0;
        const right = row[(i + 1) % n] ?? 0;
        const index = (left << 2) | (self << 1) | right;
        return (rule >> index) & 1;
    });
}

/**
 * The elementary cellular automaton generator.
 *
 * @param input `{ rule, width, generations }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { rule?: number; width?: number; generations?: number } | null) ?? {};
    const rule =
        Number.isInteger(task.rule) && (task.rule as number) >= 0 && (task.rule as number) <= 255
            ? (task.rule as number)
            : 110;
    const width = Math.max(
        3,
        Math.min(63, Number.isInteger(task.width) ? (task.width as number) : 31),
    );
    const generations = Math.max(
        1,
        Math.min(64, Number.isInteger(task.generations) ? (task.generations as number) : 16),
    );

    const first = new Array<number>(width).fill(0);
    first[Math.floor(width / 2)] = 1;
    const rows: number[][] = [first];
    let preview: number[] | null = null;
    let step = 0;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        const paint = (row: number[], rowIndex: number, previewRow: boolean): void => {
            row.forEach((value, col) => {
                let state: EntityState = value === 1 ? "active" : "idle";
                if (previewRow && value === 1) state = "comparing";
                else if (rowIndex === rows.length - 1 && !previewRow) state = "sorted";
                entities.push({
                    id: `cell-${rowIndex}-${col}`,
                    type: "cell" as const,
                    label: value === 1 ? "1" : "0",
                    value,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: rowIndex, col, alive: value === 1 },
                });
            });
        };
        rows.forEach((row, index) => paint(row, index, false));
        if (preview) paint(preview, rows.length, true);
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rule,
                width,
                generation: rows.length - 1,
                rows: rows.map((row) => row.slice()),
                alive: rows.reduce(
                    (total, row) => total + row.reduce((sum, value) => sum + value, 0),
                    0,
                ),
                ...extra,
            },
        };
    };

    yield frame(`Elementary cellular automaton with rule ${rule}.`, 0);
    step += 1;
    yield frame("Seed the middle cell and wrap the row into a circle.", 1);
    step += 1;

    for (let generation = 1; generation <= generations; generation += 1) {
        yield frame(`Generation ${generation}: read every neighborhood.`, 2);
        step += 1;
        yield frame("Each triple (left, self, right) selects one bit of the rule.", 3);
        step += 1;

        const current = rows[rows.length - 1] as number[];
        preview = evolve(current, rule);
        yield frame(`Rule ${rule} turns the triples into the row below.`, 4);
        step += 1;

        rows.push(preview);
        preview = null;
        yield frame(`Append generation ${generation}.`, 5);
        step += 1;
    }

    yield frame(`Done: ${generations} generation(s) drawn.`, 6, { complete: true });
}

/** The Elementary Cellular Automaton module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Every cell makes the same tiny decision from a three-cell window. The rule number is just a lookup table for those eight windows, written as one byte. Simple local rules still produce surprisingly rich global patterns.",
        invariants: [
            "Each generation depends only on the previous generation.",
            "The circular boundary keeps every cell with exactly two neighbors.",
            "Bit k of the rule is the output for the neighborhood whose binary value is k.",
        ],
        correctness:
            "The update reads the triple, forms its binary index, and extracts exactly that bit of the rule. Because every cell is updated from a copy of the previous row, the result is the unique parallel update defined by the rule; induction over generations matches the definition of the automaton exactly.",
        complexityRationale:
            "Each generation visits width cells and does constant work per cell, so the time is generations times width. Storing the space-time diagram takes the same product of cells.",
        uses: [
            "Studying emergence and computational universality",
            "Modeling traffic, crystal growth, and excitable media",
            "Random number generation and generative art",
        ],
        references: [
            "Wolfram, A New Kind of Science, 2002",
            "Cook, Universality in Elementary Cellular Automata, 2004",
        ],
        workedExample:
            "Rule 90 is the XOR rule: a cell is alive exactly when one of its neighbors is alive. Starting from a single seed, generation 1 is two live cells and generation 2 is 1 0 1, the beginning of the Sierpinski triangle.",
    },
    id: "elementary-cellular-automaton",
    name: "Elementary Cellular Automaton",
    category: "math",
    complexity: { time: "O(g·w)", space: "O(g·w)" },
    defaultInput: { rule: 110, width: 31, generations: 16 },
    visualType: "grid",
    run,
    pseudocode: [
        "start with a row of cells, all zero except a seed in the middle",
        "wrap the row into a circle so the ends have neighbors",
        "for each generation",
        "for each cell, read the triple (left, self, right)",
        "the rule number's bit for that triple gives the new value",
        "append the new row below the previous ones",
        "done: the full space-time diagram",
    ],
};

export default module;
