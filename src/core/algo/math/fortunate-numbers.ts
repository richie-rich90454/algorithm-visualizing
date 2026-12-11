/**
 * fortunate-numbers.ts - Fortunate Numbers
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Let P be the primorial, the product of the first n primes. Fortunate's
 * construction looks for the smallest prime q strictly greater than P + 1 and
 * reports F = q - P. The first values are 3, 5, 7, 13, 23, 17, 19, 23, ...
 * (OEIS A005235). Fortunate conjectured that every F is prime; that is still
 * open, though it holds for the small values shown here.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(N * (√P + gap)) with trial-division primality
 *   Space: O(N)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the Fortunate numbers found so far.
 *   - The newest value is YELLOW (comparing), older ones GREEN (sorted).
 * ---------------------------------------------------------------------------
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_COUNT = 8;

function isPrime(value: number): boolean {
    if (value < 2) return false;
    if (value % 2 === 0) return value === 2;
    for (let divisor = 3; divisor * divisor <= value; divisor += 2) {
        if (value % divisor === 0) return false;
    }
    return true;
}

/** Smallest prime strictly greater than `limit`. */
function nextPrimeAfter(limit: number): number {
    let candidate = Math.max(2, Math.floor(limit) + 1);
    if (candidate <= 2) return 2;
    if (candidate % 2 === 0) candidate += 1;
    while (!isPrime(candidate)) candidate += 2;
    return candidate;
}

function bars(values: number[], done = false): VisualEntity[] {
    return values.map((value, index) => {
        const state: EntityState = done
            ? "sorted"
            : index === values.length - 1
              ? "comparing"
              : "sorted";
        return {
            id: `bar-${index}`,
            type: "bar" as const,
            label: String(value),
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { count?: number } | null) ?? {};
    const requested = typeof task.count === "number" ? Math.trunc(task.count) : DEFAULT_COUNT;
    const count = Math.max(1, Math.min(10, Number.isFinite(requested) ? requested : DEFAULT_COUNT));

    const fortunes: number[] = [];
    let primorial = 1;
    let lastPrime = 1;
    let step = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        extra: VisualFrame["meta"] = {},
        done = false,
    ): VisualFrame => ({
        stepNumber: step,
        entities: bars(fortunes, done),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { fortunes: fortunes.slice(), primorial, ...extra },
    });

    yield frame("Start with an empty primorial and no Fortunate numbers yet.", 0);
    step += 1;

    for (let round = 0; round < count; round += 1) {
        lastPrime = nextPrimeAfter(lastPrime);
        primorial *= lastPrime;
        yield frame(`Multiply the primorial by ${lastPrime}: P = ${primorial}.`, 1, {
            prime: lastPrime,
        });
        step += 1;

        let candidate = primorial + 2;
        yield frame(`The first candidate above P + 1 is ${candidate}.`, 2, { candidate });
        step += 1;

        while (!isPrime(candidate)) {
            yield frame(`${candidate} is composite; try the next integer.`, 3, { candidate });
            step += 1;
            candidate += 1;
        }

        const fortune = candidate - primorial;
        fortunes.push(fortune);
        yield frame(
            `${candidate} is prime, so the Fortunate number is ${candidate} - ${primorial} = ${fortune}.`,
            4,
            { candidate, fortune },
        );
        step += 1;

        yield frame(
            round + 1 < count
                ? "Record it and move on to the next primorial."
                : "All requested values are found.",
            5,
            { fortune },
        );
        step += 1;
    }

    yield frame(`Done: ${fortunes.join(", ")}.`, 6, { count }, true);
}

const module: AlgorithmModule = {
    id: "fortunate-numbers",
    name: "Fortunate Numbers",
    category: "math",
    complexity: { time: "O(N√P)", space: "O(N)" },
    defaultInput: { count: DEFAULT_COUNT },
    visualType: "array",
    run,
    pseudocode: [
        "start with P ← 1 and an empty list of Fortunate numbers",
        "multiply P by the next prime",
        "set q ← P + 2, the first candidate above P + 1",
        "while q is not prime, increase q by 1",
        "record F ← q - P",
        "repeat for the requested count",
        "done: return the Fortunate numbers",
    ],
    education: {
        intuition:
            "A primorial is a product of consecutive primes, so it is divisible by all of them. Numbers just above it are therefore hard to factor and often prime. The Fortunate number measures how far past the primorial the next prime lies.",
        invariants: [
            "P is always the product of the first n primes.",
            "q is the smallest prime strictly greater than P + 1 when it is recorded.",
            "F = q - P is positive and, in the observed range, prime.",
        ],
        correctness:
            "The candidate loop starts at P + 2, which is the smallest integer greater than P + 1, and stops at the first prime, so q is exactly the least prime above P + 1. The recorded difference is therefore the Fortunate number by definition. Multiplying P by the next prime after each round keeps the primorial invariant.",
        complexityRationale:
            "Each round scans the short gap to the next prime, testing candidates by trial division up to their square root. Over N rounds this is dominated by O(N√P), and storing N values takes O(N) space.",
        uses: [
            "Studying gaps between primes near highly composite numbers",
            "Recreational number theory and OEIS sequence exploration",
            "Teaching primorials and primality testing",
        ],
        references: [
            "Fortunate, as reported in OEIS A005235",
            "Sloane, The On-Line Encyclopedia of Integer Sequences, entry A005235",
            "Ribenboim, The New Book of Prime Number Records, 1996",
        ],
        workedExample:
            "The first primorial is 2. The first candidate above 3 is 4, which is composite, so q becomes 5. Then F = 5 - 2 = 3. The next primorial is 6, and the least prime above 7 is 11, giving F = 5.",
    },
};

export default module;
