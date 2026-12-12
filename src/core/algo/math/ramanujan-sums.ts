/**
 * ramanujan-sums.ts - Ramanujan Sums
 *
 * The Ramanujan sum c_q(n) adds e^(2 pi i a n / q) over the residues a that
 * are coprime to q. The imaginary parts cancel in conjugate pairs, so the
 * cosine sum is already an integer. The closed form
 *   c_q(n) = mu(q/d) * phi(q) / phi(q/d),  d = gcd(q, n)
 * gives an independent cross-check. The table is a classic tool in the
 * Fourier analysis of arithmetic functions.
 *
 * Time:  O(Q^2) - for each q, scan q residues and test gcd.
 * Space: O(Q) for the result table.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function gcd(a: number, b: number): number {
    let x = Math.abs(a);
    let y = Math.abs(b);
    while (y !== 0) {
        const t = x % y;
        x = y;
        y = t;
    }
    return x;
}

/** Moebius mu by trial division. */
function mobius(value: number): number {
    if (value === 1) return 1;
    let rest = value;
    let distinct = 0;
    for (let p = 2; p * p <= rest; p += 1) {
        if (rest % p !== 0) continue;
        rest = Math.floor(rest / p);
        distinct += 1;
        if (rest % p === 0) return 0;
    }
    if (rest > 1) distinct += 1;
    return distinct % 2 === 0 ? 1 : -1;
}

/** Euler totient by trial division. */
function phi(value: number): number {
    let rest = value;
    let result = value;
    for (let p = 2; p * p <= rest; p += 1) {
        if (rest % p !== 0) continue;
        while (rest % p === 0) rest = Math.floor(rest / p);
        result -= result / p;
    }
    if (rest > 1) result -= result / rest;
    return result;
}

function fmt(value: number): string {
    if (Math.abs(value) < 1e-9) return "0";
    return Number(value.toFixed(4)).toString();
}

function cell(id: string, row: number, col: number, label: string, value: number | string, state: EntityState): VisualEntity {
    return { id, type: "cell", label, value, state, x: 0, y: 0, width: 0, height: 0, metadata: { row, col } };
}

