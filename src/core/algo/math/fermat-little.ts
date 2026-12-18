/**
 * fermat-little.ts – Fermat's Little Theorem
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Fermat's little theorem states that if p is prime and gcd(a, p) = 1, then
 * a^(p−1) ≡ 1 (mod p). This is the theoretical foundation of modular
 * exponentiation, the probabilistic primality tests, and the classic way to
 * compute modular inverses: a^(p−2) mod p is the inverse of a mod p.
 *
 * This visualization verifies the theorem for a chosen (a, p) by computing
 * the modular powers a^1, a^2, …, a^(p−1) mod p and watching them land on 1.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(p) to walk the powers; O(log p) for a single exponentiation
 *   Space: O(1)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The exponent being evaluated is YELLOW (comparing).
 *   - The running residue is PINK (highlight).
 *   - Reaching 1 at exponent p−1 confirms the theorem (GREEN / sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A single line: a^(p−1) ≡ 1 (mod p).
 *   - Backs Fermat primality testing and RSA.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build a grid of cells showing the residues a^k mod p for k = 1..p−1.
 *
 * @param residues The residues per exponent.
 * @param activeIndex The exponent being highlighted.
 * @returns Cell entities in a single-row grid.
 */
function makeCells(residues: number[], activeIndex = -1): VisualEntity[] {
    return residues.map((value, index) => ({
        id: `cell-${index}`,
        type: "cell" as const,
        label: String(value),
        value,
        state: (activeIndex === index ? "comparing" : "unvisited") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col: index },
    }));
}

/**
 * The Fermat Little Theorem generator.
 *
 * @param input `{ a, p }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { a?: number; p?: number } | null) ?? {};
    const p = typeof task.p === "number" && Number.isFinite(task.p) ? Math.trunc(task.p) : 7;
    const rawA = typeof task.a === "number" && Number.isFinite(task.a) ? Math.trunc(task.a) : 3;

    if (p < 2) {
        yield {
            stepNumber: 0,
            entities: makeCells([p > 0 ? ((rawA % p) + p) % p : rawA]),
            edges: [],
            description: `p = ${p} is degenerate for Fermat's little theorem (needs p ≥ 2).`,
            codeLineNumber: 0,
            layout: "grid",
            meta: { p, a: rawA },
        };
        return;
    }
    const a = ((rawA % p) + p) % p;
    // Cap the O(p) walk so a huge modulus cannot hang the visualization.
    const walkLimit = 64;
    const exponents = Math.min(p - 1, walkLimit);
    const complete = exponents === p - 1;

    const residues: number[] = [];
    let step = 0;

    // Frame 0: the setup.
    yield {
        stepNumber: step,
        entities: makeCells([1]),
        edges: [],
        description: `Verifying Fermat: ${a}^(${p}−1) ≡ 1 (mod ${p}).`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { step },
    };
    step += 1;

    // Walk the powers a^1 .. a^(p−1) mod p.
    let residue = 1;
    for (let k = 1; k <= exponents; k += 1) {
        residue = (residue * a) % p;
        residues.push(residue);

        yield {
            stepNumber: step,
            entities: makeCells(residues, k - 1),
            edges: [],
            description: `${a}^${k} mod ${p} = ${residue}.`,
            codeLineNumber: k === exponents ? 3 : k === 1 ? 1 : 2,
            layout: "grid",
            meta: { step },
        };
        step += 1;
    }

    // The theorem holds if the last residue is 1 (and the walk was not capped).
    const verified = complete && residue === 1;
    const finalStates = new Map<number, EntityState>();
    for (let i = 0; i < residues.length; i += 1) {
        finalStates.set(i, verified && i === residues.length - 1 ? "sorted" : "unvisited");
    }

    yield {
        stepNumber: step,
        entities: makeCells(residues).map((cell) => ({
            ...cell,
            state: finalStates.get(Number(cell.metadata["col"])) ?? cell.state,
        })),
        edges: [],
        description: !complete
            ? `Walked ${exponents} of ${p - 1} exponents (capped); current residue is ${residue}.`
            : verified
              ? `${a}^(${p}−1) mod ${p} = 1 – Fermat's little theorem holds.`
              : `${a}^(${p}−1) mod ${p} = ${residue} ≠ 1 – the theorem does not apply (${p} may not be prime, or gcd≠1).`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { verified, complete },
    };
}

/** The Fermat Little Theorem module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Fermat's little theorem says that for a prime p and a not divisible by p, raising a to the power p-1 gives 1 modulo p. The visualization walks the residues a^1, a^2, up to a^(p-1) and highlights the final value. Seeing the sequence land on 1 makes the theorem concrete and shows why it underpins primality tests and modular inverses.",
        invariants: [
            "Each residue is the previous one multiplied by a modulo p.",
            "For prime p none of the residues a^k with 0 < k < p is zero.",
            "The residue at exponent p-1 equals 1 when p is prime.",
        ],
        correctness:
            "The nonzero residues modulo a prime form a multiplicative group of order p-1, so by Lagrange's theorem every element raised to the group order is the identity. Therefore a^(p-1) = 1 mod p. If the final residue is not 1, p cannot be prime, which the visualization uses to report compositeness.",
        complexityRationale:
            "Walking the powers one multiplication at a time takes O(p) steps, while a single direct exponentiation would take O(log p). Only the running residue is stored, so space is O(1).",
        uses: [
            "Founding Fermat primality testing",
            "Computing modular inverses as a^(p-2) mod p",
            "Basis of the RSA correctness argument",
        ],
        references: [
            "Fermat, letter to Frenicle de Bessy (1640)",
            "Cormen et al., Introduction to Algorithms, Section 31.3",
        ],
        workedExample:
            "Take a = 3 and p = 7. The powers mod 7 are 3, 2, 6, 4, 5, 1, so 3^6 = 1 mod 7, confirming the theorem.",
    },
    id: "fermat-little",
    name: "Fermat's Little Theorem",
    category: "math",
    complexity: { time: "O(p)", space: "O(1)" },
    // 3^6 mod 7 = 1 – a clean verification.
    defaultInput: { a: 3, p: 7 },
    visualType: "grid",
    run,
    pseudocode: [
        "state a^(p−1) ≡ 1 (mod p) to verify",
        "multiply out a^k mod p step by step",
        "record each residue a^k mod p",
        "climb to the exponent p−1",
        "done: residue 1 confirms Fermat, else composite",
    ],
};

export default module;
