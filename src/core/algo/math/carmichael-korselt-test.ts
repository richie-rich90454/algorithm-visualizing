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
 * carmichael-korselt-test – Korselt's Carmichael Check.
 * Squarefree with every p-1 dividing n-1 means Carmichael.
 * Default 561 = 3x11x17, all divide 560. Time O(sqrt n).
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const t = (input as { n?: number } | null) ?? {};
    const n = typeof t.n === "number" ? Math.trunc(t.n) : 561;
    let step = 0;
    if (!(n >= 3) || n % 2 === 0) {
        yield {
            stepNumber: 0,
            entities: [C(0, 0, "bad?", 0, "highlight")],
            edges: [],
            description: `Degenerate (needs odd n >= 3).`,
            codeLineNumber: 0,
            layout: "grid",
            meta: { step },
        };
        return;
    }
    yield {
        stepNumber: step,
        entities: [C(0, 0, `n=${n}`, n, "idle")],
        edges: [],
        description: `State Korselt's criterion for ${n}: odd, squarefree, and p-1 divides n-1 for every prime factor p.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { step },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: [C(0, 0, `n=${n}`, n, "idle")],
        edges: [],
        description: `${n} is odd, so factor it.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { step },
    };
    step += 1;
    const fac: Array<[number, number]> = [];
    let tmp = n;
    for (let d = 2; d * d <= tmp; d += 1) {
        if (tmp - Math.trunc(tmp / d) * d === 0) {
            let e = 0;
            while (tmp - Math.trunc(tmp / d) * d === 0) {
                tmp = Math.trunc(tmp / d);
                e += 1;
            }
            fac.push([d, e]);
        }
    }
    if (tmp > 1) fac.push([tmp, 1]);
    for (const [p, e] of fac) {
        yield {
            stepNumber: step,
            entities: [C(0, 0, `${p}^${e}`, p, e > 1 ? "swapped" : "comparing")],
            edges: [],
            description: `Factor ${p}^${e}${e > 1 ? " – repeated, fails squarefree" : ""}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { step },
        };
        step += 1;
    }
    if (fac.some(([, e]) => e > 1)) {
        yield {
            stepNumber: step,
            entities: [C(0, 0, `${n}`, n, "swapped")],
            edges: [],
            description: `Not squarefree – not Carmichael.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { carmichael: false },
        };
        return;
    }
    let ok = fac.length > 1;
    for (const [p] of fac) {
        const div = n - 1 - Math.trunc((n - 1) / (p - 1)) * (p - 1) === 0;
        if (!div) ok = false;
        yield {
            stepNumber: step,
            entities: [C(0, 0, `p=${p}`, p, div ? "comparing" : "swapped")],
            edges: [],
            description: `${p}-1 = ${p - 1} ${div ? "divides" : "does NOT divide"} ${n - 1}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { step },
        };
        step += 1;
        if (step > 12) break;
    }
    yield {
        stepNumber: step,
        entities: [C(0, 0, `${n}`, n, ok ? "sorted" : "swapped")],
        edges: [],
        description: ok
            ? `${n} is CARMICHAEL (squarefree, all p-1 | n-1).`
            : `${n} is not Carmichael.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { carmichael: ok },
    };
}
const module: AlgorithmModule = {
    education: {
        intuition:
            "A Carmichael number is a composite n that fools Fermat's little theorem by satisfying a^(n-1) = 1 for every a coprime to n. Korselt's criterion turns this into a factorization test: n must be odd, squarefree, and every prime factor p must have p-1 dividing n-1. The visualization factors n and checks those conditions directly.",
        invariants: [
            "A repeated prime factor immediately disqualifies n.",
            "For a squarefree n, the divisibility p-1 | n-1 is checked for each prime factor.",
            "Satisfying every Korselt condition is equivalent to being Carmichael for odd composite n.",
        ],
        correctness:
            "Korselt's criterion is an if-and-only-if characterization, so factoring n and verifying squarefreeness plus p-1 | n-1 exactly decides Carmichael membership. The test never mistakes a prime for a Carmichael number because primes are excluded separately. Any failing condition proves n is not Carmichael.",
        complexityRationale:
            "Factoring by trial division costs O(sqrt(n)), and the divisibility checks run over the prime factors, at most O(log n) of them. Thus time is dominated by factoring at O(sqrt(n)) and space is O(1).",
        uses: [
            "Generating and identifying Carmichael numbers",
            "Testing the limits of Fermat primality tests",
            "Teaching Korselt's criterion with concrete factorizations",
        ],
        references: [
            "Korselt, Probleme arithmetique (1899)",
            "Crandall and Pomerance, Prime Numbers, Section 3.4",
        ],
        workedExample:
            "For n = 561 = 3*11*17 it is odd and squarefree. Check 2 | 560, 10 | 560, and 16 | 560, all true. Every Korselt condition holds, so 561 is Carmichael.",
    },
    id: "carmichael-korselt-test",
    name: "Carmichael Korselt Test",
    category: "math",
    complexity: { time: "O(sqrt(n))", space: "O(1)" },
    defaultInput: { n: 561 },
    visualType: "grid",
    run,
    pseudocode: [
        "state Korselt's test for the odd candidate n",
        "confirm n is odd and at least 3, otherwise stop",
        "factor n and record each prime power p^e (a repeated factor fails squarefree)",
        "check whether each p-1 divides n-1",
        "done: squarefree plus every p-1 | n-1 decides Carmichael membership",
    ],
};
export default module;
