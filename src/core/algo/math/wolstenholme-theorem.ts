/**
 * wolstenholme-theorem.ts - Test the harmonic numerator divisibility theorem.
 *
 * Wolstenholme's theorem states that for every prime p at least 5 the
 * numerator of the harmonic number H(p-1) = 1 + 1/2 + ... + 1/(p-1), written
 * in lowest terms, is divisible by p squared. A prime for which p cubed also
 * divides the numerator is called a Wolstenholme prime; only 16843 and
 * 2124679 are known. The module builds H(p-1) exactly with BigInt fractions,
 * reduces it with the gcd, and checks the two divisibility conditions.
 *
 *   Time:  O(P * p) BigInt operations for primes up to P
 *   Space: O(p) digits per fraction
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface WolstenholmeInput {
    limit?: number;
}

/** Euclidean algorithm on BigInt values. */
function gcd(a: bigint, b: bigint): bigint {
    let x = a < 0n ? -a : a;
    let y = b < 0n ? -b : b;
    while (y !== 0n) {
        const t = x % y;
        x = y;
        y = t;
    }
    return x;
}

/** Sieve of Eratosthenes returning every prime up to and including limit. */
function primesUpTo(limit: number): number[] {
    const composite = new Array<boolean>(limit + 1).fill(false);
    const primes: number[] = [];
    for (let n = 2; n <= limit; n += 1) {
        if (composite[n]) continue;
        primes.push(n);
        for (let multiple = n * n; multiple <= limit; multiple += n) composite[multiple] = true;
    }
    return primes;
}

function makeBars(
    items: Array<{ label: string; value: number | string }>,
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
 * The Wolstenholme theorem generator.
 *
 * @param input `{ limit }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as WolstenholmeInput | null) ?? {};
    const limit = Math.min(60, Math.max(5, Math.trunc(typeof task.limit === "number" ? task.limit : 30)));
    const primes = primesUpTo(limit);
    const wolstenholme: number[] = [];
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeBars(primes.map((p) => ({ label: String(p), value: p }))),
        edges: [],
        description: `Sieved ${primes.length} primes up to ${limit}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { limit, primes: [...primes] },
    };
    step += 1;

    for (const p of primes) {
        if (p < 5) continue;

        yield {
            stepNumber: step,
            entities: makeBars([{ label: `p = ${p}`, value: p }, { label: "H = 0/1", value: "0/1" }]),
            edges: [],
            description: `Start H = 0/1 for the prime ${p}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { prime: p },
        };
        step += 1;

        let num = 0n;
        let den = 1n;
        for (let k = 1; k < p; k += 1) {
            num = num * BigInt(k) + den;
            den *= BigInt(k);
            const g = gcd(num, den);
            num /= g;
            den /= g;
            yield {
                stepNumber: step,
                entities: makeBars([
                    { label: `k = ${k}`, value: k },
                    { label: `H = ${num}/${den}`, value: `${num}/${den}` },
                ]),
                edges: [],
                description: `Add 1/${k} to H and reduce: H = ${num}/${den}.`,
                codeLineNumber: 2,
                layout: "array",
                meta: { prime: p, k, numerator: num.toString(), denominator: den.toString() },
            };
            step += 1;
        }

        const p2 = BigInt(p) * BigInt(p);
        const p3 = p2 * BigInt(p);
        const divisibleBySquare = num % p2 === 0n;
        const divisibleByCube = num % p3 === 0n;

        yield {
            stepNumber: step,
            entities: makeBars([
                { label: `numerator = ${num}`, value: num.toString() },
                { label: `p^2 = ${p2}`, value: p2.toString() },
            ]),
            edges: [],
            description: `The reduced numerator is ${num}; check whether ${p2} divides it.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { prime: p, numerator: num.toString(), divisibleBySquare },
        };
        step += 1;

        if (divisibleByCube) wolstenholme.push(p);
        yield {
            stepNumber: step,
            entities: makeBars([
                { label: `p^3 = ${p3}`, value: p3.toString() },
                { label: divisibleByCube ? `p^3 divides` : `p^3 does not divide`, value: String(divisibleByCube) },
            ]),
            edges: [],
            description: divisibleByCube
                ? `${p3} also divides the numerator, so ${p} is a Wolstenholme prime.`
                : `${p3} does not divide the numerator, so ${p} is not a Wolstenholme prime.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { prime: p, divisibleByCube },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeBars(
            wolstenholme.length === 0
                ? [{ label: "no Wolstenholme primes", value: 0 }]
                : wolstenholme.map((p) => ({ label: `Wolstenholme prime ${p}`, value: p })),
            ["sorted"],
        ),
        edges: [],
        description:
            wolstenholme.length === 0
                ? `Every prime up to ${limit} satisfies the p^2 divisibility; none is a Wolstenholme prime.`
                : `Wolstenholme primes up to ${limit}: ${wolstenholme.join(", ")}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { limit, wolstenholme: [...wolstenholme] },
    };
}

