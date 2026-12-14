/**
 * pell-equation.ts - Fundamental Solution of x^2 - D y^2 = 1.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * For a positive nonsquare D the equation x^2 - D y^2 = 1 (Pell's equation)
 * has infinitely many solutions, all generated from the smallest one. The
 * continued fraction of sqrt(D) is periodic, and its convergents p/q satisfy
 * p^2 - D q^2 = +/-1; the first convergent with residue +1 is the fundamental
 * solution. The module walks the continued fraction using the standard
 * (m, d, a) recurrence.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(period of sqrt(D)) convergents, each O(1)
 *   Space: O(1) beyond the frames
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each grid row is one convergent p/q with its residue p^2 - D q^2.
 *   - The current convergent is YELLOW (comparing).
 *   - Rows with residue +1 or -1 are BLUE (active); the solution row is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every convergent satisfies |p^2 - D q^2| = 1 or is a partial step toward it.
 *   - The fundamental solution is unique for a given D.
 *   - Perfect-square D has no nontrivial solution.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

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

interface Convergent {
    a: number;
    p: bigint;
    q: bigint;
    residue: bigint;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { d?: number } | null) ?? {};
    const raw = typeof task.d === "number" ? Math.trunc(task.d) : 13;
    const D = Math.max(2, Math.min(997, raw));
    const a0 = Math.floor(Math.sqrt(D));

    const convergents: Convergent[] = [];
    let step = 0;
    const meta = {
        d: D,
        a0,
        solved: false,
        p: "0",
        q: "0",
        residue: "0",
        iterations: 0,
    };

    const frame = (line: number, description: string, focus: number): VisualFrame => {
        const entities: VisualEntity[] = [];
        convergents.forEach((entry, row) => {
            const values: Array<[string, string]> = [
                ["a", `${entry.a}`],
                ["p", entry.p.toString()],
                ["q", entry.q.toString()],
                ["p^2-Dq^2", entry.residue.toString()],
            ];
            values.forEach(([name, value], col) => {
                const state: EntityState =
                    entry.residue === 1n
                        ? "sorted"
                        : row === focus
                            ? "comparing"
                            : entry.residue === -1n
                                ? "active"
                                : "idle";
                entities.push(cell(`conv-${row}-${col}`, `${name}=${value}`, row, col, state));
            });
        });
        entities.push(cell("summary-d", `D=${D}`, convergents.length, 0, "idle"));
        entities.push(cell("summary-a0", `a0=${a0}`, convergents.length, 1, "idle"));
        entities.push(cell("summary-p", `x=${meta.p}`, convergents.length, 2, "highlight"));
        entities.push(cell("summary-q", `y=${meta.q}`, convergents.length, 3, "highlight"));
        const result: VisualFrame = {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                d: D,
                a0,
                solved: meta.solved,
                p: meta.p,
                q: meta.q,
                residue: meta.residue,
                iterations: meta.iterations,
                convergentCount: convergents.length,
            },
        };
        step += 1;
        return result;
    };

    yield frame(0, `Solve x^2 - ${D} y^2 = 1 with a0 = floor(sqrt(${D})) = ${a0}.`, -1);

    if (a0 * a0 === D) {
        yield frame(7, `${D} is a perfect square, so no nontrivial solution exists.`, -1);
        return;
    }

    let m = 0;
    let d = 1;
    let a = a0;
    let pPrev2 = 0n;
    let pPrev1 = 1n;
    let qPrev2 = 1n;
    let qPrev1 = 0n;

    const cap = 200;
    for (let iteration = 0; iteration < cap; iteration += 1) {
        meta.iterations = iteration + 1;
        yield frame(1, `Continued fraction step ${iteration + 1} with partial quotient a = ${a}.`, convergents.length);

        const bigA = BigInt(a);
        const p = bigA * pPrev1 + pPrev2;
        const q = bigA * qPrev1 + qPrev2;
        const residue = p * p - BigInt(D) * q * q;
        convergents.push({ a, p, q, residue });
        meta.p = p.toString();
        meta.q = q.toString();
        meta.residue = residue.toString();
        yield frame(2, `Convergent ${p}/${q}.`, convergents.length - 1);

        if (residue === 1n) {
            meta.solved = true;
            yield frame(3, `Residue is 1: fundamental solution x = ${p}, y = ${q}.`, convergents.length - 1);
            break;
        }
        yield frame(3, `Residue is ${residue}, not 1; keep expanding.`, convergents.length - 1);

        m = d * a - m;
        yield frame(4, `Update m = d a - m = ${m}.`, convergents.length - 1);
        d = (D - m * m) / d;
        yield frame(5, `Update d = (D - m^2) / d = ${d}.`, convergents.length - 1);
        a = Math.floor((a0 + m) / d);
        yield frame(6, `Next partial quotient a = floor((a0 + m) / d) = ${a}.`, convergents.length - 1);

        pPrev2 = pPrev1;
        pPrev1 = p;
        qPrev2 = qPrev1;
        qPrev1 = q;
    }

    if (!meta.solved) {
        yield frame(7, `No solution within ${cap} convergents for D = ${D}.`, -1);
    } else {
        yield frame(7, `Done: ${meta.p}^2 - ${D} * ${meta.q}^2 = 1.`, convergents.length - 1);
    }
}

const module: AlgorithmModule = {
    id: "pell-equation",
    name: "Pell Equation",
    category: "math",
    complexity: { time: "O(period of sqrt(D))", space: "O(1)" },
    defaultInput: { d: 13 },
    visualType: "grid",
    run,
    pseudocode: [
        "read D and set a0 = floor(sqrt(D))",
        "start m = 0, d = 1, a = a0 and the previous convergents",
        "compute the next convergent p = a p[-1] + p[-2], q = a q[-1] + q[-2]",
        "if p^2 - D q^2 = 1, stop with the fundamental solution",
        "update m = d a - m",
        "update d = (D - m^2) / d",
        "update a = floor((a0 + m) / d)",
        "done: report the fundamental solution",
    ],
    education: {
        intuition:
            "The continued fraction of a square root repeats forever, and its convergents are the best rational approximations to sqrt(D). That is exactly what Pell's equation asks for: a fraction p/q whose square is almost D, with error one over q squared. The +1 residue appears at a specific point in the period, and that convergent is the smallest solution.",
        invariants: [
            "m, d, and a stay integral throughout the recurrence.",
            "Each convergent p/q is in lowest terms.",
            "The residue p^2 - D q^2 is bounded by 2 sqrt(D) for convergents.",
        ],
        correctness:
            "The (m, d, a) recurrence generates exactly the continued fraction of sqrt(D): d divides D - m^2, and the next complete quotient is (a0 + m)/d. Convergents built from the partial quotients satisfy p^2 - D q^2 = (-1)^(k+1) times a small bounded value, and Lagrange's theorem says the period ends with residue +1 for a nonsquare D. The first +1 convergent is minimal because convergents are increasing in both p and q.",
        complexityRationale:
            "The period of sqrt(D) is O(sqrt(D)), and each step performs a handful of integer operations, so time is proportional to the period. The algorithm only keeps two previous convergents and three small integers, so space is constant (the frames store the history for display).",
        uses: [
            "Solving quadratic Diophantine equations",
            "Approximating square roots with rationals",
            "Factoring via the continued fraction method",
        ],
        references: [
            "Pell, Archimedes and the cattle problem (historical attribution)",
            "Hardy and Wright, An Introduction to the Theory of Numbers, Chapter 10",
            "Lenstra, Solving the Pell equation, 2002",
        ],
        workedExample:
            "For D = 13, sqrt(13) = [3; 1, 1, 1, 1, 6, ...]. The convergents 3/1, 4/1, 7/2, 11/3, 18/5, 119/33, ... eventually reach 649/180, and 649^2 - 13 * 180^2 = 421201 - 421200 = 1.",
    },
};

export default module;