/** The Ramanujan sum generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number; qMax?: number } | null) ?? {};
    const n = typeof task.n === "number" && Number.isFinite(task.n) ? Math.floor(task.n) : 6;
    const qMax =
        typeof task.qMax === "number" && Number.isFinite(task.qMax) ? Math.min(24, Math.max(1, Math.floor(task.qMax))) : 12;
    const values: (number | null)[] = new Array(qMax).fill(null);

    const display = (q: number, units: number[], terms: number[], total: number): VisualEntity[] => {
        const cells: VisualEntity[] = [];
        for (let index = 0; index < qMax; index += 1) {
            const value = values[index];
            cells.push(
                cell(
                    `value-${index + 1}`,
                    1 + Math.floor(index / 6),
                    index % 6,
                    value === null ? `${index + 1}: -` : `${index + 1}: ${value}`,
                    value ?? 0,
                    index + 1 === q ? "comparing" : value === null ? "unvisited" : "sorted",
                ),
            );
        }
        units.forEach((unit, index) => cells.push(cell(`unit-${index}`, 8, index, String(unit), unit, "highlight")));
        terms.forEach((term, index) =>
            cells.push(cell(`term-${index}`, 9, index, fmt(term), term, index === terms.length - 1 ? "comparing" : "visited")),
        );
        cells.push(cell("total", 10, 0, `sum ${fmt(total)}`, total, "highlight"));
        return cells;
    };

    let step = 0;
    yield {
        stepNumber: step,
        entities: display(0, [], [], 0),
        edges: [],
        description: `Ramanujan sums c_q(${n}) for q = 1 through ${qMax}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { n, qMax, values },
    };
    step += 1;

    for (let q = 1; q <= qMax; q += 1) {
        const units: number[] = [];
        for (let a = 1; a <= q; a += 1) if (gcd(a, q) === 1) units.push(a);

        yield {
            stepNumber: step,
            entities: display(q, units, [], 0),
            edges: [],
            description: `q = ${q} has units ${units.join(", ")}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { n, qMax, values, q, units },
        };
        step += 1;

        const terms: number[] = [];
        let total = 0;
        for (const unit of units) {
            const term = Math.cos((2 * Math.PI * unit * n) / q);
            terms.push(term);
            total += term;
            yield {
                stepNumber: step,
                entities: display(q, units, terms, total),
                edges: [],
                description: `a = ${unit}: cos(2 pi * ${unit} * ${n} / ${q}) = ${fmt(term)}, running sum ${fmt(total)}.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: { n, qMax, values, q, units, terms, total },
            };
            step += 1;
        }

        const raw = Math.round(total);
        const rounded = raw === 0 ? 0 : raw;
        values[q - 1] = rounded;
        yield {
            stepNumber: step,
            entities: display(q, units, terms, total),
            edges: [],
            description: `Rounding the sum gives c_${q}(${n}) = ${rounded}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { n, qMax, values, q, units, terms, total, rounded },
        };
        step += 1;

        const d = gcd(q, n);
        const closedForm = (mobius(q / d) * phi(q)) / phi(q / d);
        yield {
            stepNumber: step,
            entities: display(q, units, terms, total),
            edges: [],
            description: `Closed form with d = gcd(${q}, ${n}) = ${d} gives ${fmt(closedForm)} - ${
                Math.abs(closedForm - rounded) < 1e-9 ? "matches" : "differs"
            }.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { n, qMax, values, q, units, terms, total, rounded, closedForm },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: display(0, [], [], 0),
        edges: [],
        description: `Done: c_q(${n}) for q = 1..${qMax} is ${values.map((value) => value ?? 0).join(", ")}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { n, qMax, values },
    };
}

/** The Ramanujan sums module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Pick a modulus q and keep only the residues that share no factor with it. Raising each to the power n and adding the resulting roots of unity measures how much the n-th power pattern aligns with q. The sum is always an integer, even though every term is a cosine.",
        invariants: [
            "The unit list contains exactly the residues coprime to q.",
            "Terms come in conjugate pairs, so the imaginary part of the complex sum is zero.",
            "The rounded sum equals the closed form mu(q/d) phi(q) / phi(q/d) with d = gcd(q, n).",
        ],
        correctness:
            "The complex sum over units is real because replacing a by q - a conjugates each term, and the pair sums to twice its cosine. The classical identity c_q(n) = sum over d dividing gcd(q,n) of d * mu(q/d) evaluates to mu(q/d) phi(q) / phi(q/d), which is the closed form used for the cross-check. Since the cosine sum equals that integer exactly in exact arithmetic, rounding only removes floating-point noise, and agreement of the two independent expressions confirms each entry.",
        complexityRationale:
            "For modulus q there are q residues to scan and at most q unit terms to add, so the work is quadratic in the largest modulus: O(Q^2). The values table and the per-q term row hold O(Q) entries, and the closed form needs only trial division up to sqrt(Q).",
        uses: [
            "Fourier expansion of arithmetic functions",
            "Counting solutions to congruences and cyclic group sums",
            "Constructing Ramanujan expansions in analytic number theory",
        ],
        references: [
            "Ramanujan, On certain trigonometrical sums and their applications in the theory of numbers, 1918",
            "Hardy and Wright, An Introduction to the Theory of Numbers, Chapter 16",
            "OEIS A054431: Table of Ramanujan sums c_q(n)",
        ],
        workedExample:
            "For n = 6 and q = 4, the units are 1 and 3. The terms are cos(2 pi * 6 / 4) = cos(3 pi) = -1 and cos(2 pi * 18 / 4) = cos(9 pi) = -1, so c_4(6) = -2. The closed form uses d = gcd(4, 6) = 2: mu(2) * phi(4) / phi(2) = -1 * 2 / 1 = -2.",
    },
    id: "ramanujan-sums",
    name: "Ramanujan Sums",
    category: "math",
    complexity: { time: "O(Q^2)", space: "O(Q)" },
    defaultInput: { n: 6, qMax: 12 },
    visualType: "grid",
    run,
    pseudocode: [
        "read n and the largest modulus Q",
        "for each q, list the units a with gcd(a, q) = 1",
        "add cos(2 pi a n / q) over the units",
        "round the sum to get the integer c_q(n)",
        "cross-check with the closed form using d = gcd(q, n)",
        "done: return the table of Ramanujan sums",
    ],
};

export default module;
