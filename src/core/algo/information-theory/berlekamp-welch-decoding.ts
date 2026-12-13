/**
 * berlekamp-welch-decoding.ts - Berlekamp-Welch Decoding
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Reed-Solomon decoding with up to t errors. A message is a polynomial m(x)
 * of degree below k, its codeword is c_i = m(x_i) at n distinct points, and
 * the received word is r_i = c_i except at a few corrupted positions. If at
 * most t <= (n - k) / 2 symbols are wrong, there is an error locator
 * E(x) = x^t + e_{t-1} x^{t-1} + ... + e_0 that vanishes on every error and a
 * polynomial Q(x) = m(x) E(x) of degree below k + t, so that
 *
 *   Q(x_i) = r_i E(x_i)   for every i.
 *
 * That is a linear system in the k + 2t unknown coefficients. Solving it
 * gives Q and E, and dividing Q by E recovers the message.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^3) for Gaussian elimination on n equations
 *   Space: O(n^2) for the augmented matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The grid is the augmented matrix, one row per received symbol and one
 *     column per unknown plus the right-hand side.
 *   - The pivot row and column are YELLOW (comparing); eliminated rows are
 *     BLUE (visited); the solved coefficients are GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

const FIELD = 7;
const XS = [0, 1, 2, 3, 4, 5, 6];

interface Error {
    position: number;
    delta: number;
}

interface Task {
    message: number[];
    errors: Error[];
}

const DEFAULT_TASK: Task = {
    message: [1, 2, 3],
    errors: [
        { position: 2, delta: 1 },
        { position: 5, delta: 5 },
    ],
};

const mod7 = (value: number): number => ((value % FIELD) + FIELD) % FIELD;

function inverse(value: number): number {
    const a = mod7(value);
    for (let b = 1; b < FIELD; b += 1) {
        if (mod7(a * b) === 1) return b;
    }
    return 0;
}

function encode(message: number[], x: number): number {
    let value = 0;
    for (let power = message.length - 1; power >= 0; power -= 1) {
        value = mod7(value * x + (message[power] ?? 0));
    }
    return value;
}

function normalize(input: unknown): Task {
    const task = (input as { message?: unknown; errors?: unknown } | null) ?? {};
    const message = Array.isArray(task.message)
        ? task.message.slice(0, 4).map((value) => mod7(Math.trunc(Number(value)) || 0))
        : [...DEFAULT_TASK.message];
    const rawErrors = Array.isArray(task.errors) ? task.errors : DEFAULT_TASK.errors;
    const seen = new Set<number>();
    const errors: Error[] = [];
    for (const entry of rawErrors as Array<{ position?: unknown; delta?: unknown }>) {
        const position = Math.trunc(Number(entry.position));
        const delta = mod7(Math.trunc(Number(entry.delta)) || 0);
        if (!Number.isInteger(position) || position < 0 || position >= XS.length) continue;
        if (seen.has(position) || delta === 0) continue;
        seen.add(position);
        errors.push({ position, delta });
    }
    return { message: message.length > 0 ? message : [...DEFAULT_TASK.message], errors };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { message, errors } = normalize(input);
    const k = message.length;
    const t = Math.floor((XS.length - k) / 2);
    const unknowns = k + 2 * t;
    const codeword = XS.map((x) => encode(message, x));
    const received = [...codeword];
    for (const error of errors) {
        received[error.position] = mod7((received[error.position] as number) + error.delta);
    }

    const matrix: number[][] = XS.map((x, index) => {
        const r = received[index] as number;
        const qCoeffs = Array.from({ length: k + t }, (_, power) => mod7(x ** power));
        const eCoeffs = Array.from({ length: t }, (_, power) => mod7(-r * x ** power));
        return [...qCoeffs, ...eCoeffs, mod7(r * x ** t)];
    });

    const pivotRow = new Array<number>(unknowns).fill(-1);
    let activeRow = -1;
    let activeCol = -1;
    const solution = new Array<number>(unknowns).fill(0);
    let quotient: number[] = [];
    let exact = false;
    let step = 0;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let row = 0; row < matrix.length; row += 1) {
            for (let col = 0; col <= unknowns; col += 1) {
                let state: EntityState = "idle";
                if (row === activeRow && col === activeCol) state = "comparing";
                else if (row === activeRow) state = "highlight";
                else if (pivotRow[col] === row) state = "sorted";
                else if (activeRow >= 0 && row > activeRow) state = "unvisited";
                else if (activeRow >= 0) state = "visited";
                entities.push({
                    id: `matrix-${row}-${col}`,
                    type: "cell",
                    label: String(matrix[row]?.[col] ?? 0),
                    value: matrix[row]?.[col] ?? 0,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col, rhs: col === unknowns },
                });
            }
        }
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                k,
                t,
                unknowns,
                received: [...received],
                codeword: [...codeword],
                matrix: matrix.map((row) => [...row]),
                pivotRow: [...pivotRow],
                solution: [...solution],
                quotient: [...quotient],
                exact,
                ...extra,
            },
        };
    };

    yield frame(
        `Received r = [${received.join(", ")}] at x = 0..6; message length k = ${k}, so t = ${t}.`,
        0,
    );
    yield frame(
        `E has degree ${t} with leading coefficient 1; Q has degree at most ${k + t - 1}; ${unknowns} unknowns.`,
        1,
    );

    for (let row = 0; row < matrix.length; row += 1) {
        activeRow = row;
        activeCol = unknowns;
        yield frame(
            `Row ${row} at x = ${row}: Q(${row}) = ${received[row]}·E(${row}), one equation per received symbol.`,
            2,
            { equation: row },
        );
    }

    let row = 0;
    for (let col = 0; col < unknowns && row < matrix.length; col += 1) {
        let pivot = -1;
        for (let candidate = row; candidate < matrix.length; candidate += 1) {
            if ((matrix[candidate]?.[col] ?? 0) !== 0) {
                pivot = candidate;
                break;
            }
        }
        if (pivot < 0) continue;
        if (pivot !== row) {
            const temp = matrix[row] as number[];
            matrix[row] = matrix[pivot] as number[];
            matrix[pivot] = temp;
        }
        activeRow = row;
        activeCol = col;
        yield frame(`Pivot on column ${col} using row ${row}.`, 3);

        const pivotValue = matrix[row]?.[col] ?? 0;
        const scale = inverse(pivotValue);
        if (scale !== 1) {
            matrix[row] = (matrix[row] as number[]).map((value) => mod7(value * scale));
            yield frame(`Scale row ${row} by ${scale} so the pivot becomes 1.`, 3);
        }
        for (let other = 0; other < matrix.length; other += 1) {
            if (other === row) continue;
            const factor = matrix[other]?.[col] ?? 0;
            if (factor === 0) continue;
            const pivotValues = matrix[row] as number[];
            matrix[other] = (matrix[other] as number[]).map((value, index) =>
                mod7(value - factor * (pivotValues[index] ?? 0)),
            );
            yield frame(`Eliminate column ${col} from row ${other} with factor ${factor}.`, 3);
        }
        pivotRow[col] = row;
        row += 1;
    }

    let inconsistent = false;
    for (const line of matrix) {
        if (line.slice(0, unknowns).every((value) => value === 0) && (line[unknowns] ?? 0) !== 0) {
            inconsistent = true;
        }
    }
    for (let col = 0; col < unknowns; col += 1) {
        const pivot = pivotRow[col] ?? -1;
        solution[col] = pivot >= 0 ? (matrix[pivot]?.[unknowns] ?? 0) : 0;
    }
    yield frame(
        inconsistent
            ? "The system is inconsistent, so the received word has more than t errors."
            : "The system is consistent, so Q and E exist.",
        4,
        { inconsistent },
    );

    const q = solution.slice(0, k + t);
    const e = [...solution.slice(k + t), 1];
    const remainder = [...q];
    quotient = new Array<number>(k).fill(0);
    for (let degree = q.length - 1; degree >= t; degree -= 1) {
        const coefficient = remainder[degree] ?? 0;
        quotient[degree - t] = coefficient;
        for (let j = 0; j <= t; j += 1) {
            const at = degree - t + j;
            remainder[at] = mod7((remainder[at] ?? 0) - coefficient * (e[j] ?? 0));
        }
    }
    exact = !inconsistent && remainder.slice(0, t).every((value) => value === 0);
    yield frame(
        exact
            ? `E divides Q exactly; the remainder is zero: [${remainder.slice(0, t).join(", ")}].`
            : "E does not divide Q, so no message is recovered.",
        5,
        { remainder: remainder.slice(0, t) },
    );

    yield frame(
        exact
            ? `The message is Q/E = [${quotient.join(", ")}].`
            : "No message can be recovered from this word.",
        6,
    );

    const corrected = exact ? XS.map((x) => encode(quotient, x)) : [...received];
    yield frame(
        exact
            ? `Done: recovered message [${quotient.join(", ")}] and corrected word [${corrected.join(", ")}].`
            : "Done: decoding failed.",
        7,
        {
            recovered: [...quotient],
            corrected,
            errorPositions: errors.map((error) => error.position),
        },
    );
}

const module: AlgorithmModule = {
    id: "berlekamp-welch-decoding",
    name: "Berlekamp-Welch Decoding",
    category: "information-theory",
    complexity: { time: "O(n^3)", space: "O(n^2)" },
    defaultInput: { message: [...DEFAULT_TASK.message], errors: DEFAULT_TASK.errors.map((error) => ({ ...error })) },
    visualType: "grid",
    run,
    pseudocode: [
        "receive r, choose message length k, and set t <- floor((n-k)/2)",
        "let E(x) have degree t and Q(x) have degree at most k+t-1",
        "for each received symbol i: Q(x_i) - r_i·E(x_i) = 0",
        "solve the linear system over GF(7) for the coefficients of Q and E",
        "if the system is inconsistent, the word has too many errors",
        "check that E divides Q with zero remainder",
        "recover the message as the coefficients of Q/E",
        "done: report the message and the corrected codeword",
    ],
    education: {
        intuition:
            "An error hides its location, but it also breaks a polynomial identity in a structured way. Multiply the unknown message polynomial by a locator that is zero exactly at the bad positions: the product matches the received values everywhere, including the errors. Both the product Q and the locator E are unknown, but the equations Q(x_i) = r_i E(x_i) are linear in their coefficients. Once solved, dividing Q by E cancels the locator and leaves the message.",
        invariants: [
            "At every non-error position E(x_i) is nonzero, so Q(x_i)/E(x_i) = m(x_i).",
            "Q = m·E holds exactly when there are at most t errors, because E can absorb all of them.",
            "The number of unknowns k + 2t is at most n when 2t <= n - k.",
            "Gaussian elimination preserves the solution set of the linear system.",
        ],
        correctness:
            "Suppose the true message m and the true locator E* of degree t exist. Then Q* = m·E* has degree below k + t and satisfies Q*(x_i) = r_i E*(x_i) at every i, so the true pair is one solution of the system. With n equations and k + 2t unknowns, and at most t errors, a nonzero solution for E must have the error positions among its roots: otherwise Q - r E would have too many zeros. Since deg E = t and there are at most t errors, E vanishes exactly on them, and Q/E = m at the n points, forcing Q/E = m as polynomials because deg(Q/E) < k <= n. Hence the recovered quotient is the true message.",
        complexityRationale:
            "The matrix has n rows and k + 2t + 1 columns, and Gaussian elimination performs O(n) pivots, each eliminating O(n) rows over O(n) columns, for O(n^3) arithmetic operations. The matrix itself holds O(n^2) field elements, and the polynomial division is O(n^2).",
        uses: [
            "Decoding Reed-Solomon codes in storage and communication",
            "Error correction in QR codes and deep-space links",
            "Secret sharing with error detection when shares are corrupted",
            "Teaching the algebraic view of list and unique decoding",
        ],
        references: [
            "E. Berlekamp and L. Welch, Error Correction of Algebraic Block Codes, US Patent 4,633,470, 1986",
            "F. MacWilliams and N. Sloane, The Theory of Error-Correcting Codes, Chapter 9",
            "R. Roth, Introduction to Coding Theory, Chapter 6",
        ],
        workedExample:
            "Take m(x) = 1 + 2x + 3x^2 over GF(7): the codeword at 0..6 is 1, 6, 3, 6, 1, 2, 2. Corrupting position 2 by +1 and position 5 by -2 gives r = 1, 6, 4, 6, 1, 0, 2. The system has 7 unknowns for the 5 coefficients of Q and the 2 lower coefficients of E. Solving and dividing Q by E returns 1 + 2x + 3x^2, and re-encoding it restores the original word.",
    },
};

export default module;
