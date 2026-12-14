/**
 * ramanujan-tau.ts - Coefficients of the modular discriminant.
 *
 * The discriminant is Delta(q) = q * product over k of (1 - q^k)^24, whose
 * series Delta(q) = sum tau(n) q^n defines the Ramanujan tau function. The
 * module builds E(q) = product of (1 - q^k) from Euler's pentagonal exponent
 * theorem, raises the truncated series to the 24th power by binary
 * exponentiation, and shifts by one power of q to read off tau.
 *
 *   Time:  O(n^2 log 24)
 *   Space: O(n)
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface TauInput {
    n?: number;
}

function makeCells(
    items: Array<{ label: string; value: number | string }>,
    states: EntityState[] = [],
): VisualEntity[] {
    return items.map((item, index) => ({
        id: `cell-${index}`,
        type: "cell" as const,
        label: item.label,
        value: item.value,
        state: states[index] ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: index, col: 0 },
    }));
}

/** Euler's pentagonal expansion of the product of (1 - q^k), truncated. */
function eulerProduct(maxDegree: number): number[] {
    const e = new Array<number>(maxDegree + 1).fill(0);
    e[0] = 1;
    for (let k = 1; ; k += 1) {
        const g1 = (k * (3 * k - 1)) / 2;
        const g2 = (k * (3 * k + 1)) / 2;
        if (g1 > maxDegree && g2 > maxDegree) break;
        const sign = k % 2 === 0 ? 1 : -1;
        if (g1 <= maxDegree) e[g1] = (e[g1] ?? 0) + sign;
        if (g2 <= maxDegree) e[g2] = (e[g2] ?? 0) + sign;
    }
    return e;
}

/** Truncated polynomial product. */
function multiply(a: number[], b: number[], maxDegree: number): number[] {
    const out = new Array<number>(maxDegree + 1).fill(0);
    for (let i = 0; i <= maxDegree; i += 1) {
        const ai = a[i] ?? 0;
        if (ai === 0) continue;
        const cap = Math.min(b.length - 1, maxDegree - i);
        for (let j = 0; j <= cap; j += 1) {
            const bj = b[j] ?? 0;
            if (bj !== 0) out[i + j] = (out[i + j] ?? 0) + ai * bj;
        }
    }
    return out;
}

