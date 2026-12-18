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
 * legendre-symbol-euler-criterion – Legendre Symbol via Euler.
 * (a|p) = a^((p-1)/2) mod p, mapped to +1 / -1 / 0.
 * Default (5|11) = 1 since 4^2 = 16 = 5 mod 11. Time O(log p).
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
    const t = (input as { a?: number; p?: number } | null) ?? {};
    const a = typeof t.a === "number" ? Math.trunc(t.a) : 5;
    const p = Math.min(100000, Math.max(3, typeof t.p === "number" ? Math.trunc(t.p) : 11));
    let step = 0;
    if (!(p >= 3)) {
        yield {
            stepNumber: 0,
            entities: [C(0, 0, "bad?", 0, "highlight")],
            edges: [],
            description: `Degenerate (needs odd prime p >= 3).`,
            codeLineNumber: 0,
            layout: "grid",
            meta: { step },
        };
        return;
    }
    const am = ((a % p) + p) % p;
    yield {
        stepNumber: step,
        entities: [C(0, 0, `a=${am}`, am, "idle"), C(0, 1, `p=${p}`, p, "idle")],
        edges: [],
        description: `Compute (${a}|${p}) via Euler: a^((p-1)/2) mod p.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { step },
    };
    step += 1;
    if (am === 0) {
        yield {
            stepNumber: step,
            entities: [C(0, 0, "0", 0, "sorted")],
            edges: [],
            description: `${p} divides ${a} – symbol is 0.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { legendre: 0 },
        };
        return;
    }
    const e = Math.trunc((p - 1) / 2);
    yield {
        stepNumber: step,
        entities: [C(0, 0, `e=${e}`, e, "highlight")],
        edges: [],
        description: `Exponent (p-1)/2 = ${e}.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { e },
    };
    step += 1;
    const v = modPow(am, e, p);
    yield {
        stepNumber: step,
        entities: [C(0, 0, `${am}^${e}`, v, "comparing")],
        edges: [],
        description: `${am}^${e} mod ${p} = ${v}.`,
        codeLineNumber: 2,
        layout: "grid",
        meta: { v },
    };
    step += 1;
    const leg = v === 1 ? 1 : -1;
    yield {
        stepNumber: step,
        entities: [C(0, 0, `${leg}`, leg, "comparing")],
        edges: [],
        description:
            leg === 1
                ? `Result 1 – ${am} is a quadratic residue mod ${p}.`
                : `Result ${p - 1} maps to -1 – non-residue mod ${p}.`,
        codeLineNumber: 3,
        layout: "grid",
        meta: { legendre: leg },
    };
    step += 1;
    let wit = -1;
    for (let x = 1; x < p; x += 1) {
        if ((x * x) % p === am) {
            wit = x;
            break;
        }
    }
    yield {
        stepNumber: step,
        entities: [C(0, 0, `${leg}`, leg, "sorted")],
        edges: [],
        description:
            wit > 0
                ? `Witness ${wit}^2 = ${wit * wit} = ${am} mod ${p} – confirmed.`
                : `No square root – confirmed non-residue.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { legendre: leg, wit },
    };
}
const module: AlgorithmModule = {
    education: {
        intuition:
            "The Legendre symbol (a|p) records whether a is a quadratic residue modulo an odd prime p. Euler's criterion says it equals a^((p-1)/2) mod p, which is 1 for a residue and p-1 (that is, -1) for a non-residue. The visualization computes that power and optionally exhibits an explicit square root when one exists.",
        invariants: [
            "Euler's criterion gives a value of plus or minus one for a not divisible by p.",
            "A result of 1 means a is a square modulo p; p-1 means it is not.",
            "a divisible by p gives symbol zero.",
        ],
        correctness:
            "In the multiplicative group modulo p, an element is a square iff it is an even power of a generator. Raising to (p-1)/2 maps even powers to 1 and odd powers to -1, giving Euler's criterion. The criterion therefore classifies quadratic residues exactly.",
        complexityRationale:
            "One modular exponentiation by binary powering costs O(log p) time. Only a running residue and a few counters are stored, so space is O(1).",
        uses: [
            "Testing quadratic residuosity in primality algorithms",
            "Quadratic reciprocity computations in number theory",
            "Cryptographic protocols relying on square roots modulo primes",
        ],
        references: [
            "Niven and Zuckerman, An Introduction to the Theory of Numbers, Chapter 5",
            "Cormen et al., Introduction to Algorithms, Section 31.4",
        ],
        workedExample:
            "For a = 5 and p = 11 compute 5^5 mod 11. Since 5^2 = 3 and 5^4 = 9, 5^5 = 45 = 1 mod 11. The symbol is 1, so 5 is a quadratic residue, and indeed 4^2 = 16 = 5 mod 11.",
    },
    id: "legendre-symbol-euler-criterion",
    name: "Legendre Symbol (Euler)",
    category: "math",
    complexity: { time: "O(log p)", space: "O(1)" },
    defaultInput: { a: 5, p: 11 },
    visualType: "grid",
    run,
    pseudocode: [
        "state (a|p) via Euler's a^((p−1)/2) mod p",
        "compute the exponent (p−1)/2",
        "raise a to that power modulo p",
        "residue 1 means residue; p−1 maps to −1",
        "confirm with an explicit square root when one exists",
    ],
};
export default module;
