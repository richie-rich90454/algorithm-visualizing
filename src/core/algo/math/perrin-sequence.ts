/**
 * perrin-sequence.ts – Perrin Sequence
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Perrin sequence starts 3, 0, 2 and then follows P(n) = P(n-2) + P(n-3).
 * Its growth rate approaches the plastic constant, the real root of
 * x³ = x + 1. The sequence is famous for a prime test: if n is prime then n
 * divides P(n). The converse fails – the rare composite n that still divides
 * P(n) is called a Perrin pseudoprime.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(N) to build the terms, O(N√N) with the trial-division prime check
 *   Space: O(N) for the stored terms
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The newest term is PINK (highlight).
 *   - The three-term window is YELLOW (comparing).
 *   - A prime whose divisibility test passes is GREEN (sorted).
 *   - A value that fails its test is RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every prime n satisfies n | P(n); this is necessary, not sufficient.
 *   - P(n) is even exactly when n is a multiple of 3 (for n ≥ 3).
 *   - The generating function is (3 - x²) / (1 - x² - x³).
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_N = 24;

function makeBars(values: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: String(value),
        value,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function isPrime(value: number): boolean {
    if (value < 2) {
        return false;
    }
    for (let d = 2; d * d <= value; d += 1) {
        if (value % d === 0) {
            return false;
        }
    }
    return true;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    const requested = typeof task.n === "number" ? Math.floor(task.n) : DEFAULT_N;
    const n = requested >= 3 && requested <= 40 ? requested : DEFAULT_N;

    const terms: number[] = [3, 0, 2];
    let step = 0;
    let pseudoprimes = 0;

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        line: number,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(terms, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: { n, pseudoprimes, ...extra },
    });

    yield frame(new Map(), "Start with P(0) = 3, P(1) = 0, P(2) = 2.", 0);
    step += 1;

    for (let i = 3; i <= n; i += 1) {
        terms.push((terms[i - 2] as number) + (terms[i - 3] as number));
        yield frame(new Map([[i, "highlight"]]), `P(${i}) = P(${i - 2}) + P(${i - 3}) = ${terms[i]}.`, 1);
        step += 1;

        const windowStates = new Map<number, EntityState>([
            [i - 2, "comparing"],
            [i - 1, "comparing"],
            [i, "comparing"],
        ]);
        yield frame(windowStates, `Sliding the window to (${i - 2}, ${i - 1}, ${i}).`, 2);
        step += 1;
    }

    for (let m = 2; m <= n; m += 1) {
        const term = terms[m] as number;
        const divides = term % m === 0;
        const prime = isPrime(m);
        yield frame(
            new Map([[m, divides ? "comparing" : "idle"]]),
            `Test m = ${m}: P(${m}) = ${term}; ${m} ${divides ? "divides" : "does not divide"} P(${m}).`,
            3,
            { m, term, divides },
        );
        step += 1;

        if (divides) {
            if (prime) {
                yield frame(
                    new Map([[m, "sorted"]]),
                    `${m} is prime, and as required ${m} divides P(${m}).`,
                    4,
                    { m, term, prime: true },
                );
            } else {
                pseudoprimes += 1;
                yield frame(
                    new Map([[m, "error"]]),
                    `${m} is composite but divides P(${m}) – a Perrin pseudoprime.`,
                    4,
                    { m, term, prime: false },
                );
            }
            step += 1;
        }
    }

    const finalStates = new Map<number, EntityState>();
    for (let i = 0; i < terms.length; i += 1) {
        finalStates.set(i, "sorted");
    }
    yield frame(
        finalStates,
        `Done: ${terms.length} terms and ${pseudoprimes} Perrin pseudoprime(s) up to ${n}.`,
        5,
        { terms: [...terms] },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "The Perrin sequence adds the term two steps back to the term three steps back. It grows like powers of the plastic constant. The interesting part is a one-way prime test: every prime n divides P(n). Checking n | P(n) can therefore flag candidates, but a composite passing the test is a pseudoprime, not a prime.",
        invariants: [
            "P(n) = P(n-2) + P(n-3) for every n ≥ 3.",
            "The characteristic polynomial x³ - x - 1 has roots related to the plastic constant.",
            "For prime n, the sequence modulo n repeats with a period dividing the order of its companion matrix, which forces n | P(n).",
        ],
        correctness:
            "The recurrence is applied exactly as defined, so the generated terms are the Perrin numbers. The divisibility observation is a theorem: for prime n, the companion matrix of x³ - x - 1 satisfies a freshman's-dream identity modulo n, giving P(n) ≡ 0 (mod n). The module reports the test result but never claims the converse, which is why composites that pass are labeled pseudoprimes.",
        complexityRationale:
            "Each new term is one addition, so building N terms is O(N). The prime check by trial division costs O(√m) per m, for O(N√N) total, and storing the terms costs O(N) space.",
        uses: [
            "Demonstrating necessary but not sufficient primality tests",
            "Studying the plastic constant and cubic recurrences",
            "Generating combinatorial sequences related to Padovan numbers",
        ],
        references: [
            "Perrin, Query 1484, L'Intermédiaire des Mathématiciens, 1899",
            "OEIS A001608 – Perrin sequence",
            "Adams and Shanks, Strong primality tests that are not sufficient, Math. Comp., 1982",
        ],
        workedExample:
            "Starting 3, 0, 2 gives P(3) = P(1) + P(0) = 3, P(4) = P(2) + P(1) = 2, P(5) = P(3) + P(2) = 5, P(6) = P(4) + P(3) = 5, P(7) = P(5) + P(4) = 7. For m = 7, P(7) = 7 and 7 divides 7, consistent with 7 being prime.",
    },
    id: "perrin-sequence",
    name: "Perrin Sequence",
    category: "math",
    complexity: { time: "O(N)", space: "O(N)" },
    defaultInput: { n: DEFAULT_N },
    visualType: "array",
    run,
    pseudocode: [
        "start with P(0) ← 3, P(1) ← 0, P(2) ← 2",
        "for n ← 3 to N: P(n) ← P(n-2) + P(n-3)",
        "slide the three-term window and keep the new term",
        "for each m ≥ 2: test whether m divides P(m)",
        "if m is prime the test must pass; a composite that passes is a pseudoprime",
        "done: report the terms and any pseudoprimes found",
    ],
};

export default module;