/**
 * The Ramanujan tau generator.
 *
 * @param input `{ n }`, the number of coefficients to produce.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as TauInput | null) ?? {};
    const n = Math.min(30, Math.max(1, Math.trunc(typeof task.n === "number" ? task.n : 12)));
    const maxDegree = n - 1;
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells([{ label: `n = ${n}`, value: n }, { label: `degree bound = ${maxDegree}`, value: maxDegree }]),
        edges: [],
        description: `Compute tau(1) through tau(${n}) from Delta(q) = q * E(q)^24.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { n, maxDegree },
    };
    step += 1;

    const e = eulerProduct(maxDegree);
    yield {
        stepNumber: step,
        entities: makeCells(
            e.map((value, degree) => ({ label: `e_${degree} = ${value}`, value })),
            e.map(() => "comparing" as EntityState),
        ),
        edges: [],
        description: `Euler's pentagonal theorem fills E(q) up to degree ${maxDegree}.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { maxDegree, e: [...e] },
    };
    step += 1;

    let result = new Array<number>(maxDegree + 1).fill(0);
    result[0] = 1;
    let base = [...e];
    let basePower = 1;
    let exponent = 24;
    while (exponent > 0) {
        if ((exponent & 1) === 1) {
            result = multiply(result, base, maxDegree);
            yield {
                stepNumber: step,
                entities: makeCells(
                    result.map((value, degree) => ({ label: `P[${degree}] = ${value}`, value })),
                    result.map(() => "active" as EntityState),
                ),
                edges: [],
                description: `Multiply the accumulated series by the current power of E (exponent bit set).`,
                codeLineNumber: 2,
                layout: "grid",
                meta: { exponent, result: [...result] },
            };
            step += 1;
        }
        exponent >>= 1;
        if (exponent > 0) {
            base = multiply(base, base, maxDegree);
            basePower *= 2;
            yield {
                stepNumber: step,
                entities: makeCells(
                    base.map((value, degree) => ({ label: `E^${basePower}[${degree}] = ${value}`, value })),
                    base.map(() => "idle" as EntityState),
                ),
                edges: [],
                description: `Square the base series; ${exponent} powers of E remain.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: { exponent, base: [...base] },
            };
            step += 1;
        }
    }

    yield {
        stepNumber: step,
        entities: makeCells([{ label: `kept degrees 0..${maxDegree}`, value: maxDegree }]),
        edges: [],
        description: `Every product was truncated to degree ${maxDegree}, so only terms that can reach tau(${n}) survive.`,
        codeLineNumber: 3,
        layout: "grid",
        meta: { maxDegree },
    };
    step += 1;

    const tau = Array.from({ length: n }, (_unused, index) => result[index] ?? 0);
    yield {
        stepNumber: step,
        entities: makeCells(
            tau.map((value, index) => ({ label: `tau(${index + 1}) = ${value}`, value })),
            tau.map(() => "sorted" as EntityState),
        ),
        edges: [],
        description: `Read tau(k) as the coefficient of q^(k-1) in E(q)^24.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { tau: [...tau] },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(
            [{ label: `tau(1) = ${tau[0] ?? 0}`, value: tau[0] ?? 0 }, { label: `tau(${n}) = ${tau[n - 1] ?? 0}`, value: tau[n - 1] ?? 0 }],
            ["sorted", "sorted"],
        ),
        edges: [],
        description: `Done: tau(${n}) = ${tau[n - 1] ?? 0}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { n, tau: [...tau] },
    };
}

/** The Ramanujan tau module. */
const module: AlgorithmModule = {
    id: "ramanujan-tau",
    name: "Ramanujan Tau Function",
    category: "math",
    complexity: { time: "O(n^2 log 24)", space: "O(n)" },
    defaultInput: { n: 12 },
    visualType: "grid",
    run,
    pseudocode: [
        "set the degree bound to n - 1",
        "build E(q) = product of (1 - q^k) from Euler's pentagonal exponents",
        "raise E to the 24th power by binary exponentiation",
        "truncate every product to the degree bound",
        "read tau(k) as the coefficient of q^(k-1)",
        "report tau(1) through tau(n)",
    ],
    education: {
        intuition:
            "The discriminant is a single power series that encodes deep arithmetic. Expanding a product of infinitely many factors looks hopeless, but Euler's pentagonal theorem gives the coefficients of E(q) for free, and exponentiation by squaring turns E^24 into a handful of truncated polynomial products.",
        invariants: [
            "Each stored polynomial has degree at most n - 1.",
            "The coefficient of q^0 in E(q) is 1, so the constant term of every power stays 1.",
            "After processing the low bits of the exponent 24, result equals E raised to that partial exponent.",
            "tau(k) equals the coefficient of q^(k-1) in the final series.",
        ],
        correctness:
            "Euler's pentagonal theorem expands E(q) exactly as the alternating sum of q^(j(3j-1)/2) and q^(j(3j+1)/2). Binary exponentiation computes E^24 using only truncated multiplications, and truncation is safe because terms of degree above n-1 can never contribute to coefficients below n. Shifting by q gives Delta(q), whose coefficient of q^k is by definition tau(k). The computed vector therefore matches the tau function on 1 through n.",
        complexityRationale:
            "Each truncated product of two degree-n series costs O(n^2). Binary exponentiation performs O(log 24) products, and the pentagonal expansion is O(n). Two arrays of length n dominate the space.",
        uses: [
            "Studying modular forms and their arithmetic",
            "Checking the Ramanujan conjectures on small cases",
            "Demonstrating truncated power-series algebra",
        ],
        references: [
            "Ramanujan, On certain arithmetical functions, Transactions of the Cambridge Philosophical Society, 1916",
            "Serre, A Course in Arithmetic, chapter on modular forms",
            "OEIS A000594, Ramanujan's tau function",
        ],
        workedExample:
            "E(q) = 1 - q - q^2 + q^5 + q^7 - ... Raising it to the 24th power and multiplying by q gives q - 24q^2 + 252q^3 - 1472q^4 + ..., so tau(1) = 1, tau(2) = -24, tau(3) = 252, and tau(4) = -1472.",
    },
};

export default module;
