/**
 * bostan-mori.ts - Nth Coefficient of a Rational Generating Function.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given polynomials P and Q and an index n, find [x^n] P(x)/Q(x). Bostan and
 * Mori's algorithm halves n at every step. Writing Q(-x) lets
 *
 *     P/Q = P Q(-x) / (Q Q(-x))
 *
 * where the new denominator is even, so only even powers survive. The parity
 * of n then decides whether the even or the odd coefficients of the numerator
 * are kept. After log n steps n is zero and the answer is P(0)/Q(0).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(M(d) log n) for degree d and multiplication cost M(d)
 *   Space: O(d) for the working polynomials
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 is P, row 1 is Q, row 2 is S = P Q(-x), row 3 is T = Q Q(-x).
 *   - Coefficients of the polynomial being updated are YELLOW (comparing).
 *   - Kept coefficients are GREEN (sorted); discarded ones are dimmed (idle).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The denominator keeps its constant term, so Q(0) is never zero.
 *   - The degree of the denominator never grows.
 *   - The final quotient is the exact coefficient.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function trim(poly: number[]): number[] {
    let end = poly.length;
    while (end > 1 && poly[end - 1] === 0) end -= 1;
    return poly.slice(0, end);
}

function multiply(a: number[], b: number[]): number[] {
    const out = new Array<number>(a.length + b.length - 1).fill(0);
    for (let i = 0; i < a.length; i += 1) {
        for (let j = 0; j < b.length; j += 1) out[i + j] = (out[i + j] as number) + (a[i] as number) * (b[j] as number);
    }
    return trim(out);
}

function gcd(a: number, b: number): number {
    let x = Math.abs(a);
    let y = Math.abs(b);
    while (y !== 0) {
        const r = x % y;
        x = y;
        y = r;
    }
    return x || 1;
}

interface PolynomialRow {
    name: string;
    values: number[];
    kept: boolean[];
}

function cell(id: string, label: string, row: number, col: number, state: EntityState): VisualEntity {
    return {
        id,
        type: "cell" as const,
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
    const task = (input as { p?: number[]; q?: number[]; n?: number } | null) ?? {};
    const pInput = Array.isArray(task.p) && task.p.length > 0 ? task.p.map((value) => Math.trunc(Number(value))) : [1];
    const qInput = Array.isArray(task.q) && task.q.length > 0 ? task.q.map((value) => Math.trunc(Number(value))) : [1, -1, -1];
    let n = Math.max(0, Math.min(60, typeof task.n === "number" ? Math.trunc(task.n) : 10));

    let P = trim(pInput);
    let Q = trim(qInput);
    if ((Q[0] ?? 0) === 0) Q = [1, ...Q.slice(1)];

    let S: number[] = [];
    let T: number[] = [];
    let parity = 0;
    let step = 0;
    let numerator = P[0] ?? 0;
    let denominator = Q[0] ?? 1;

    const frame = (line: number, description: string): VisualFrame => {
        const currentParity = n % 2;
        const rows: PolynomialRow[] = [
            { name: "P", values: P, kept: P.map(() => true) },
            { name: "Q", values: Q, kept: Q.map(() => true) },
            { name: "S", values: S, kept: S.map((_, index) => index % 2 === currentParity) },
            { name: "T", values: T, kept: T.map((_, index) => index % 2 === 0) },
        ];
        const entities: VisualEntity[] = [];
        rows.forEach((row, rowIndex) => {
            if (row.values.length === 0) return;
            entities.push(cell(`label-${rowIndex}`, row.name, rowIndex, 0, "active"));
            row.values.forEach((value, col) => {
                const kept = row.kept[col] === true;
                entities.push(
                    cell(
                        `poly-${rowIndex}-${col}`,
                        `${value}`,
                        rowIndex,
                        col + 1,
                        rowIndex <= 1 ? "comparing" : kept ? "sorted" : "idle",
                    ),
                );
            });
        });
        const result: VisualFrame = {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                p: [...P],
                q: [...Q],
                s: [...S],
                t: [...T],
                n,
                parity,
                numerator,
                denominator,
                value: denominator === 0 ? 0 : numerator / denominator,
            },
        };
        step += 1;
        return result;
    };

    yield frame(0, `Read P = [${P.join(", ")}], Q = [${Q.join(", ")}], and n = ${n}.`);

    while (n > 0) {
        yield frame(1, `n = ${n} is positive, so reduce it.`);

        const Qneg = Q.map((coefficient, index) => (index % 2 === 1 ? -coefficient : coefficient));
        yield frame(2, `Q(-x) = [${Qneg.join(", ")}].`);

        S = multiply(P, Qneg);
        yield frame(3, `S = P * Q(-x) = [${S.join(", ")}].`);

        T = multiply(Q, Qneg);
        yield frame(4, `T = Q * Q(-x) = [${T.join(", ")}].`);

        parity = n % 2;
        P = trim(S.filter((_, index) => index % 2 === parity));
        yield frame(5, `n is ${parity === 0 ? "even" : "odd"}: keep the ${parity === 0 ? "even" : "odd"} coefficients of S, P = [${P.join(", ")}].`);

        Q = trim(T.filter((_, index) => index % 2 === 0));
        yield frame(6, `Keep the even coefficients of T, Q = [${Q.join(", ")}].`);

        n = Math.floor(n / 2);
        yield frame(7, `Halve n to ${n}.`);
    }

    numerator = P[0] ?? 0;
    denominator = Q[0] ?? 1;
    if (denominator < 0) {
        numerator = -numerator;
        denominator = -denominator;
    }
    const divisor = gcd(numerator, denominator);
    numerator /= divisor;
    denominator /= divisor;
    yield frame(8, `Done: the coefficient is ${numerator}/${denominator}.`);
}

const module: AlgorithmModule = {
    id: "bostan-mori",
    name: "Bostan-Mori Coefficient",
    category: "math",
    complexity: { time: "O(M(d) log n)", space: "O(d)" },
    defaultInput: { p: [1], q: [1, -1, -1], n: 10 },
    visualType: "grid",
    run,
    pseudocode: [
        "read the numerator P, denominator Q, and index n",
        "while n > 0",
        "form Q(-x) by negating the odd-degree coefficients of Q",
        "multiply S = P * Q(-x)",
        "multiply T = Q * Q(-x)",
        "keep the even or odd coefficients of S according to the parity of n",
        "keep the even coefficients of T as the new Q",
        "halve n and shift the index",
        "done: return P[0] / Q[0]",
    ],
    education: {
        intuition:
            "Extracting one coefficient from a rational series looks like it needs n steps of recurrence, but the parity trick halves the index instead. Multiplying numerator and denominator by Q(-x) makes the denominator even, so every other power cancels. Choosing the matching parity in the numerator leaves an equivalent problem with half the index, and after log n rounds only the constant terms matter.",
        invariants: [
            "P/Q equals the original series at every step.",
            "Q(0) stays nonzero because Q(0)Q(-0) = Q(0)^2.",
            "The degree of Q never increases.",
        ],
        correctness:
            "The identity P/Q = P Q(-x) / (Q Q(-x)) holds wherever Q is nonzero. Since Q(x) Q(-x) is an even polynomial, it is a polynomial in x^2, and the coefficient of x^n in the numerator over that denominator is the coefficient of x^(n mod 2) in P Q(-x) over the halved denominator. Induction on n shows the loop preserves [x^n] P/Q, so when n reaches zero the answer is P(0)/Q(0).",
        complexityRationale:
            "Each round performs two polynomial multiplications of degree at most the degree of Q, costing M(d), and there are log n rounds because n halves. The working arrays hold O(d) coefficients, so space is O(d) beyond the frames.",
        uses: [
            "Fast extraction of recurrence terms",
            "Counting combinatorial objects from generating functions",
            "Randomized algorithms that need one coefficient of a huge rational series",
        ],
        references: [
            "Bostan and Mori, A Simple and Fast Algorithm for Computing the N-th Term of a Linearly Recurrent Sequence, 2020",
            "Bostan, Gaudry and Schost, Linear Recurrences with Polynomial Coefficients and Application to Integer Factorization, 2007",
        ],
        workedExample:
            "For P = 1, Q = 1 - x - x^2, and n = 10, the series is the Fibonacci generating function, so [x^10] equals F(11) = 89. The first round computes Q(-x) = 1 + x - x^2, S = 1 + x - x^2, and T = 1 - 3x^2 + x^4; n is even, so P becomes [1, -1] and Q becomes [1, -3, 1] with n = 5, and the halving continues.",
    },
};

export default module;
