/**
 * yellowstone-permutation.ts – The Yellowstone permutation.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Start 1, 2, 3. For every later position pick the smallest unused number that
 * is coprime with the previous term but shares a factor with the term before
 * it. The rule is easy to state and produces a permutation of the positive
 * integers: every number eventually appears exactly once. This module builds
 * the first few terms and shows each candidate that was tried.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(t * c * log c) for t terms and c candidates tried
 *   Space: O(t) for the sequence and used set
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per term, labeled with its value.
 *   - The newest accepted term is YELLOW (comparing).
 *   - The two reference terms for the next choice are PURPLE (pivot).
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

function bars(
    sequence: number[],
    candidate: number | null = null,
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    const values = candidate === null ? sequence : [...sequence, candidate];
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: String(value),
        value,
        state:
            states.get(index) ??
            (index === values.length - 1
                ? "comparing"
                : index >= values.length - 3
                  ? "pivot"
                  : "idle"),
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, value, candidate: candidate !== null && index === values.length - 1 },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { terms?: number } | null) ?? {};
    const target =
        typeof task.terms === "number" ? Math.max(4, Math.min(40, Math.trunc(task.terms))) : 12;

    const sequence = [1, 2, 3];
    const used = new Set(sequence);
    let step = 0;

    yield {
        stepNumber: step,
        entities: bars(sequence),
        edges: [],
        description: "Seed the permutation with 1, 2, 3.",
        codeLineNumber: 0,
        layout: "array",
        meta: { sequence: sequence.slice(), position: 3 },
    };
    step += 1;

    while (sequence.length < target) {
        const previous = sequence[sequence.length - 1]!;
        const before = sequence[sequence.length - 2]!;
        let candidate = 4;

        yield {
            stepNumber: step,
            entities: bars(sequence, candidate),
            edges: [],
            description: `Position ${sequence.length + 1}: try the smallest unused number.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { position: sequence.length + 1, candidate, previous, before },
        };
        step += 1;

        let chosen = -1;
        for (let attempt = 0; attempt < 100000; attempt += 1) {
            while (used.has(candidate)) candidate += 1;

            const withPrevious = gcd(candidate, previous);
            yield {
                stepNumber: step,
                entities: bars(sequence, candidate),
                edges: [],
                description: `gcd(${candidate}, ${previous}) = ${withPrevious}; it must equal 1.`,
                codeLineNumber: 4,
                layout: "array",
                meta: { candidate, previous, gcdPrevious: withPrevious },
            };
            step += 1;

            const withBefore = gcd(candidate, before);
            yield {
                stepNumber: step,
                entities: bars(sequence, candidate),
                edges: [],
                description: `gcd(${candidate}, ${before}) = ${withBefore}; it must be greater than 1.`,
                codeLineNumber: 5,
                layout: "array",
                meta: { candidate, before, gcdBefore: withBefore },
            };
            step += 1;

            if (withPrevious === 1 && withBefore > 1) {
                chosen = candidate;
                break;
            }

            yield {
                stepNumber: step,
                entities: bars(sequence, candidate),
                edges: [],
                description: `Reject ${candidate}; try the next unused number.`,
                codeLineNumber: 6,
                layout: "array",
                meta: { candidate, rejected: true },
            };
            step += 1;
            candidate += 1;
        }
        if (chosen < 0) break;

        sequence.push(chosen);
        used.add(chosen);
        yield {
            stepNumber: step,
            entities: bars(sequence),
            edges: [],
            description: `Accept ${chosen}; it is now used.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { candidate: chosen, sequence: sequence.slice(), used: used.size },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: bars(sequence),
            edges: [],
            description: `Continue until ${target} terms are present.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { length: sequence.length, target },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: bars(sequence, null, new Map(sequence.map((_, index) => [index, "sorted"]))),
        edges: [],
        description: `Done: the first ${sequence.length} Yellowstone terms are ${sequence.join(", ")}.`,
        codeLineNumber: 7,
        layout: "array",
        meta: {
            sequence: sequence.slice(),
            length: sequence.length,
            distinct: new Set(sequence).size,
        },
    };
}

const module: AlgorithmModule = {
    id: "yellowstone-permutation",
    name: "Yellowstone Permutation",
    category: "math",
    complexity: { time: "O(t * c * log c)", space: "O(t)" },
    defaultInput: { terms: 12 },
    visualType: "array",
    run,
    pseudocode: [
        "otherwise append it and mark it used",
        "start with the sequence [1, 2, 3] and the used set {1, 2, 3}",
        "repeat until the requested number of terms is reached",
        "for each new position, try the smallest unused candidate",
        "require gcd(candidate, previous term) = 1",
        "require gcd(candidate, term before previous) > 1",
        "if the candidate fails either test, try the next unused number",
        "done: return the Yellowstone permutation prefix",
    ],
    education: {
        intuition:
            "The Yellowstone rule balances two pressures: stay coprime with the last term, but share a factor with the term two steps back. That tension forces the sequence to keep finding fresh numbers instead of locking into multiples of a single prime, and the result is conjectured and experimentally seen to be a permutation of all positive integers.",
        invariants: [
            "All terms are distinct.",
            "Consecutive terms are always coprime.",
            "From the fourth term on, terms two apart share a common factor greater than 1.",
            "The chosen term is the smallest unused number satisfying both tests.",
        ],
        correctness:
            "The candidate loop skips used numbers and tests every remaining integer in increasing order, so the first one passing both gcd conditions is exactly the definition's choice. Appending it and marking it used keeps the sequence distinct. Termination for a finite target follows because the search is unbounded and a valid candidate exists infinitely often, which is the nontrivial part of the permutation conjecture.",
        complexityRationale:
            "For each new term the algorithm may test several candidates, and each test runs Euclid's gcd in logarithmic time. Building t terms costs the sum of those tests, and the sequence and used set each hold t entries.",
        uses: [
            "Generating varied test permutations",
            "Teaching greedy selection with two constraints",
            "Studying coprime and shared-factor patterns",
            "Recreational and experimental number theory",
        ],
        references: [
            "OEIS A098550, Yellowstone permutation",
            "Applegate, Pol, Sloane, The Yellowstone Permutation, Journal of Integer Sequences, 2015",
        ],
        workedExample:
            "After 1, 2, 3 the candidate 4 is coprime with 3 and shares the factor 2 with 2, so it is accepted. Next, 5, 6, 7, and 8 are rejected and 9 is accepted because gcd(9, 4) = 1 and gcd(9, 3) = 3. Then 8 follows, since gcd(8, 9) = 1 and gcd(8, 4) = 4. The sequence begins 1, 2, 3, 4, 9, 8, 15.",
    },
};

export default module;
