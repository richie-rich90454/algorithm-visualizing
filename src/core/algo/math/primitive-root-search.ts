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
 * primitive-root-search – Smallest Primitive Root mod p.
 * Tests g=2,3...; g is root iff g^((p-1)/q) != 1 for all q | p-1.
 * Default p=11 gives root 2. Time O(p log p), space O(1).
 */
function modPow(b: number, e: number, m: number): number {
    let r = 1;
    let x = ((b % m) + m) % m;
    let k = e;
    while (k > 0) {
        if (k % 2 === 1) r = (r * x) % m;
        x = (x * x) % m;
        k = Math.trunc(k / 2);
    }
    return r;
}
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const t = (input as { p?: number } | null) ?? {};
    const p = Math.min(1000000, Math.max(3, typeof t.p === "number" ? Math.trunc(t.p) : 11));
    let step = 0;
    if (!(p >= 3)) {
        yield {
            stepNumber: 0,
            entities: [C(0, 0, "bad?", 0, "highlight")],
            edges: [],
            description: `Degenerate (needs prime p >= 3).`,
            codeLineNumber: 0,
            layout: "grid",
            meta: { step },
        };
        return;
    }
    let prime = true;
    for (let d = 2; d * d <= p; d += 1)
        if (p % d === 0) {
            prime = false;
            break;
        }
    if (!prime) {
        yield {
            stepNumber: 0,
            entities: [C(0, 0, `p=${p}`, p, "highlight")],
            edges: [],
            description: `${p} is not prime, so the order test on p-1 does not apply.`,
            codeLineNumber: 0,
            layout: "grid",
            meta: { step: 0 },
        };
        return;
    }
    let phi = p - 1;
    const fac: number[] = [];
    let tmp = phi;
    for (let d = 2; d * d <= tmp; d += 1) {
        if (tmp - Math.trunc(tmp / d) * d === 0) {
            fac.push(d);
            while (tmp - Math.trunc(tmp / d) * d === 0) tmp = Math.trunc(tmp / d);
        }
    }
    if (tmp > 1) fac.push(tmp);
    yield {
        stepNumber: step,
        entities: [C(0, 0, `p=${p}`, p, "idle")],
        edges: [],
        description: `Find the smallest primitive root mod ${p}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { step },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: [
            C(0, 0, `p-1=${phi}`, phi, "idle"),
            ...fac.map((q, i) => C(1, i, `${q}`, q, "idle")),
        ],
        edges: [],
        description: `p-1 = ${phi} = factors [${fac}].`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { step },
    };
    step += 1;
    for (let g = 2; g < p; g += 1) {
        let ok = true;
        let bad = 0;
        for (const q of fac) {
            const v = modPow(g, Math.trunc(phi / q), p);
            if (v === 1) {
                ok = false;
                bad = q;
                break;
            }
            if (g <= 2) {
                yield {
                    stepNumber: step,
                    entities: [C(0, 0, `g=${g}`, g, "comparing"), C(0, 1, `${v}`, v, "highlight")],
                    edges: [],
                    description: `g=${g}: ${g}^${Math.trunc(phi / q)} = ${v} != 1 mod ${p} – passes factor ${q}.`,
                    codeLineNumber: q === fac[0] ? 1 : 2,
                    layout: "grid",
                    meta: { g },
                };
                step += 1;
            }
        }
        if (!ok) {
            if (g <= 3) {
                yield {
                    stepNumber: step,
                    entities: [C(0, 0, `g=${g}`, g, "swapped")],
                    edges: [],
                    description: `g=${g} gives 1 for factor ${bad} – not a root.`,
                    codeLineNumber: 1,
                    layout: "grid",
                    meta: { g },
                };
                step += 1;
            }
            continue;
        }
        yield {
            stepNumber: step,
            entities: [C(0, 0, `g=${g}`, g, "sorted")],
            edges: [],
            description: `g=${g} passes all factor tests – smallest primitive root mod ${p}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { root: g },
        };
        step += 1;
        yield {
            stepNumber: step,
            entities: [C(0, 0, `g=${g}`, g, "sorted")],
            edges: [],
            description: `Done: the smallest primitive root mod ${p} is ${g}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { root: g },
        };
        return;
    }
    yield {
        stepNumber: step,
        entities: [C(0, 0, `p=${p}`, p, "highlight")],
        edges: [],
        description: `No root found – stopping honestly.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { step },
    };
}
const module: AlgorithmModule = {
    education: {
        intuition:
            "A primitive root modulo a prime p is a generator whose powers produce every nonzero residue. Instead of testing all p-1 powers, the search checks only the prime factors q of p-1: a candidate g is a primitive root exactly when g^((p-1)/q) is never 1 for any such q. The first candidate passing every factor test is the smallest primitive root.",
        invariants: [
            "The order of any element divides p-1.",
            "Rejecting g when g^((p-1)/q) = 1 rules out orders dividing (p-1)/q.",
            "Passing all factor tests means the order is exactly p-1.",
        ],
        correctness:
            "If the order of g were a proper divisor of p-1, it would divide (p-1)/q for some prime factor q, making g^((p-1)/q) = 1. Conversely if every such power is not 1, the order cannot be proper and must be p-1, so g generates the group. Testing candidates in order finds the smallest generator.",
        complexityRationale:
            "Factoring p-1 plus testing each candidate against each prime factor uses O(log p) modular exponentiations of O(log p) cost; for the first small generator the header bound O(p log p) is conservative. Space is O(1).",
        uses: [
            "Finding generators for cryptographic groups",
            "Setting up Diffie-Hellman parameters",
            "Constructing finite-field multiplicative tables",
        ],
        references: [
            "Niven and Zuckerman, An Introduction to the Theory of Numbers, Chapter 3",
            "Menezes et al., Handbook of Applied Cryptography, Chapter 2",
        ],
        workedExample:
            "For p = 11, p-1 = 10 with factors 2 and 5. Test g = 2: 2^5 = 32 = -1 and 2^2 = 4, neither is 1, so 2 passes and is the smallest primitive root modulo 11.",
    },
    id: "primitive-root-search",
    name: "Primitive Root Search",
    category: "math",
    complexity: { time: "O(p log p)", space: "O(1)" },
    defaultInput: { p: 11 },
    visualType: "grid",
    run,
    pseudocode: [
        "factor p−1 for the order tests",
        "for each base g in increasing order",
        "test g^((p−1)/q) for each prime factor q; reject when it is 1",
        "a g passing every factor is the smallest primitive root",
        "done: report it, or say none exists",
    ],
};
export default module;
