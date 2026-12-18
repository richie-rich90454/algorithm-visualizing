import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
function C(
    r: number,
    c: number,
    label: string,
    value: number,
    state: EntityState = "idle",
): VisualEntity {
    return {
        id: `cell-${r}-${c}`,
        type: "cell" as const,
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: r, col: c },
    };
}
/**
 * fermat-factorization – Fermat's Difference of Squares.
 * Finds a with a*a - n a perfect square; factors are a-b, a+b.
 * Default 77 = 7 x 11 (a=9, b=2). Time O(sqrt n), space O(1).
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const t = (input as { n?: number } | null) ?? {};
    const n = typeof t.n === "number" && Number.isFinite(t.n) ? Math.trunc(t.n) : 77;
    let step = 0;
    if (!(n >= 3) || n % 2 === 0) {
        yield {
            stepNumber: 0,
            entities: [C(0, 0, `n=${n}?`, n, "highlight")],
            edges: [],
            description: `${n} is degenerate for Fermat (needs odd n >= 3).`,
            codeLineNumber: 0,
            layout: "grid",
            meta: { step },
        };
        return;
    }
    const a0 = Math.ceil(Math.sqrt(n));
    yield {
        stepNumber: step,
        entities: [C(0, 0, `n=${n}`, n, "idle")],
        edges: [],
        description: `Factor odd ${n} as a difference of squares.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { step },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: [C(0, 0, `n=${n}`, n, "idle"), C(0, 1, `a0=${a0}`, a0, "highlight")],
        edges: [],
        description: `Start at a = ceil(sqrt(${n})) = ${a0}.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { step },
    };
    step += 1;
    let a = a0;
    for (let guard = 0; guard < 50; guard += 1) {
        if (!Number.isSafeInteger(a * a)) {
            yield {
                stepNumber: step,
                entities: [C(0, 0, `n=${n}`, n, "highlight")],
                edges: [],
                description: `a^2 exceeds the exact integer range – stopping honestly.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: { a },
            };
            return;
        }
        const b2 = a * a - n;
        const b = Math.round(Math.sqrt(b2));
        if (b * b === b2) {
            yield {
                stepNumber: step,
                entities: [
                    C(0, 0, `n=${n}`, n, "idle"),
                    C(1, 0, `a=${a}`, a, "comparing"),
                    C(1, 1, `b2=${b2}`, b2, "comparing"),
                ],
                edges: [],
                description: `${a}^2 - ${n} = ${b2}; sqrt is exactly ${b}.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: { a, b },
            };
            step += 1;
            const f1 = a - b,
                f2 = a + b;
            yield {
                stepNumber: step,
                entities: [
                    C(0, 0, `n=${n}`, n, "idle"),
                    C(1, 0, `${f1}`, f1, "sorted"),
                    C(1, 1, `${f2}`, f2, "sorted"),
                ],
                edges: [],
                description: `Factors ${a}-${b} = ${f1}, ${a}+${b} = ${f2}.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { factors: [f1, f2] },
            };
            step += 1;
            yield {
                stepNumber: step,
                entities: [C(0, 0, `${f1}`, f1, "sorted"), C(0, 1, `${f2}`, f2, "sorted")],
                edges: [],
                description: `Verify ${f1} x ${f2} = ${f1 * f2}.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: { factors: [f1, f2] },
            };
            return;
        }
        if (guard < 2) {
            yield {
                stepNumber: step,
                entities: [
                    C(0, 0, `n=${n}`, n, "idle"),
                    C(1, 0, `a=${a}`, a, "comparing"),
                    C(1, 1, `${b2}`, b2, "idle"),
                ],
                edges: [],
                description: `${a}^2 - ${n} = ${b2}, not a square – try a+1.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: { a },
            };
            step += 1;
        }
        a += 1;
    }
    yield {
        stepNumber: step,
        entities: [C(0, 0, `n=${n}`, n, "highlight")],
        edges: [],
        description: `No square within cap – stopping honestly.`,
        codeLineNumber: 3,
        layout: "grid",
        meta: { step },
    };
}
const module: AlgorithmModule = {
    education: {
        intuition:
            "Fermat factorization exploits the identity n = a^2 - b^2 = (a-b)(a+b). If n has two factors close together, then a is just above the square root of n and a^2 - n quickly becomes a perfect square b^2. The visualization increases a from ceil(sqrt(n)) until the difference is square, then reads off the factor pair.",
        invariants: [
            "The running value a^2 - n is nonnegative once a >= ceil(sqrt(n)).",
            "If a^2 - n is a perfect square b^2 then (a-b)*(a+b) = n.",
            "Each increment of a moves to the next possible difference of squares.",
        ],
        correctness:
            "Every odd factorization of n corresponds to some representation as a difference of squares, so searching a upward eventually finds one when the factors are close. The identity makes the resulting pair multiply back to n, and the algorithm checks that product before reporting. If the step cap is reached it stops honestly without a false claim.",
        complexityRationale:
            "The number of a values tried is about (p+q)/2 - sqrt(n), which is O(sqrt(n)) in the worst case when factors are far apart. Only a few integer variables are needed, so space is O(1).",
        uses: [
            "Factoring integers whose factors are near the square root",
            "A first example of difference-of-squares factoring",
            "Pedagogical contrast with trial division and Pollard rho",
        ],
        references: [
            "Knuth, The Art of Computer Programming, Vol. 2, Section 4.5.4",
            "Crandall and Pomerance, Prime Numbers, Section 5.1",
        ],
        workedExample:
            "For n = 77 start at a = 9: 81 - 77 = 4 = 2^2. Thus b = 2 and the factors are a-b = 7 and a+b = 11, and indeed 7*11 = 77.",
    },
    id: "fermat-factorization",
    name: "Fermat Factorization",
    category: "math",
    complexity: { time: "O(sqrt(n))", space: "O(1)" },
    defaultInput: { n: 77 },
    visualType: "grid",
    run,
    pseudocode: [
        "start at a ← ⌈√n⌉",
        "keep n = a² − b² by increasing a",
        "test whether a² − n is a perfect square b²",
        "split n = (a−b)(a+b)",
        "verify the factors, or stop honestly at the cap",
    ],
};
export default module;
