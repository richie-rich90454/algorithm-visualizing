/**
 * crt-generalized.ts – Chinese Remainder Theorem (general / non-coprime moduli)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The generalized CRT handles moduli that are *not* pairwise coprime. It
 * merges the congruences two at a time: given x ≡ a (mod m) and x ≡ b (mod n),
 * a solution exists iff gcd(m, n) divides (a − b), in which case the pair is
 * combined into a single congruence x ≡ x0 (mod lcm(m, n)). Repeating over
 * all pairs yields the final solution or reports inconsistency.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k · log max m)
 *   Space: O(k)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The congruence pair being merged is YELLOW (comparing).
 *   - A successful merge is GREEN (sorted).
 *   - An inconsistent pair is RED (swapped).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The pairwise-coprime CRT is the special case.
 *   - This generalization is what is actually implemented in libraries.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Extended Euclid: returns { x, y, gcd }. */
function extendedGcd(a: number, b: number): { x: number; y: number; gcd: number } {
    if (b === 0) {
        return { x: 1, y: 0, gcd: a };
    }
    const { x, y, gcd } = extendedGcd(b, a % b);
    return { x: y, y: x - Math.trunc(a / b) * y, gcd };
}

/** Least common multiple. */
function lcm(a: number, b: number): number {
    return Math.abs(a * b) / extendedGcd(a, b).gcd;
}

/**
 * Build a grid of cells showing the merge progress.
 *
 * @param values The merged congruence counts.
 * @param activeIndex The pair being merged.
 * @returns Cell entities in a single row.
 */
function makeCells(values: number[], activeIndex = -1): VisualEntity[] {
    return values.map((value, index) => ({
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
 * The CRT (generalized) generator.
 *
 * @param input `{ remainders, moduli }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { remainders?: number[]; moduli?: number[] } | null) ?? {};
    const remainders = task.remainders ?? [2, 4, 1];
    const moduli = task.moduli ?? [4, 6, 3];

    let step = 0;
    const progress: number[] = [];

    // Frame 0: the setup.
    yield {
        stepNumber: step,
        entities: makeCells([1]),
        edges: [],
        description: `Solving x ≡ [${remainders.join(", ")}] (mod [${moduli.join(", ")}]) with possibly non-coprime moduli.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { step },
    };
    step += 1;

    // Merge two congruences into one.
    const merge = (
        a: number,
        m: number,
        b: number,
        n: number,
    ): { x: number; mod: number } | null => {
        const { x, gcd } = extendedGcd(m, n);
        const diff = b - a;
        if (diff % gcd !== 0) {
            return null; // inconsistent
        }
        // x ≡ a + m·(x·diff/gcd) (mod lcm(m, n))
        const multiplier = (x * (diff / gcd)) % n;
        const merged = (((a + m * multiplier) % lcm(m, n)) + lcm(m, n)) % lcm(m, n);
        return { x: merged, mod: lcm(m, n) };
    };

    // Start with the first congruence.
    let currentX = remainders[0] ?? 0;
    let currentMod = moduli[0] ?? 1;
    let inconsistent = false;

    for (let i = 1; i < moduli.length; i += 1) {
        const next = merge(currentX, currentMod, remainders[i] ?? 0, moduli[i] ?? 1);
        progress.push(i);
        const pairGcd = extendedGcd(currentMod, moduli[i] ?? 1).gcd;

        yield {
            stepNumber: step,
            entities: makeCells(progress, progress.length - 1),
            edges: [],
            description: `Pair ${i}: gcd(${currentMod}, ${moduli[i]}) = ${pairGcd}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { gcd: pairGcd },
        };
        step += 1;

        if (next === null) {
            inconsistent = true;
            yield {
                stepNumber: step,
                entities: makeCells(progress, progress.length - 1),
                edges: [],
                description: `Pair ${i} is inconsistent – ${pairGcd} does not divide ${(remainders[i] ?? 0) - currentX} – no solution exists.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: { inconsistent: true },
            };
            step += 1;
            break;
        }

        yield {
            stepNumber: step,
            entities: makeCells(progress, progress.length - 1),
            edges: [],
            description: `Pair ${i} is compatible because ${pairGcd} divides the difference.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { compatible: true },
        };
        step += 1;

        currentX = next.x;
        currentMod = next.mod;

        yield {
            stepNumber: step,
            entities: makeCells(progress, progress.length - 1),
            edges: [],
            description: `Merged pair ${i}: x ≡ ${currentX} (mod ${currentMod}).`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { x: currentX, modulus: currentMod },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(progress),
        edges: [],
        description: inconsistent
            ? "No solution exists (inconsistent congruences)."
            : `Solution: x ≡ ${currentX} (mod ${currentMod}).`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { solution: currentX, modulus: currentMod, inconsistent },
    };
}

/** The CRT (generalized) module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "The generalized Chinese Remainder Theorem handles moduli that share factors. It merges congruences two at a time: two equations x = a (mod m) and x = b (mod n) are compatible exactly when gcd(m, n) divides a - b. A compatible pair collapses into one congruence modulo lcm(m, n), and repeating this resolves the whole system.",
        invariants: [
            "Each merge replaces two congruences by one equivalent congruence modulo their lcm.",
            "A pair with gcd(m, n) not dividing a - b proves the system inconsistent.",
            "After all merges the single congruence describes every solution.",
        ],
        correctness:
            "Two residue classes intersect iff a - b is divisible by gcd(m, n), and the intersection is a single class modulo lcm(m, n). Merging is therefore equivalence-preserving. Applying it inductively over all congruences either yields one class describing all solutions or exposes an irreconcilable pair.",
        complexityRationale:
            "Each of up to k merges computes a gcd and an extended Euclid inverse, O(log max m) time, so total time is O(k log max m). The working congruence list uses O(k) space.",
        uses: [
            "Solving residue systems in libraries where moduli need not be coprime",
            "Signal processing reconstruction from overlapping modular samples",
            "Cryptographic protocols with non-coprime moduli",
        ],
        references: [
            "Knuth, The Art of Computer Programming, Vol. 2, Section 4.3.2",
            "Niven and Zuckerman, An Introduction to the Theory of Numbers, Chapter 4",
        ],
        workedExample:
            "Merge x = 2 (mod 4) with x = 4 (mod 6): gcd is 2 and 2 divides 2, so they combine to x = 10 (mod 12). Merging with x = 1 (mod 3) is consistent and keeps x = 10 (mod 12) as the solution class.",
    },
    id: "crt-generalized",
    name: "CRT (Generalized)",
    category: "math",
    complexity: { time: "O(k·log max m)", space: "O(k)" },
    // x ≡ 2 (mod 4), 4 (mod 6), 1 (mod 3) – merges to x ≡ 10 (mod 12).
    defaultInput: { remainders: [2, 4, 1], moduli: [4, 6, 3] },
    visualType: "grid",
    run,
    pseudocode: [
        "state congruences with possibly shared factors",
        "take the next pair and compute gcd(m, n)",
        "if gcd divides a - b the pair is compatible, otherwise there is no solution",
        "merge a compatible pair into one congruence modulo lcm",
        "done: merged x (mod M), or no solution",
    ],
};

export default module;
