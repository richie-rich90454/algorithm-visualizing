/**
 * mermin-magic-square.ts - Mermin-Peres Magic Square
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Nine two-qubit observables are arranged in a three by three square so that
 * the three in each row and each column commute pairwise and can be measured
 * together. The product of every row is the identity, and so is the product of
 * the first two columns, but the product of the third column is minus the
 * identity. Any assignment of definite values plus or minus one to the nine
 * cells would have to make the row products plus one and the column products
 * match, which is impossible. This is a state-independent proof that quantum
 * mechanics has no non-contextual hidden-variable model.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) for the fixed square, O(2^9) for the exhaustive check
 *   Space: O(1)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The nine cells hold the observables as Pauli pairs.
 *   - The current row or column is highlighted while its product is checked.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Pauli = "I" | "X" | "Y" | "Z";

interface Observable {
    left: Pauli;
    right: Pauli;
    phase: number;
}

const SINGLE: Record<Pauli, Record<Pauli, { result: Pauli; phase: number }>> = {
    I: {
        I: { result: "I", phase: 0 },
        X: { result: "X", phase: 0 },
        Y: { result: "Y", phase: 0 },
        Z: { result: "Z", phase: 0 },
    },
    X: {
        I: { result: "X", phase: 0 },
        X: { result: "I", phase: 0 },
        Y: { result: "Z", phase: 1 },
        Z: { result: "Y", phase: 3 },
    },
    Y: {
        I: { result: "Y", phase: 0 },
        X: { result: "Z", phase: 3 },
        Y: { result: "I", phase: 0 },
        Z: { result: "X", phase: 1 },
    },
    Z: {
        I: { result: "Z", phase: 0 },
        X: { result: "Y", phase: 1 },
        Y: { result: "X", phase: 3 },
        Z: { result: "I", phase: 0 },
    },
};

const SQUARE: Observable[][] = [
    [
        { left: "X", right: "I", phase: 0 },
        { left: "I", right: "X", phase: 0 },
        { left: "X", right: "X", phase: 0 },
    ],
    [
        { left: "I", right: "Y", phase: 0 },
        { left: "Y", right: "I", phase: 0 },
        { left: "Y", right: "Y", phase: 0 },
    ],
    [
        { left: "X", right: "Y", phase: 0 },
        { left: "Y", right: "X", phase: 0 },
        { left: "Z", right: "Z", phase: 0 },
    ],
];

/** Multiply two two-qubit observables. */
export function multiply(a: Observable, b: Observable): Observable {
    const left = SINGLE[a.left][b.left];
    const right = SINGLE[a.right][b.right];
    return {
        left: left.result,
        right: right.result,
        phase: (a.phase + b.phase + left.phase + right.phase) % 4,
    };
}

/** The product of a line of observables. */
export function lineProduct(line: Observable[]): Observable {
    return line.reduce((total, entry) => multiply(total, entry), {
        left: "I",
        right: "I",
        phase: 0,
    } as Observable);
}

/** Whether two observables commute. */
export function commute(a: Observable, b: Observable): boolean {
    const anticommutes = (p: Pauli, q: Pauli): number =>
        p !== "I" && q !== "I" && p !== q ? 1 : 0;
    return (anticommutes(a.left, b.left) + anticommutes(a.right, b.right)) % 2 === 0;
}

/** Human-readable phase of an observable product. */
export function phaseLabel(observable: Observable): string {
    if (observable.left !== "I" || observable.right !== "I") {
        return `${observable.left}⊗${observable.right}`;
    }
    return ["+1", "+i", "-1", "-i"][observable.phase] ?? "?";
}

/** Count row-satisfying assignments that match every required column sign. */
export function countAssignments(requirements: number[]): number {
    let count = 0;
    for (let a = 0; a < 4; a += 1) {
        for (let b = 0; b < 4; b += 1) {
            for (let c = 0; c < 4; c += 1) {
                const values: number[][] = [a, b, c].map((choice) => {
                    const first = choice % 2 === 0 ? 1 : -1;
                    const second = choice < 2 ? 1 : -1;
                    return [first, second, first * second];
                });
                const matches = requirements.every((required, column) => {
                    const product =
                        (values[0]?.[column] ?? 1) *
                        (values[1]?.[column] ?? 1) *
                        (values[2]?.[column] ?? 1);
                    return product === required;
                });
                if (matches) {
                    count += 1;
                }
            }
        }
    }
    return count;
}

