/**
 * newton-identities.ts - Elementary symmetric polynomials from power sums.
 *
 * Given numbers x1..xn, let pk = x1^k + ... + xn^k and let ek be the k-th
 * elementary symmetric polynomial (the sum of all products of k distinct
 * values). Newton's identities connect the two families:
 *
 *   k * ek = sum over i = 1..k of (-1)^(i-1) * e(k-i) * pi
 *
 * Computing the power sums and then sweeping k upward fills the whole table in
 * O(n^2), which is exactly the coefficient list of (x - x1)(x - x2)...(x - xn).
 *
 * Time:  O(n^2)
 * Space: O(n)
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Round a display value to four decimals. */
function show(value: number): string {
    const rounded = Math.round(value * 10000) / 10000;
    return Object.is(rounded, -0) ? "0" : String(rounded);
}

/** One drawable table cell. */
function C(row: number, col: number, label: string, state: EntityState): VisualEntity {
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
        metadata: { row, col },
    };
}

/** The Newton identities generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { roots?: number[] } | null) ?? {};
    const roots = (Array.isArray(task.roots) ? task.roots : [1, 2, 3])
        .filter((value) => Number.isFinite(value))
        .slice(0, 12);
    const n = roots.length;

    const p: number[] = new Array(n + 1).fill(0);
    const e: number[] = new Array(n + 1).fill(0);
    e[0] = 1;
    let step = 0;
    let activeK = 0;
    let activeI = 0;
    let total = 0;
    let term = 0;

    const frame = (
        codeLineNumber: number,
        description: string,
        extra: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let col = 0; col < n; col += 1) {
            entities.push(
                C(0, col, show(roots[col] as number), col === activeI - 1 ? "comparing" : "idle"),
            );
        }
        for (let k = 1; k <= n; k += 1) {
            entities.push(
                C(
                    1,
                    k - 1,
                    k <= activeK ? show(p[k] as number) : "",
                    k === activeK ? "comparing" : "idle",
                ),
            );
            entities.push(
                C(
                    2,
                    k - 1,
                    k <= activeK ? show(e[k] as number) : "",
                    k === activeK ? "highlight" : "idle",
                ),
            );
        }
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                k: activeK,
                i: activeI,
                term: Math.round(term * 10000) / 10000,
                total: Math.round(total * 10000) / 10000,
                p: p.map((value) => Math.round(value * 10000) / 10000),
                e: e.map((value) => Math.round(value * 10000) / 10000),
                ...extra,
            },
        };
    };

    yield frame(0, `Read ${n} root(s) and set e0 = 1.`);

    for (let k = 1; k <= n; k += 1) {
        let sum = 0;
        for (const root of roots) {
            sum += root ** k;
        }
        p[k] = sum;
        activeK = k;
        yield frame(1, `Power sum p${k} = ${show(sum)}.`);
    }

    for (let k = 1; k <= n; k += 1) {
        activeK = k;
        yield frame(2, `Compute e${k} using Newton's identity.`);
        total = 0;
        for (let i = 1; i <= k; i += 1) {
            activeI = i;
            yield frame(3, `Consider i = ${i} in the sum for e${k}.`);
            const sign = i % 2 === 1 ? 1 : -1;
            term = sign * (e[k - i] as number) * (p[i] as number);
            yield frame(4, `term = (-1)^(i-1) * e${k - i} * p${i} = ${show(term)}.`);
            total += term;
            yield frame(5, `Running total is ${show(total)}.`);
        }
        e[k] = total / k;
        activeI = 0;
        yield frame(6, `e${k} = ${show(total)} / ${k} = ${show(e[k] as number)}.`);
    }

    yield frame(7, `Done: elementary symmetric polynomials [${e.map(show).join(", ")}].`, {
        final: true,
    });
}

/** The Newton identities module. */
const module: AlgorithmModule = {
    id: "newton-identities",
    name: "Newton's Identities",
    category: "math",
    complexity: { time: "O(n^2)", space: "O(n)" },
    defaultInput: { roots: [1, 2, 3] },
    visualType: "grid",
    run,
    pseudocode: [
        "read the n roots and set e0 = 1",
        "for k = 1 to n, compute the power sum pk = sum of root^k",
        "for k = 1 to n:",
        "accumulate over i = 1..k:",
        "term = (-1)^(i-1) * e[k-i] * p[i]",
        "add the term to the running total",
        "e[k] = total / k",
        "done: report the elementary symmetric polynomials",
    ],
    education: {
        intuition:
            "Expanding (x - x1)...(x - xn) gives coefficients that are exactly the elementary symmetric polynomials. The power sums are cheap to compute from the roots, and Newton's identities convert them into those coefficients one degree at a time, each using only earlier results.",
        invariants: [
            "Before computing e[k], all e[0..k-1] and all p[1..n] are already correct.",
            "The running total after i terms equals the partial Newton sum for that i.",
            "e[0] stays equal to 1 throughout.",
        ],
        correctness:
            "Newton's identity k*ek = sum_i (-1)^(i-1) e(k-i) pi is a polynomial identity derived from the derivative of the generating product. By induction on k, the algorithm has the correct earlier e values, so each inner loop computes the right-hand side exactly, and dividing by k gives ek. The final list is the coefficient vector of the monic polynomial with the given roots.",
        complexityRationale:
            "The power sums cost O(n^2) in the naive form. The double loop for e runs 1 + 2 + ... + n = O(n^2) multiplications. Only two arrays of length n are stored, so space is O(n).",
        uses: [
            "Recovering a polynomial from its roots or power sums",
            "Computing characteristic polynomials from traces",
            "Converting between symmetric function bases",
        ],
        references: [
            "Newton, Arithmetica Universalis, 1707",
            "Macdonald, Symmetric Functions and Hall Polynomials, Chapter 1",
        ],
        workedExample:
            "For roots 1, 2, 3 the power sums are p1 = 6, p2 = 14, p3 = 36. Then e1 = p1 = 6, 2 e2 = e1 p1 - p2 = 36 - 14 = 22 so e2 = 11, and 3 e3 = e2 p1 - e1 p2 + p3 = 66 - 84 + 36 = 18 so e3 = 6. These match (x-1)(x-2)(x-3) = x^3 - 6x^2 + 11x - 6.",
    },
};

export default module;
