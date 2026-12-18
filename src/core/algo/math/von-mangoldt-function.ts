/**
 * von-mangoldt-function.ts - Values of the von Mangoldt function up to N.
 *
 * Lambda(n) equals log p when n is a positive power of the prime p, and zero
 * otherwise. Its partial sums form the Chebyshev function psi(x), which is a
 * central object in the analytic proof of the prime number theorem. The
 * implementation builds a smallest-prime-factor sieve and then strips every
 * factor of the smallest prime from each n.
 *
 *   Time:  O(N log N)
 *   Space: O(N) for the sieve and the values
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function bars(values: number[], active: number): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: value.toFixed(4),
        value,
        state: (index === active ? "active" : index < active ? "sorted" : "idle") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function smallestPrimeFactors(limit: number): number[] {
    const spf = Array.from({ length: limit + 1 }, (_unused, index) => index);
    for (let p = 2; p * p <= limit; p += 1) {
        if (spf[p] === p) {
            for (let multiple = p * p; multiple <= limit; multiple += p) {
                if (spf[multiple] === multiple) spf[multiple] = p;
            }
        }
    }
    return spf;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { limit?: number } | null) ?? {};
    const requested =
        typeof task.limit === "number" && Number.isFinite(task.limit) ? Math.trunc(task.limit) : 30;
    const limit = Math.max(2, Math.min(200, requested));

    const spf = smallestPrimeFactors(limit);
    const values: number[] = [];
    let running = 0;
    let step = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"],
    ): VisualFrame => ({
        stepNumber: step,
        entities: bars(values, values.length - 1),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta,
    });

    yield frame(`Build the smallest-prime-factor sieve up to ${limit}.`, 0, { limit, running: 0 });
    step += 1;

    for (let n = 2; n <= limit; n += 1) {
        yield frame(`Process n = ${n}.`, 1, { n, running, values: values.slice() });
        step += 1;

        const p = spf[n] as number;
        yield frame(`The smallest prime factor of ${n} is ${p}.`, 2, { n, p, running });
        step += 1;

        let rest = n;
        while (rest % p === 0) rest /= p;
        yield frame(
            `Divide out every factor of ${p}; ${rest === 1 ? "nothing remains" : `${rest} remains`}.`,
            2,
            {
                n,
                p,
                rest,
                running,
            },
        );
        step += 1;

        const primePower = rest === 1;
        const lambda = primePower ? Math.log(p) : 0;
        values.push(lambda);
        yield frame(
            primePower
                ? `${n} is a power of ${p}, so Lambda(${n}) = ln ${p} = ${lambda.toFixed(6)}.`
                : `${n} is not a prime power, so Lambda(${n}) = 0.`,
            3,
            { n, p, primePower, lambda, running },
        );
        step += 1;

        running += lambda;
        yield frame(`Add to the running Chebyshev sum: psi = ${running.toFixed(6)}.`, 4, {
            n,
            lambda,
            running,
        });
        step += 1;
    }

    yield frame(`Done: psi(${limit}) = ${running.toFixed(6)} after ${values.length} terms.`, 5, {
        limit,
        running,
        values: values.slice(),
    });
}

const module: AlgorithmModule = {
    id: "von-mangoldt-function",
    name: "Von Mangoldt Function",
    category: "math",
    complexity: { time: "O(N log N)", space: "O(N)" },
    defaultInput: { limit: 30 },
    visualType: "array",
    run,
    pseudocode: [
        "build the smallest-prime-factor table up to N",
        "for each n from 2 to N:",
        "let p be the smallest prime factor of n; divide out every factor of p",
        "set Lambda(n) = ln p for a prime power, otherwise 0",
        "add Lambda(n) to the running sum psi",
        "done: report the values and the final sum",
    ],
    education: {
        intuition:
            "The von Mangoldt function is designed to make logarithms of primes show up exactly once per prime power. Every integer factors into primes, so summing Lambda over divisors of n recovers log n. That identity is what makes its partial sums a convenient stand-in for counting primes.",
        invariants: [
            "Lambda(n) is nonzero exactly when n is a power of a single prime.",
            "After processing n, the running sum equals the sum of Lambda(k) for 2 <= k <= n.",
            "The sieve entry spf[m] is the smallest prime dividing m for every m up to the limit.",
        ],
        correctness:
            "The sieve marks each composite with its smallest prime divisor. For a given n, stripping that divisor repeatedly leaves 1 exactly when n had no other prime factor, that is, when n is a prime power. The value assigned is then log of the base prime, and zero otherwise, which is the definition. Adding each value in order produces the Chebyshev partial sum.",
        complexityRationale:
            "The sieve costs O(N log log N) assignments, and each n is processed by dividing out its smallest prime, at most log2(n) times, for O(N log N) total work. The sieve and the value list each hold N entries.",
        uses: [
            "Analytic number theory and the prime number theorem",
            "Explicit formulas relating primes and zeros of the zeta function",
            "Teaching multiplicative functions and sieving",
        ],
        references: [
            "Mangoldt, Beweis der Gleichung sum Lambda(d) = log n, Sitzungsberichte der Koniglich Preussischen Akademie der Wissenschaften, 1894",
            "Hardy and Wright, An Introduction to the Theory of Numbers, Oxford University Press, 2008",
        ],
        workedExample:
            "For n = 8 the smallest prime is 2 and stripping three factors leaves 1, so Lambda(8) = ln 2 = 0.6931. For n = 12, stripping 2 leaves 3, so Lambda(12) = 0. Up to 10 the nonzero values sit at 2, 4, 8 (ln 2), at 3, 9 (ln 3), at 5 and at 7, giving psi(10) = 4 ln 2 + 2 ln 3 + ln 5 + ln 7 = 7.745.",
    },
};

export default module;