/** Cell entities for the square, highlighting one line. */
function makeCells(highlight: Set<string>): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < 3; row += 1) {
        for (let col = 0; col < 3; col += 1) {
            const observable = SQUARE[row]?.[col] as Observable;
            const label = `${observable.left}⊗${observable.right}`;
            const on = highlight.has(`${row}-${col}`);
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label,
                value: label,
                state: (on ? "active" : "idle") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, left: observable.left, right: observable.right },
            });
        }
    }
    return cells;
}

const LINES: Array<{ name: string; cells: Array<[number, number]>; row: boolean }> = [];
for (let row = 0; row < 3; row += 1) {
    LINES.push({
        name: `row ${row}`,
        cells: [0, 1, 2].map((col) => [row, col] as [number, number]),
        row: true,
    });
}
for (let col = 0; col < 3; col += 1) {
    LINES.push({
        name: `column ${col}`,
        cells: [0, 1, 2].map((row) => [row, col] as [number, number]),
        row: false,
    });
}

/** The magic square generator. */
function* run(_input: unknown): Generator<VisualFrame, void, unknown> {
    let step = 0;
    const base: Record<string, number | string | boolean | string[]> = {
        rows: 3,
        cols: 3,
        square: SQUARE.flat().map((entry) => `${entry.left}⊗${entry.right}`),
        lineProducts: [] as string[],
        commuting: true,
        rowAssignments: 64,
        satisfyingAll: 0,
    };
    const meta = (extra: Record<string, number | string | boolean | string[]> = {}) => ({
        ...base,
        ...extra,
    });

    yield {
        stepNumber: step,
        entities: makeCells(new Set()),
        edges: [],
        description: "Build the nine two-qubit observables of the Mermin-Peres square.",
        codeLineNumber: 0,
        layout: "grid",
        meta: meta(),
    };
    step += 1;

    for (const line of LINES) {
        const observables = line.cells.map(([row, col]) => SQUARE[row]?.[col] as Observable);
        let ok = true;
        for (let i = 0; i < observables.length; i += 1) {
            for (let j = i + 1; j < observables.length; j += 1) {
                if (!commute(observables[i] as Observable, observables[j] as Observable)) {
                    ok = false;
                }
            }
        }
        yield {
            stepNumber: step,
            entities: makeCells(new Set(line.cells.map(([row, col]) => `${row}-${col}`))),
            edges: [],
            description: `The observables in ${line.name} commute pairwise: ${ok ? "yes" : "no"}, so they share a joint measurement.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: meta({ commuting: ok }),
        };
        step += 1;
    }

    const products: string[] = [];
    for (const line of LINES) {
        const observables = line.cells.map(([row, col]) => SQUARE[row]?.[col] as Observable);
        const product = lineProduct(observables);
        const label = phaseLabel(product);
        products.push(`${line.name}=${label}`);
        yield {
            stepNumber: step,
            entities: makeCells(new Set(line.cells.map(([row, col]) => `${row}-${col}`))),
            edges: [],
            description: `The product of ${line.name} is ${label}.`,
            codeLineNumber: line.row ? 2 : 3,
            layout: "grid",
            meta: meta({ lineProducts: products.slice(), line: line.name, product: label }),
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(new Set()),
        edges: [],
        description: "Try to assign a definite value plus or minus one to each of the nine cells.",
        codeLineNumber: 4,
        layout: "grid",
        meta: meta({ rowAssignments: 64 }),
    };
    step += 1;

    for (let row = 0; row < 3; row += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(new Set([0, 1, 2].map((col) => `${row}-${col}`))),
            edges: [],
            description: `Row ${row} has a plus product, so two free signs fix the third: four choices per row, 64 in all.`,
            codeLineNumber: 5,
            layout: "grid",
            meta: meta({ row, rowAssignments: 4 ** (row + 1) }),
        };
        step += 1;
    }

    for (let col = 0; col < 3; col += 1) {
        const required = col === 2 ? -1 : 1;
        const matches = countAssignments([required]);
        yield {
            stepNumber: step,
            entities: makeCells(new Set([0, 1, 2].map((row) => `${row}-${col}`))),
            edges: [],
            description: `Column ${col} needs product ${required}: ${matches} of the 64 row-satisfying assignments match this column alone.`,
            codeLineNumber: 6,
            layout: "grid",
            meta: meta({ column: col, required, columnMatches: matches }),
        };
        step += 1;
    }

    const satisfyingAll = countAssignments([1, 1, -1]);
    yield {
        stepNumber: step,
        entities: makeCells(new Set()),
        edges: [],
        description:
            "No assignment satisfies all six lines: the rows force a plus total product, but the required column products multiply to minus one.",
        codeLineNumber: 7,
        layout: "grid",
        meta: meta({ satisfyingAll }),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(new Set()),
        edges: [],
        description:
            "Done: quantum mechanics realizes all six products, so no non-contextual value assignment can explain it.",
        codeLineNumber: 8,
        layout: "grid",
        meta: meta({ satisfyingAll }),
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Suppose each observable secretly had a value, plus or minus one, independent of which other observables you measure with it. Then the nine cells would carry nine numbers. Multiplying along a row or column would have to reproduce the product of the operators. Rows and the first two columns demand plus one, the last column demands minus one, but multiplying all six lines counts every cell twice, so the two totals must agree. They do not. Quantum mechanics escapes because a cell can yield different values in different measurement contexts.",
        invariants: [
            "Observables in the same row or column commute and can be measured together.",
            "The product of each row is the identity.",
            "The product of the first two columns is the identity; the third is minus the identity.",
            "Every cell appears once in the rows and once in the columns.",
        ],
        correctness:
            "The operator products are computed by multiplying the Pauli factors with their phases. Rows give plus the identity, columns zero and one give plus the identity, and column two gives minus the identity. In any hidden-variable model each cell has one value, so the product over all rows equals the product over all columns because both are the product of the nine values. That gives plus one on one side and minus one on the other, a contradiction. The companion test represents the observables as explicit four by four matrices, verifies the products and commutation, and exhausts all 512 sign assignments.",
        complexityRationale:
            "The square is fixed, so each line product costs a constant number of Pauli multiplications. The exhaustive check over nine cells visits 2^9 assignments, which is also constant here but grows exponentially with the board size.",
        uses: [
            "Proving quantum contextuality without inequalities",
            "Foundations of measurement and hidden variables",
            "Benchmarking contextuality experiments with trapped ions and photons",
        ],
        references: [
            "Mermin, Simple Unified Form for the Major No-Hidden-Variables Theorems, 1990",
            "Peres, Incompatible Results of Quantum Measurements, 1990",
        ],
        workedExample:
            "The third column multiplies (X⊗X), (Y⊗Y), and (Z⊗Z). Each factor squares to the identity but the order matters: X Y Z equals i times the identity on each qubit, so the product is i times i, which is minus the identity. A hidden-variable assignment could only produce plus one for this column, because it squares the values, so the assignment cannot reproduce the quantum prediction.",
    },
    id: "mermin-magic-square",
    name: "Mermin-Peres Magic Square",
    category: "quantum",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: {},
    visualType: "grid",
    run,
    pseudocode: [
        "build the nine two-qubit observables in a three by three square",
        "verify that observables in each row and column commute pairwise",
        "compute each row product: every row is plus the identity",
        "compute each column product: the last column is minus the identity",
        "try to assign a value plus or minus one to every cell",
        "each row forces the product of its three values to be plus one",
        "checking the columns shows no assignment matches all six products",
        "no classical assignment exists: the Mermin-Peres contradiction",
        "done: report the incompatible parities",
    ],
};

export default module;
