/**
 * xor-sat.ts - XOR-SAT by Gaussian Elimination
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * XOR-SAT asks whether a system of equations over GF(2) has a solution. Each
 * equation is a parity constraint "x_a XOR x_b XOR ... = rhs". Because XOR is
 * addition modulo 2, the whole system is a linear system over the two-element
 * field, and ordinary Gaussian elimination decides it: row-reduce the
 * augmented matrix, look for a row of the form 0 = 1, then read a solution off
 * the pivot rows with the free variables set to zero.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m * n^2) for m equations over n variables
 *   Space: O(m * n) for the augmented matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The pivot cell is YELLOW (pivot).
 *   - A row being XORed into is PINK (highlight).
 *   - A contradictory row is RED (error).
 *   - Pivot entries that determine the solution turn GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - XOR-SAT is in P, unlike general SAT; it is the tractable cousin of CNF.
 *   - A system has 0, 1, or 2^(n - rank) solutions.
 *   - Elimination over GF(2) uses XOR instead of subtraction.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Equation {
    coefficients: number[];
    rhs: number;
}

function makeCells(
    matrix: number[][],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    matrix.forEach((row, r) => {
        row.forEach((value, c) => {
            const id = `cell-${r}-${c}`;
            cells.push({
                id,
                type: "cell" as const,
                label: String(value),
                value,
                state: states.get(id) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col: c, rhs: c === row.length - 1 },
            });
        });
    });
    return cells;
}

/**
 * The XOR-SAT generator.
 *
 * @param input The system: `{ variables, equations }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { variables?: number; equations?: Equation[] } | null) ?? {};
    const equations = Array.isArray(task.equations) ? (task.equations as Equation[]) : null;
    const n = Math.max(
        0,
        Math.min(64, Math.floor(typeof task.variables === "number" ? task.variables : 4)),
    );
    const defaultEquations: Equation[] = equations ?? [
        { coefficients: [1, 1, 0, 1], rhs: 1 },
        { coefficients: [0, 1, 1, 0], rhs: 0 },
        { coefficients: [1, 0, 1, 1], rhs: 1 },
        { coefficients: [1, 1, 1, 0], rhs: 0 },
    ];
    const m = defaultEquations.length;

    const matrix: number[][] = defaultEquations.map((equation) => {
        const row = new Array<number>(n + 1).fill(0);
        for (let c = 0; c < n; c += 1) row[c] = (equation.coefficients[c] ?? 0) & 1;
        row[n] = equation.rhs & 1;
        return row;
    });

    let step = 0;
    let eliminations = 0;
    const pivotColumns: number[] = [];
    let rank = 0;

    yield {
        stepNumber: step,
        entities: makeCells(matrix),
        edges: [],
        description: `System of ${m} XOR equation(s) over ${n} variable(s), as an augmented matrix.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { rows: m, variables: n },
    };
    step += 1;

    for (let col = 0; col < n && rank < m; col += 1) {
        let pivot = -1;
        for (let r = rank; r < m; r += 1) {
            if (matrix[r]?.[col] === 1) {
                pivot = r;
                break;
            }
        }
        if (pivot === -1) continue;

        const chooseStates = new Map<string, EntityState>([[`cell-${pivot}-${col}`, "pivot"]]);
        yield {
            stepNumber: step,
            entities: makeCells(matrix, chooseStates),
            edges: [],
            description: `Column ${col}: row ${pivot} has a leading 1 and becomes the pivot.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { column: col, rank },
        };
        step += 1;

        if (pivot !== rank) {
            const tmp = matrix[rank] as number[];
            matrix[rank] = matrix[pivot] as number[];
            matrix[pivot] = tmp;
        }
        const swapStates = new Map<string, EntityState>();
        for (let c = col; c <= n; c += 1) swapStates.set(`cell-${rank}-${c}`, "comparing");
        yield {
            stepNumber: step,
            entities: makeCells(matrix, swapStates),
            edges: [],
            description:
                pivot === rank
                    ? `Pivot row ${pivot} is already at position ${rank}.`
                    : `Swap row ${pivot} into position ${rank}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { column: col, rank },
        };
        step += 1;

        let eliminated = 0;
        for (let r = 0; r < m; r += 1) {
            if (r === rank) continue;
            if (matrix[r]?.[col] !== 1) continue;
            for (let c = col; c <= n; c += 1) {
                matrix[r]![c] = (matrix[r]![c] as number) ^ (matrix[rank]![c] as number);
            }
            eliminated += 1;
            eliminations += 1;

            const states = new Map<string, EntityState>();
            for (let c = col; c <= n; c += 1) states.set(`cell-${r}-${c}`, "highlight");
            states.set(`cell-${rank}-${col}`, "pivot");
            yield {
                stepNumber: step,
                entities: makeCells(matrix, states),
                edges: [],
                description: `XOR row ${rank} into row ${r} to clear column ${col}.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { column: col, eliminated },
            };
            step += 1;
        }

        if (eliminated === 0) {
            yield {
                stepNumber: step,
                entities: makeCells(matrix),
                edges: [],
                description: `No other row needed clearing in column ${col}.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { column: col, eliminated },
            };
            step += 1;
        }

        pivotColumns.push(col);
        rank += 1;
    }

    let inconsistent = false;
    let badRow = -1;
    for (let r = 0; r < m; r += 1) {
        const row = matrix[r] as number[];
        let allZero = true;
        for (let c = 0; c < n; c += 1) {
            if (row[c] !== 0) {
                allZero = false;
                break;
            }
        }
        if (allZero && row[n] === 1) {
            inconsistent = true;
            badRow = r;
            break;
        }
    }

    const checkStates = new Map<string, EntityState>();
    if (inconsistent) {
        for (let c = 0; c <= n; c += 1) checkStates.set(`cell-${badRow}-${c}`, "error");
    }
    yield {
        stepNumber: step,
        entities: makeCells(matrix, checkStates),
        edges: [],
        description: inconsistent
            ? `Row ${badRow} reads 0 = 1 - the system has no solution.`
            : "No row reduces to 0 = 1 - the system is consistent.",
        codeLineNumber: 4,
        layout: "grid",
        meta: { inconsistent, rank },
    };
    step += 1;

    const solution: number[] | null = inconsistent ? null : new Array<number>(n).fill(0);
    if (solution !== null) {
        for (let r = 0; r < rank; r += 1) {
            const col = pivotColumns[r] as number;
            solution[col] = matrix[r]?.[n] ?? 0;
        }
    }
    const assignStates = new Map<string, EntityState>();
    if (solution !== null) {
        for (let r = 0; r < rank; r += 1)
            assignStates.set(`cell-${r}-${pivotColumns[r]}`, "sorted");
    }
    yield {
        stepNumber: step,
        entities: makeCells(matrix, assignStates),
        edges: [],
        description:
            solution === null
                ? "No assignment can be built because the system is inconsistent."
                : `Set the ${n - rank} free variable(s) to 0 and read the pivots.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { solution },
    };
    step += 1;

    const freeVariables = n - rank;
    yield {
        stepNumber: step,
        entities: makeCells(matrix),
        edges: [],
        description:
            solution === null
                ? `Done: unsatisfiable after ${eliminations} elimination(s).`
                : `Done: satisfiable with ${2 ** freeVariables} solution(s); rank ${rank}, free ${freeVariables}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: {
            satisfiable: solution !== null,
            rank,
            freeVariables,
            solution,
            solutionCount: solution === null ? 0 : 2 ** freeVariables,
        },
    };
}

/** The XOR-SAT module, registered with the engine. */
const module: AlgorithmModule = {
    id: "xor-sat",
    name: "XOR-SAT (Gaussian Elimination)",
    category: "searching",
    complexity: { time: "O(m n^2)", space: "O(m n)" },
    defaultInput: {
        variables: 4,
        equations: [
            { coefficients: [1, 1, 0, 1], rhs: 1 },
            { coefficients: [0, 1, 1, 0], rhs: 0 },
            { coefficients: [1, 0, 1, 1], rhs: 1 },
            { coefficients: [1, 1, 1, 0], rhs: 0 },
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "start: build the augmented matrix over GF(2)",
        "for each column: choose a row with a 1 as the pivot",
        "swap the pivot row into position",
        "XOR the pivot row into every other row with a 1 in that column",
        "check for a row 0 = 1; if found, the system is inconsistent",
        "set free variables to 0 and read each pivot variable from its row",
        "done: return a solution or report no solution",
    ],
    education: {
        intuition:
            "XOR is addition modulo 2, so parity constraints are linear equations over the field with two elements. Row reduction removes variables one column at a time, exactly as it does for real numbers, and the reduced rows hand back the solution directly.",
        invariants: [
            "Each row of the matrix is equivalent to the original equation it came from.",
            "Rows above and below a pivot have a 0 in the pivot column after elimination.",
        ],
        correctness:
            "XORing one equation into another preserves the solution set because a = b and c = d imply (a XOR c) = (b XOR d). At the end, a row 0 = 1 is a contradiction, while otherwise each pivot row expresses its pivot variable in terms of free variables, so setting free variables to 0 yields a valid assignment.",
        complexityRationale:
            "There are at most n pivot columns and each elimination touches O(m n) entries, giving O(m n^2) time and O(m n) space.",
        uses: [
            "Parity-check and LDPC decoding",
            "Cryptanalysis of linear components",
            "The tractable fragment of SAT used in theory and practice",
        ],
        references: [
            "Biere et al., Handbook of Satisfiability, IOS Press, 2009",
            "Lidl and Niederreiter, Finite Fields, Cambridge University Press",
        ],
        workedExample:
            "For x1 XOR x2 = 1 and x1 = 0, elimination clears x1 from the first row, leaving x2 = 1. The solution is x1 = 0, x2 = 1.",
    },
};

export default module;