/** The Wolstenholme theorem module. */
const module: AlgorithmModule = {
    id: "wolstenholme-theorem",
    name: "Wolstenholme's Theorem",
    category: "math",
    complexity: { time: "O(p) BigInt operations per prime", space: "O(p) digits" },
    defaultInput: { limit: 30 },
    visualType: "array",
    run,
    pseudocode: [
        "sieve the primes up to the limit",
        "for each prime p at least 5, start the harmonic fraction H = 0/1",
        "for k = 1 to p - 1, add 1/k to H and reduce with the gcd",
        "check whether p squared divides the numerator of H",
        "if p cubed also divides the numerator, mark p as a Wolstenholme prime",
        "report the primes checked and any Wolstenholme primes",
    ],
    education: {
        intuition:
            "A sum of unit fractions hides a large common denominator. Clearing that denominator and reducing the result exposes a numerator with surprising divisibility: for a prime p, the numerator of H(p-1) always carries a factor of p squared. The theorem turns this curiosity into a test, and the rare primes that carry a third factor get their own name.",
        invariants: [
            "After each addition the fraction is stored in lowest terms, so gcd(numerator, denominator) is 1.",
            "The denominator divides (p-1)! and is therefore not divisible by p.",
            "The reduced numerator is congruent to the unreduced common-denominator numerator modulo p squared, because the denominator is invertible modulo p squared.",
            "A prime is listed as Wolstenholme only when p cubed divides the reduced numerator.",
        ],
        correctness:
            "Writing H(p-1) with common denominator D = (p-1)! gives N = sum of D/k. Since p does not divide D, p squared divides the reduced numerator exactly when p squared divides N. Grouping the terms in pairs k and p-k shows N is congruent to 0 modulo p squared for p at least 5, which is Wolstenholme's theorem. The third-power test is applied to the same reduced numerator, so the reported list is exactly the set of primes below the limit whose numerator is divisible by p cubed.",
        complexityRationale:
            "For a prime p the loop performs p-1 fraction additions. Each addition multiplies and reduces BigInt values with O(p) digits, so the work per prime is O(p) BigInt operations and the running fraction needs O(p) digits of storage.",
        uses: [
            "Studying congruences of harmonic numbers",
            "Searching for and certifying Wolstenholme primes",
            "Exercising exact rational arithmetic with BigInt",
        ],
        references: [
            "Wolstenholme, On certain properties of prime numbers, Quarterly Journal of Pure and Applied Mathematics, 1862",
            "McIntosh, On the converse of Wolstenholme's theorem, Acta Arithmetica, 1995",
            "OEIS A088164, Wolstenholme primes",
        ],
        workedExample:
            "For p = 7, H(6) = 1 + 1/2 + 1/3 + 1/4 + 1/5 + 1/6 = 49/20. The numerator 49 is divisible by 7 squared = 49 but not by 7 cubed = 343, so 7 is not a Wolstenholme prime.",
    },
};

export default module;
