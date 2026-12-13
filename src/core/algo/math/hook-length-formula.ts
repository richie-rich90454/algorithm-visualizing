/**
 * hook-length-formula.ts – Counting standard Young tableaux with hooks
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A standard Young tableau fills a Young diagram of shape λ with 1..n so rows
 * and columns increase. The hook-length formula counts them as
 * n! / ∏ hook(c), where the hook of a cell is the cell itself plus everything
 * to its right in the row (the arm) plus everything below it in the column
 * (the leg). Computing every hook and multiplying them gives the count with
 * no enumeration of the tableaux.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n²) to compute every hook for n cells
 *   Space: O(n) for the diagram
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The cell being measured is YELLOW (comparing).
 *   - Cells whose hook is already in the product are GREEN (sorted).
 *   - Unprocessed cells are gray (idle).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The count is always an integer even though the formula is a quotient.
 *   - Hooks depend only on the shape, not on any filling.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Normalize a partition: positive row lengths, non-increasing, bounded size.
 *
 * @param raw The requested shape.
 * @returns A valid partition with at most 15 cells.
 */
function normalizeShape(raw: number[]): number[] {
    const rows = raw
        .filter((value) => Number.isFinite(value))
        .map((value) => Math.max(0, Math.trunc(value)))
        .filter((value) => value > 0)
        .sort((a, b) => b - a)
        .slice(0, 6);
    const shape: number[] = [];
    let total = 0;
    for (const value of rows) {
        const take = Math.min(value, shape[shape.length - 1] ?? value, 15 - total);
        if (take <= 0) break;
        shape.push(take);
        total += take;
    }
    return shape;
}

/**
 * Grid cells for the diagram.
 *
 * @param shape The partition.
 * @param hooks Hook length per cell, or 0 when not computed yet.
 * @param states Optional `row,col` → state overrides.
 * @returns Cell entities.
 */
function cells(
    shape: number[],
    hooks: Map<string, number>,
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const out: VisualEntity[] = [];
    for (let row = 0; row < shape.length; row += 1) {
        for (let col = 0; col < (shape[row] ?? 0); col += 1) {
            const key = `${row},${col}`;
            const hook = hooks.get(key);
            out.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: hook === undefined ? "." : String(hook),
                value: hook ?? 0,
                state: states.get(key) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, hook: hook ?? 0 },
            });
        }
    }
    return out;
}

/**
 * The hook-length formula generator.
 *
 * @param input `{ shape }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { shape?: number[] } | null) ?? {};
    const shape = normalizeShape(Array.isArray(task.shape) ? task.shape : [5, 3, 2]);
    const hooks = new Map<string, number>();
    const n = shape.reduce((total, row) => total + row, 0);

    let step = 0;
    let product = 1;

    yield {
        stepNumber: step,
        entities: cells(shape, hooks),
        edges: [],
        description: `Count standard Young tableaux of shape (${shape.join(", ")}).`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { shape: shape.join(","), rows: shape.length },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: cells(shape, hooks),
        edges: [],
        description: `The diagram has n = ${n} cells, so there are n! possible labels.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { n, factorial: 1 },
    };
    step += 1;

    for (let row = 0; row < shape.length; row += 1) {
        for (let col = 0; col < (shape[row] ?? 0); col += 1) {
            const key = `${row},${col}`;
            const arm = (shape[row] ?? 0) - col - 1;
            let leg = 0;
            for (let below = row + 1; below < shape.length; below += 1) {
                if ((shape[below] ?? 0) > col) leg += 1;
            }

            const measuring = new Map<string, EntityState>();
            for (const done of hooks.keys()) measuring.set(done, "sorted");
            measuring.set(key, "comparing");

            yield {
                stepNumber: step,
                entities: cells(shape, hooks, measuring),
                edges: [],
                description: `Cell (${row}, ${col}) has arm ${arm} to the right and leg ${leg} below.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: { row, col, arm, leg },
            };
            step += 1;

            const hook = arm + leg + 1;
            hooks.set(key, hook);
            product *= hook;

            const marked = new Map<string, EntityState>();
            for (const done of hooks.keys()) marked.set(done, "sorted");
            marked.set(key, "highlight");

            yield {
                stepNumber: step,
                entities: cells(shape, hooks, marked),
                edges: [],
                description: `Hook length ${hook} = ${arm} + ${leg} + 1; the product is now ${product}.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { row, col, hook, product },
            };
            step += 1;
        }
    }

    let factorial = 1;
    for (let i = 2; i <= n; i += 1) factorial *= i;

    yield {
        stepNumber: step,
        entities: cells(shape, hooks),
        edges: [],
        description: `n! = ${n}! = ${factorial}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { n, factorial },
    };
    step += 1;

    const count = product === 0 ? 0 : factorial / product;

    yield {
        stepNumber: step,
        entities: cells(shape, hooks),
        edges: [],
        description: `${factorial} / ${product} = ${count} standard tableaux.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { factorial, product, count },
    };
    step += 1;

    const finished = new Map<string, EntityState>();
    for (const key of hooks.keys()) finished.set(key, "sorted");

    yield {
        stepNumber: step,
        entities: cells(shape, hooks, finished),
        edges: [],
        description: `Done: shape (${shape.join(", ")}) has ${count} standard Young tableau(x).`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { shape: shape.join(","), n, product, count },
    };
}

/** The hook-length formula module. */
const module: AlgorithmModule = {
    id: "hook-length-formula",
    name: "Hook-Length Formula",
    category: "math",
    complexity: { time: "O(n²)", space: "O(n)" },
    defaultInput: { shape: [5, 3, 2] },
    visualType: "grid",
    run,
    pseudocode: [
        "read the partition shape",
        "n is the number of cells in the diagram",
        "for each cell, count the arm to its right and the leg below",
        "hook length is arm + leg + 1, multiplied into the product",
        "compute n factorial",
        "count = n! / product of hook lengths",
        "done: report the tableau count",
    ],
    education: {
        intuition:
            "A hook is a cell together with its row to the right and its column below, shaped like a hook. The remarkable fact is that the number of standard tableaux depends only on the multiset of hook lengths: n! divided by their product. The diagram is small, so the whole computation is a double loop over cells with a short column scan for the leg.",
        invariants: [
            "The arm plus leg plus one is exactly the number of cells in the hook of a cell.",
            "The running product contains one hook length per cell already processed.",
            "The final quotient is an integer for every partition.",
        ],
        correctness:
            "The hook-length formula is a theorem of Frame, Robinson, and Thrall. A bijective proof pairs each tableau with a sequence of choices whose count is n! divided by the hook product: filling the largest label first, each cell has exactly hook(c) available orderings. Since every hook is computed directly from the shape and multiplied exactly once, the module evaluates the theorem's right-hand side.",
        complexityRationale:
            "There are n cells, and the leg scan for a cell looks at most n rows below it, so the total work is O(n^2) in the worst case. The diagram and the hook table store O(n) entries.",
        uses: [
            "Enumerating standard and semistandard Young tableaux",
            "Representation theory of the symmetric group",
            "Random sampling of tableaux and permutations",
        ],
        references: [
            "Frame, Robinson, and Thrall, The Hook Graphs of the Symmetric Group, Canadian Journal of Mathematics, 1954",
            "Sagan, The Symmetric Group: Representations, Combinatorial Algorithms, and Symmetric Functions",
        ],
        workedExample:
            "For shape (3,2), the hooks are 4,3,1 in the first row and 2,1 in the second, with product 24. Since n = 5 and 5! = 120, the count is 120 / 24 = 5 tableaux.",
    },
};

export default module;
