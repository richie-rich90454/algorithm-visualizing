/**
 * woodall-numbers.ts - Woodall Numbers.
 *
 * The n-th Woodall number is W(n) = n * 2^n - 1. It is the companion family
 * to the Cullen numbers (n * 2^n + 1), and like them it hides a few primes
 * among mostly composite terms: 7, 23, and 383 are the first Woodall primes.
 *
 *   Time:  O(k * sqrt(max W)) for k terms with trial division
 *   Space: O(k) for the recorded terms
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function isPrime(n: number): boolean {
    if (n < 2) return false;
    if (n % 2 === 0) return n === 2;
    for (let d = 3; d * d <= n; d += 2) {
        if (n % d === 0) return false;
    }
    return true;
}

function smallestDivisor(n: number): number {
    if (n % 2 === 0) return 2;
    for (let d = 3; d * d <= n; d += 2) {
        if (n % d === 0) return d;
    }
    return n;
}

function clamp(value: number, lo: number, hi: number): number {
    return Math.max(lo, Math.min(hi, Math.trunc(value)));
}

function bars(values: number[], primes: Set<number>): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `${value}`,
        value,
        state: (primes.has(value) ? "sorted" : index === values.length - 1 ? "active" : "idle") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { count?: number } | null) ?? {};
    const count = clamp(typeof task.count === "number" ? task.count : 10, 1, 12);

    const values: number[] = [];
    const primes = new Set<number>();
    let step = 0;

    const frame = (description: string, codeLineNumber: number, meta: VisualFrame["meta"] = {}): VisualFrame => ({
        stepNumber: step,
        entities: bars(values, primes),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { count, values: values.slice(), primes: [...primes], ...meta },
    });

    yield frame("Start with index n = 1 and an empty list of Woodall numbers.", 0);
    step += 1;

    for (let n = 1; n <= count; n += 1) {
        const w = n * 2 ** n - 1;
        values.push(w);
        yield frame(`n = ${n}: compute W = ${n} * 2^${n} - 1 = ${w}.`, 1, { n, w });
        step += 1;

        const divisor = smallestDivisor(w);
        const prime = divisor === w && isPrime(w);
        yield frame(
            prime
                ? `Trial division up to sqrt(${w}) finds no factor.`
                : `Trial division finds the factor ${divisor}.`,
            2,
            { n, w, divisor },
        );
        step += 1;

        if (prime) primes.add(w);
        yield frame(
            prime ? `Record ${w} as a Woodall prime.` : `Record ${w} as composite.`,
            3,
            { n, w, prime },
        );
        step += 1;
    }

    yield frame(`Finished all ${count} indices.`, 4, { terms: values.length });
    step += 1;

    const primeList = [...primes].sort((a, b) => a - b);
    yield frame(`Done: ${primeList.length} Woodall prime(s) among the first ${count} terms: ${primeList.join(", ") || "none"}.`, 5, {
        primeList,
    });
}

const module: AlgorithmModule = {
    id: "woodall-numbers",
    name: "Woodall Numbers",
    category: "math",
    complexity: { time: "O(k * sqrt(max W))", space: "O(k)" },
    defaultInput: { count: 10 },
    visualType: "array",
    run,
    pseudocode: [
        "start with index n = 1 and an empty list",
        "compute the Woodall number W = n * 2^n - 1",
        "test W for primality by trial division",
        "record W and whether it is prime",
        "increment n and repeat until the requested count is reached",
        "done: report the Woodall numbers and the primes among them",
    ],
    education: {
        intuition:
            "Woodall numbers grow fast because of the 2^n factor, yet their shape n * 2^n - 1 makes them easy to generate and factor with trial division for small n. Plotting the terms as bars shows the exponential climb while the green marks pick out the rare primes.",
        invariants: [
            "The list always holds W(1) through W(n) for the current index n.",
            "A term is marked prime only when trial division finds no factor up to its square root.",
            "The prime set is a subset of the recorded terms.",
        ],
        correctness:
            "Each term is computed directly from the definition, and trial division is an exact primality test. Recording the outcome after the test therefore labels every term correctly. The final summary lists exactly those terms that are prime.",
        complexityRationale:
            "Generating k terms costs k exponentiations, and each primality test costs at most O(sqrt(W(k))) divisions. Storing the k terms and the set of primes costs O(k) space.",
        uses: [
            "Recreational searches for prime-generating forms",
            "Contrasting with the Cullen numbers",
            "Teaching trial division and exponential growth",
        ],
        references: [
            "Woodall, Some factorizations of numbers of the form n * 2^n - 1, 1917",
            "Ribenboim, The Little Book of Bigger Primes, Springer",
        ],
        workedExample:
            "For n = 1 to 4 the terms are 1, 7, 23, and 63. Trial division leaves 7 and 23 prime, while 63 = 3 * 21 is composite.",
    },
};

export default module;
