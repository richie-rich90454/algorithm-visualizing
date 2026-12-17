/**
 * euclid-mullin-sequence.ts - The Euclid-Mullin Sequence.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Start with 2. Multiply all terms so far and add one, then take the smallest
 * prime factor of that number as the next term. The construction is Euclid's
 * classic proof that infinitely many primes exist turned into an explicit
 * sequence: the new number is coprime to every earlier term, so its smallest
 * factor is a prime that has not appeared yet.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(sqrt(candidate)) per term by trial division
 *   Space: O(1) plus the stored terms
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 holds the terms found so far.
 *   - The candidate product + 1 sits below it.
 *   - The divisor being tested is YELLOW (comparing).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every term is prime and no term repeats.
 *   - The sequence is not known to be finite or infinite explicitly; it is
 *     defined greedily and its terms grow extremely fast.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Build the display cells: terms on top, candidate and divisor below. */
function makeCells(
    terms: bigint[],
    candidate: bigint | null,
    divisor: bigint | null,
): VisualEntity[] {
    const entities: VisualEntity[] = terms.map((value, index) => ({
        id: `term-${index}`,
        type: "cell" as const,
        label: value.toString(),
        value: value.toString(),
        state: "sorted" as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col: index, kind: "term" },
    }));
    if (candidate !== null) {
        entities.push({
            id: "candidate",
            type: "cell" as const,
            label: candidate.toString(),
            value: candidate.toString(),
            state: "highlight" as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 1, col: 0, kind: "candidate" },
        });
    }
    if (divisor !== null) {
        entities.push({
            id: "divisor",
            type: "cell" as const,
            label: divisor.toString(),
            value: divisor.toString(),
            state: "comparing" as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 2, col: 0, kind: "divisor" },
        });
    }
    return entities;
}

/**
 * The Euclid-Mullin generator.
 *
 * @param input `{ terms }` - how many terms to produce (capped for speed).
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { terms?: number } | null) ?? {};
    const target =
        typeof task.terms === "number" && Number.isFinite(task.terms)
            ? Math.max(1, Math.min(8, Math.trunc(task.terms)))
            : 8;

    const terms: bigint[] = [2n];
    let product = 2n;
    let step = 0;

    // Frame 0: the seed.
    yield {
        stepNumber: step,
        entities: makeCells(terms, null, null),
        edges: [],
        description: `Euclid-Mullin starts at 2; aiming for ${target} term(s).`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { terms: terms.map(String), target, product: product.toString() },
    };
    step += 1;

    while (terms.length < target) {
        // Loop condition.
        yield {
            stepNumber: step,
            entities: makeCells(terms, null, null),
            edges: [],
            description: `${terms.length} of ${target} terms; build the next one.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { terms: terms.map(String), target, product: product.toString() },
        };
        step += 1;

        const candidate = product + 1n;

        // Form the candidate.
        yield {
            stepNumber: step,
            entities: makeCells(terms, candidate, null),
            edges: [],
            description: `Candidate = product + 1 = ${candidate}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { terms: terms.map(String), target, candidate: candidate.toString() },
        };
        step += 1;

        let factor: bigint | null = null;
        let divisor = 2n;
        while (divisor * divisor <= candidate) {
            // One trial divisor.
            yield {
                stepNumber: step,
                entities: makeCells(terms, candidate, divisor),
                edges: [],
                description:
                    candidate % divisor === 0n
                        ? `${divisor} divides ${candidate}.`
                        : `${divisor} does not divide ${candidate}; try the next.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: {
                    terms: terms.map(String),
                    target,
                    candidate: candidate.toString(),
                    divisor: divisor.toString(),
                },
            };
            step += 1;

            if (candidate % divisor === 0n) {
                factor = divisor;
                break;
            }
            divisor = divisor === 2n ? 3n : divisor + 2n;
        }
        if (factor === null) factor = candidate;

        // Smallest prime factor found.
        yield {
            stepNumber: step,
            entities: makeCells(terms, candidate, factor),
            edges: [],
            description: `Smallest prime factor of ${candidate} is ${factor}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: {
                terms: terms.map(String),
                target,
                candidate: candidate.toString(),
                factor: factor.toString(),
            },
        };
        step += 1;

        terms.push(factor);
        product *= factor;

        // Append and update the product.
        yield {
            stepNumber: step,
            entities: makeCells(terms, null, null),
            edges: [],
            description: `Append ${factor}; the product is now ${product}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { terms: terms.map(String), target, product: product.toString() },
        };
        step += 1;
    }

    // Final summary.
    yield {
        stepNumber: step,
        entities: makeCells(terms, null, null),
        edges: [],
        description: `First ${target} Euclid-Mullin terms: ${terms.join(", ")}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { terms: terms.map(String), target, product: product.toString() },
    };
}

/** The Euclid-Mullin module, registered with the engine. */
const module: AlgorithmModule = {
    id: "euclid-mullin-sequence",
    name: "Euclid-Mullin Sequence",
    category: "math",
    complexity: { time: "O(sqrt(a_n))", space: "O(n)" },
    defaultInput: { terms: 8 },
    visualType: "grid",
    run,
    pseudocode: [
        "start with the sequence [2] and product ← 2",
        "while the sequence is shorter than n:",
        "candidate ← product + 1",
        "test divisors d = 2, 3, 5, ... while d² ≤ candidate",
        "the first d that divides candidate is the next prime; append it and multiply it into product",
        "done: return the first n terms",
    ],
    education: {
        intuition:
            "Euclid proved there are infinitely many primes by multiplying a finite list and adding one. Euclid-Mullin does that concretely: each new term is the smallest prime factor of the running product plus one, which is guaranteed to be a prime not seen before.",
        invariants: [
            "Every term is prime.",
            "The running product is exactly the product of all terms so far.",
            "The candidate product + 1 is coprime to every earlier term, so its smallest factor is new.",
        ],
        correctness:
            "Suppose all primes in the sequence so far are p1...pk with product P. Every pi divides P, so none divides P+1; hence any prime factor of P+1 is outside the list. Taking the smallest one gives a well-defined new prime, and the sequence never repeats.",
        complexityRationale:
            "Trial division tests divisors up to the square root of the candidate, so one term costs about sqrt(candidate) modular reductions. The candidates grow super-exponentially in practice, which is why only a few terms are practical to compute.",
        uses: [
            "Concrete illustration of Euclid's infinitude proof",
            "Studying the growth of a greedy prime sequence",
            "Teaching big-integer arithmetic and trial division",
        ],
        references: [
            "Euclid, Elements, Book IX, Proposition 20",
            "Mullin, Recurrence of primes, Bulletin of the AMS, 1963",
            "Sloane, OEIS A000945, the Euclid-Mullin sequence",
        ],
        workedExample:
            "Start 2. The candidate 2+1 = 3 is prime, giving 3. Then 2·3+1 = 7, giving 7. Then 2·3·7+1 = 43, giving 43. Then 2·3·7·43+1 = 1807 = 13·139, so the next term is 13.",
    },
};

export default module;
