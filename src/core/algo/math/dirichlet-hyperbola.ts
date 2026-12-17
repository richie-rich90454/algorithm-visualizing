/**
 * dirichlet-hyperbola.ts - Summatory divisor function in square-root time.
 *
 * Let d(k) count the divisors of k and D(n) = d(1) + ... + d(n). Counting the
 * lattice points under the hyperbola x*y <= n gives
 *
 *   D(n) = 2 * sum over k <= s of floor(n/k) - s^2,   s = floor(sqrt(n)).
 *
 * The naive sum would take n steps; the hyperbola method exploits the symmetry
 * of the lattice to keep only the square-root-sized corner.
 *
 *   Time:  O(sqrt(n))
 *   Space: O(1)
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface HyperbolaInput {
    n?: number;
}

function makeBars(
    items: Array<{ label: string; value: number }>,
    states: EntityState[] = [],
): VisualEntity[] {
    return items.map((item, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: item.label,
        value: item.value,
        state: states[index] ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/**
 * The Dirichlet hyperbola generator.
 *
 * @param input `{ n }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as HyperbolaInput | null) ?? {};
    const requested = typeof task.n === "number" && Number.isFinite(task.n) ? task.n : 100;
    const n = Math.min(1_000_000, Math.max(0, Math.trunc(requested)));
    const s = Math.floor(Math.sqrt(n));
    let total = 0;
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeBars([
            { label: `n = ${n}`, value: n },
            { label: `s = floor(sqrt(n)) = ${s}`, value: s },
            { label: "T = 0", value: 0 },
        ]),
        edges: [],
        description: `Count lattice points under x*y <= ${n} using the square root ${s}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { n, s },
    };
    step += 1;

    for (let k = 1; k <= s; k += 1) {
        yield {
            stepNumber: step,
            entities: makeBars([{ label: `k = ${k}`, value: k }]),
            edges: [],
            description: `Walk k from 1 to ${s}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { k },
        };
        step += 1;

        const quotient = Math.floor(n / k);
        total += quotient;
        yield {
            stepNumber: step,
            entities: makeBars(
                [
                    { label: `floor(${n}/${k}) = ${quotient}`, value: quotient },
                    { label: `T = ${total}`, value: total },
                ],
                ["comparing", "active"],
            ),
            edges: [],
            description: `Add floor(${n}/${k}) = ${quotient}; the running sum is ${total}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { k, quotient, total },
        };
        step += 1;
    }

    const D = 2 * total - s * s;
    yield {
        stepNumber: step,
        entities: makeBars([
            { label: `2T = ${2 * total}`, value: 2 * total },
            { label: `s^2 = ${s * s}`, value: s * s },
            { label: `D = ${D}`, value: D },
        ]),
        edges: [],
        description: `The double sum counts the square twice, so D(${n}) = 2*${total} - ${s * s} = ${D}.`,
        codeLineNumber: 3,
        layout: "array",
        meta: { n, s, T: total, D },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars([{ label: `D(${n}) = ${D}`, value: D }], ["sorted"]),
        edges: [],
        description: `Done: the divisor counts d(1) through d(${n}) sum to ${D}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { n, D },
    };
}

/** The Dirichlet hyperbola module. */
const module: AlgorithmModule = {
    id: "dirichlet-hyperbola",
    name: "Dirichlet Hyperbola Method",
    category: "math",
    complexity: { time: "O(sqrt(n))", space: "O(1)" },
    defaultInput: { n: 100 },
    visualType: "array",
    run,
    pseudocode: [
        "set s = floor(sqrt(n)) and T = 0",
        "for k = 1 to s",
        "add floor(n / k) to T",
        "set D(n) = 2T - s^2",
        "report D(n), the sum of the divisor counts d(1) through d(n)",
    ],
    education: {
        intuition:
            "Divisor sums are lattice-point counts: each pair (a, b) with a*b <= n contributes one point. The region under the hyperbola is symmetric, so counting the square of side sqrt(n) and the two rectangular strips gives the total after subtracting the square once for double counting.",
        invariants: [
            "T always equals the sum of floor(n/k) for k from 1 to the current index.",
            "The square region k, j <= s is counted exactly twice by the two strips.",
            "D(n) = 2T - s^2 remains equal to the number of lattice points under the hyperbola.",
            "s is the largest integer whose square does not exceed n.",
        ],
        correctness:
            "The number of lattice points with x*y <= n is the sum over k of floor(n/k), which equals D(n) because floor(n/k) counts the multiples of k up to n. Splitting the region at the square of side s, the points with x <= s and those with y <= s cover everything, and the s-by-s square is covered twice. Each partial sum is T, so the count is 2T - s^2, exactly D(n).",
        complexityRationale:
            "The loop runs s = floor(sqrt(n)) times, each iteration doing one division and one addition. Only a few scalars are kept, so the space is constant.",
        uses: [
            "Computing average divisor counts",
            "Estimating lattice-point problems",
            "Number-theory preprocessing in competitive programming",
        ],
        references: [
            "Dirichlet, Sur l'equation t^2 - D u^2 = 1, 1842",
            "Apostol, Introduction to Analytic Number Theory, Chapter 3",
            "Graham, Knuth, and Patashnik, Concrete Mathematics, floor sums",
        ],
        workedExample:
            "For n = 10, s = 3 and T = floor(10/1) + floor(10/2) + floor(10/3) = 10 + 5 + 3 = 18, so D(10) = 2*18 - 9 = 27. Directly, d(1..10) = 1+2+2+3+2+4+2+4+3+4 = 27.",
    },
};

export default module;
