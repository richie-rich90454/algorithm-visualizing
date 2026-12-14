/**
 * sophie-germain-primes.ts - Primes p whose double plus one is also prime.
 *
 * A prime p is a Sophie Germain prime when 2p + 1 is prime as well; the second
 * prime is called a safe prime. The module sieves primes up to 2*limit + 1 once,
 * then scans the primes p up to limit and tests the safe-prime candidate. The
 * pair (p, 2p + 1) is the smallest member of a Cunningham chain of the first
 * kind.
 *
 *   Time:  O(limit log log limit)
 *   Space: O(limit)
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface SophieInput {
    limit?: number;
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
 * The Sophie Germain prime generator.
 *
 * @param input `{ limit }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as SophieInput | null) ?? {};
    const limit = Math.min(1000, Math.max(3, Math.trunc(typeof task.limit === "number" ? task.limit : 100)));
    const bound = 2 * limit + 1;
    const composite = new Array<boolean>(bound + 1).fill(false);
    for (let n = 2; n * n <= bound; n += 1) {
        if (composite[n]) continue;
        for (let multiple = n * n; multiple <= bound; multiple += n) composite[multiple] = true;
    }

    const primes: number[] = [];
    for (let n = 2; n <= limit; n += 1) if (!composite[n]) primes.push(n);

    const sophie: Array<[number, number]> = [];
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeBars([{ label: `sieved up to ${bound}`, value: bound }]),
        edges: [],
        description: `Sieve primes up to ${bound} so that 2p + 1 can be tested for every p up to ${limit}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { limit, bound },
    };
    step += 1;

    for (const p of primes) {
        yield {
            stepNumber: step,
            entities: makeBars([{ label: `p = ${p}`, value: p }]),
            edges: [],
            description: `Consider the prime ${p}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { p },
        };
        step += 1;

        const q = 2 * p + 1;
        yield {
            stepNumber: step,
            entities: makeBars([
                { label: `p = ${p}`, value: p },
                { label: `q = 2p + 1 = ${q}`, value: q },
            ]),
            edges: [],
            description: `The safe-prime candidate is q = ${q}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { p, q, qPrime: !composite[q] },
        };
        step += 1;

        if (!composite[q]) {
            sophie.push([p, q]);
            yield {
                stepNumber: step,
                entities: makeBars(
                    [
                        { label: `p = ${p}`, value: p },
                        { label: `q = ${q} is prime`, value: q },
                    ],
                    ["sorted", "sorted"],
                ),
                edges: [],
                description: `${q} is prime, so ${p} is a Sophie Germain prime with safe prime ${q}.`,
                codeLineNumber: 3,
                layout: "array",
                meta: { p, q },
            };
            step += 1;
        }
    }

    yield {
        stepNumber: step,
        entities: makeBars(
            sophie.length === 0
                ? [{ label: "none found", value: 0 }]
                : sophie.map(([p, q]) => ({ label: `${p} -> ${q}`, value: p })),
            ["sorted"],
        ),
        edges: [],
        description: `Found ${sophie.length} Sophie Germain primes up to ${limit}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { limit, sophie: sophie.map((pair) => [...pair]) },
    };
}

/** The Sophie Germain primes module. */
const module: AlgorithmModule = {
    id: "sophie-germain-primes",
    name: "Sophie Germain Primes",
    category: "math",
    complexity: { time: "O(limit log log limit)", space: "O(limit)" },
    defaultInput: { limit: 100 },
    visualType: "array",
    run,
    pseudocode: [
        "sieve primes up to 2 * limit + 1",
        "for each prime p up to limit",
        "let q = 2p + 1 be the safe-prime candidate",
        "if q is prime, record p as a Sophie Germain prime",
        "report the Sophie Germain primes and their safe primes",
    ],
    education: {
        intuition:
            "Many number-theory questions ask whether a simple transformation of a prime stays prime. Doubling and adding one is the smallest such map, and the primes that survive it are named after Sophie Germain, who used them in her work on Fermat's Last Theorem.",
        invariants: [
            "The sieve marks exactly the composite numbers up to 2*limit + 1.",
            "Every candidate p comes from the sieve, so p is prime.",
            "The pair (p, 2p + 1) is recorded only when the sieve marks 2p + 1 as prime.",
            "Each p is visited once, in increasing order.",
        ],
        correctness:
            "The sieve of Eratosthenes marks a number composite exactly when it has a nontrivial factor, so the primality tests for p and for 2p + 1 are exact. The scan covers every prime p up to the limit and records precisely those whose double plus one is prime, which is the definition of a Sophie Germain prime. Hence the reported pairs are exactly the Sophie Germain primes in range together with their safe primes.",
        complexityRationale:
            "The sieve touches each multiple of each prime once, for O(limit log log limit) marking operations, and the scan performs O(limit) constant-time checks. The composite table of size 2*limit + 2 dominates the space.",
        uses: [
            "Generating safe primes for cryptographic groups",
            "Studying Cunningham chains",
            "Historical number theory related to Fermat's Last Theorem",
        ],
        references: [
            "Sophie Germain, Remarques sur plusieurs assertions de Legendre, 1823",
            "Ribenboim, The Book of Prime Number Records",
            "OEIS A005384, Sophie Germain primes",
        ],
        workedExample:
            "For p = 2 the candidate is 5, which is prime, so 2 is a Sophie Germain prime with safe prime 5. For p = 7 the candidate is 15 = 3 * 5, which is composite, so 7 is rejected. For p = 11 the candidate is 23, which is prime, so 11 is accepted.",
    },
};

export default module;
