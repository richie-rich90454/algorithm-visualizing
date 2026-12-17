import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function gcd(a: number, b: number): number {
    while (b !== 0) {
        const next = a % b;
        a = b;
        b = next;
    }
    return a;
}

function bars(terms: number[], newest: EntityState = "idle", done = false): VisualEntity[] {
    return terms.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `${value}`,
        value,
        state: (done ? "sorted" : index === terms.length - 1 ? newest : "idle") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/**
 * rowland-sequence - Rowland's prime-generating recurrence.
 * a(1) = 7 and a(n) = a(n-1) + gcd(n, a(n-1)). The difference is always 1 or
 * a prime. Time O(N log(max a)), space O(N).
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const t = (input as { count?: number } | null) ?? {};
    const count = Math.max(3, Math.min(40, typeof t.count === "number" ? Math.trunc(t.count) : 24));

    const terms: number[] = [7];
    const primes: number[] = [];
    let n = 1;
    let step = 0;

    const frame = (
        line: number,
        description: string,
        newest: EntityState = "idle",
    ): VisualFrame => ({
        stepNumber: step,
        entities: bars(terms, newest),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: {
            terms: [...terms],
            n,
            difference:
                terms.length > 1
                    ? (terms[terms.length - 1] as number) - (terms[terms.length - 2] as number)
                    : 0,
            primes: [...primes],
        },
    });

    yield frame(0, "Start with a = 7 and n = 1.");
    step += 1;

    while (terms.length < count) {
        yield frame(1, `Have ${terms.length} term(s) and need ${count}.`);
        step += 1;

        n += 1;
        yield frame(2, `Advance to n = ${n}.`);
        step += 1;

        const a = terms[terms.length - 1] as number;
        const g = gcd(n, a);
        yield frame(2, `gcd(${n}, ${a}) = ${g}.`);
        step += 1;

        terms.push(a + g);
        yield frame(3, `${a} + ${g} = ${a + g}.`, "comparing");
        step += 1;

        if (g > 1) primes.push(g);
        yield frame(
            4,
            g === 1 ? "The difference is 1, so no new prime." : `The difference ${g} is prime.`,
            g > 1 ? "sorted" : "idle",
        );
        step += 1;
    }

    yield frame(
        5,
        `Done: ${terms.length} terms and ${primes.length} prime difference(s): ${primes.join(", ")}.`,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Add to the running value the greatest common divisor of the step counter and that value. Most of the time the gcd is 1 and the value creeps up by one, but occasionally the counter shares a large factor and the value jumps. Every jump size turns out to be a prime, and the jumps keep producing new ones.",
        invariants: [
            "Each term is the previous term plus a positive divisor of n.",
            "The difference between consecutive terms is always 1 or a prime.",
            "The sequence is strictly increasing.",
        ],
        correctness:
            "The update is the definition itself, so each term is exact. For the primality claim, if a difference d at step n were composite, then d divides both n and the previous term, and the largest proper factor of d would already have produced a smaller positive gcd, contradicting that d was the gcd. Hence every difference greater than one is prime.",
        complexityRationale:
            "Each of the N terms costs one gcd, which is O(log(max a)) by the Euclidean algorithm, so the total time is O(N log(max a)). Storing the terms and the prime differences costs O(N) space.",
        uses: [
            "Demonstrating a recurrence that generates primes",
            "Teaching the Euclidean algorithm inside a larger loop",
            "Studying open questions about which primes appear",
        ],
        references: [
            "Rowland, A natural prime-generating recurrence, Journal of Integer Sequences, 2008",
            "Sloane, OEIS A134162, Rowland's sequence",
        ],
        workedExample:
            "Starting at 7: gcd(2, 7) = 1 gives 8, gcd(3, 8) = 1 gives 9, gcd(4, 9) = 1 gives 10, and gcd(5, 10) = 5 gives 15. The differences so far are 1, 1, 1 and 5.",
    },
    id: "rowland-sequence",
    name: "Rowland Sequence",
    category: "math",
    complexity: { time: "O(N log(max a))", space: "O(N)" },
    defaultInput: { count: 24 },
    visualType: "array",
    run,
    pseudocode: [
        "start with a = 7 and n = 1",
        "while fewer than N terms:",
        "increase n by one and set g = gcd(n, a)",
        "set a = a + g and append it",
        "record g, which is 1 or a prime",
        "done: return the terms and the primes among the differences",
    ],
};

export default module;
