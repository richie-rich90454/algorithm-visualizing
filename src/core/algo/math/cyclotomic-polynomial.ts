/**
 * cyclotomic-polynomial.ts - Compute the n-th cyclotomic polynomial.
 *
 * Phi_n is the monic polynomial whose roots are the primitive n-th roots of
 * unity. Since x^n - 1 factors as the product of Phi_d over all divisors d of
 * n, the polynomial can be recovered by dividing x^n - 1 by Phi_d for every
 * proper divisor d, smallest first.
 *
 *   Time:  O(n^2) polynomial operations for the divisors of n
 *   Space: O(n) coefficient arrays plus the memo table
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface DivisionStep {
    remainder: number[];
    quotient: number[];
    degree: number;
    coefficient: number;
}

const memo = new Map<number, number[]>();

function properDivisors(n: number): number[] {
    const list: number[] = [];
    for (let d = 1; d < n; d += 1) if (n % d === 0) list.push(d);
    return list;
}

function divideTrace(dividend: number[], divisor: number[]): { quotient: number[]; remainder: number[]; steps: DivisionStep[] } {
    const remainder = dividend.slice();
    const size = Math.max(0, dividend.length - divisor.length + 1);
    const quotient = new Array<number>(size).fill(0);
    const steps: DivisionStep[] = [];
    const lead = divisor[divisor.length - 1] ?? 1;
    for (let degree = size - 1; degree >= 0; degree -= 1) {
        const coefficient = Math.round((remainder[degree + divisor.length - 1] ?? 0) / lead);
        quotient[degree] = coefficient;
        for (let j = 0; j < divisor.length; j += 1) {
            remainder[degree + j] = (remainder[degree + j] ?? 0) - coefficient * (divisor[j] ?? 0);
        }
        steps.push({ remainder: remainder.slice(), quotient: quotient.slice(), degree, coefficient });
    }
    return { quotient, remainder, steps };
}

function cyclotomic(n: number): number[] {
    const cached = memo.get(n);
    if (cached) return cached;
    if (n === 1) {
        const first = [-1, 1];
        memo.set(1, first);
        return first;
    }
    let poly = new Array<number>(n + 1).fill(0);
    poly[0] = -1;
    poly[n] = 1;
    for (const d of properDivisors(n)) poly = divideTrace(poly, cyclotomic(d)).quotient;
    memo.set(n, poly);
    return poly;
}

function polyText(poly: number[]): string {
    const parts: string[] = [];
    for (let degree = poly.length - 1; degree >= 0; degree -= 1) {
        const coefficient = poly[degree] ?? 0;
        if (coefficient === 0) continue;
        const magnitude = Math.abs(coefficient);
        const power = degree === 0 ? "" : degree === 1 ? "x" : `x^${degree}`;
        const term = power === "" ? `${magnitude}` : magnitude === 1 ? power : `${magnitude}${power}`;
        parts.push(`${coefficient < 0 ? "-" : parts.length > 0 ? "+" : ""}${term}`);
    }
    return parts.length > 0 ? parts.join(" ") : "0";
}

function cell(row: number, col: number, label: string, state: EntityState, meta: Record<string, number | string | boolean> = {}): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell",
        label,
        value: label,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col, ...meta },
    };
}

function rowOf(entities: VisualEntity[], row: number, poly: number[], active: number): void {
    if (poly.length === 0) {
        entities.push(cell(row, 0, "empty", "idle"));
        return;
    }
    poly.forEach((coefficient, degree) => {
        entities.push(cell(row, degree, String(coefficient), degree === active ? "active" : "sorted", { degree }));
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    const requested = typeof task.n === "number" && Number.isFinite(task.n) ? Math.trunc(task.n) : 12;
    const n = Math.max(1, Math.min(60, requested));
    let currentPoly = n === 1 ? [-1, 1] : (() => {
        const poly = new Array<number>(n + 1).fill(0);
        poly[0] = -1;
        poly[n] = 1;
        return poly;
    })();
    let divisorPoly: number[] = [];
    let quotientPoly: number[] = [];
    let step = 0;

    const frame = (description: string, line: number, extra: VisualFrame["meta"] = {}, active = -1): VisualFrame => {
        const entities: VisualEntity[] = [];
        rowOf(entities, 0, currentPoly, active);
        rowOf(entities, 1, divisorPoly, -1);
        rowOf(entities, 2, quotientPoly, active);
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                n,
                current: currentPoly.slice(),
                divisor: divisorPoly.slice(),
                quotient: quotientPoly.slice(),
                ...extra,
            },
        };
    };

    yield frame(n === 1 ? "n = 1 is the base case: Phi_1 = x - 1." : `Compute Phi_${n}.`, 0);
    step += 1;
    yield frame(`Start from x^${n} - 1 = ${polyText(currentPoly)}.`, 1);
    step += 1;

    const divisors = n === 1 ? [] : properDivisors(n);
    yield frame(`The proper divisors of ${n} are ${divisors.join(", ") || "none"}.`, 2, { divisors });
    step += 1;

    for (const d of divisors) {
        divisorPoly = cyclotomic(d);
        quotientPoly = [];
        yield frame(`Divide by Phi_${d} = ${polyText(divisorPoly)}.`, 3, { divisor: d });
        step += 1;
        const { quotient, steps } = divideTrace(currentPoly, divisorPoly);
        yield frame(`Long division of ${polyText(currentPoly)} by ${polyText(divisorPoly)}.`, 4);
        step += 1;
        for (const division of steps) {
            currentPoly = division.remainder;
            quotientPoly = division.quotient;
            yield frame(
                `Subtract ${division.coefficient} * ${polyText(divisorPoly)} at degree ${division.degree}, leaving ${polyText(division.remainder)}.`,
                5,
                { degree: division.degree, coefficient: division.coefficient },
                division.degree,
            );
            step += 1;
            yield frame(`Set quotient coefficient ${division.degree} to ${division.coefficient}.`, 6, { degree: division.degree }, division.degree);
            step += 1;
        }
        currentPoly = quotient;
        quotientPoly = quotient;
    }

    yield frame(`Done: Phi_${n} = ${polyText(currentPoly)}.`, 7, { polynomial: currentPoly.slice() });
}

const module: AlgorithmModule = {
    id: "cyclotomic-polynomial",
    name: "Cyclotomic Polynomial",
    category: "math",
    complexity: { time: "O(n^2)", space: "O(n)" },
    defaultInput: { n: 12 },
    visualType: "grid",
    run,
    pseudocode: [
        "if n = 1, return x - 1",
        "otherwise start with x^n - 1",
        "list the proper divisors of n in increasing order",
        "for each divisor d",
        "divide the current polynomial exactly by Phi_d",
        "subtract the matching multiple of Phi_d from the leading term",
        "keep the quotient coefficient",
        "done: the quotient is Phi_n",
    ],
    education: {
        intuition:
            "The n-th roots of unity split into groups by their exact order, and each group is the root set of one cyclotomic polynomial. Multiplying all of them over the divisors of n rebuilds x^n - 1, so peeling off the factors for the proper divisors leaves Phi_n. Long division is exact because each proper factor divides the remaining polynomial.",
        invariants: [
            "The current polynomial always equals the product of Phi_d for the divisors d not yet divided out.",
            "The divisor is monic, so every quotient coefficient is an integer.",
            "After each divisor the remainder is zero.",
        ],
        correctness:
            "The identity x^n - 1 = product of Phi_d over d dividing n holds because every n-th root of unity has a unique exact order d dividing n. Dividing by the proper factors in turn therefore leaves exactly Phi_n. Polynomial long division is exact when the divisor divides the dividend, and it is here by induction, so the final quotient is Phi_n and no rounding remains.",
        complexityRationale:
            "The divisors of n number at most d(n), and dividing a degree-n polynomial by a divisor of degree k costs O(nk). Summed over the divisors this is O(n^2) in the worst case. Each quotient and remainder is a coefficient array of length at most n, and the memo stores one array per divisor needed, giving O(n) space for the default n.",
        uses: [
            "Factoring x^n - 1 over the integers",
            "Constructing finite fields GF(p^k)",
            "Error-correcting codes built on cyclotomic cosets",
            "Symbolic algebra systems",
        ],
        references: [
            "Lang, S. Algebra, Springer, 2002",
            "Dummit, D. and Foote, R. Abstract Algebra, Wiley, 2004",
            "OEIS Foundation, sequences A013595 and A013596 for cyclotomic coefficients",
        ],
        workedExample:
            "For n = 12 the proper divisors are 1, 2, 3, 4, 6. Dividing x^12 - 1 by Phi_1, Phi_2, Phi_3, Phi_4, and Phi_6 leaves Phi_12 = x^4 - x^2 + 1, whose roots are the primitive twelfth roots of unity.",
    },
};

export default module;
