/**
 * baum-sweet-sequence.ts - The Baum-Sweet automatic sequence.
 *
 * For n >= 1, b(n) is 1 when the binary expansion of n contains no block of
 * consecutive zeros of odd length, and 0 otherwise; b(0) is 1 by convention.
 * The sequence is 2-automatic and is the fixed point of a simple 2-uniform
 * morphism, which makes it a standard example in the theory of automatic
 * sequences.
 *
 *   Time:  O(limit * log limit)
 *   Space: O(limit) for the recorded word
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function runsOfZeros(bits: string): number[] {
    const runs: number[] = [];
    let run = 0;
    for (const bit of bits) {
        if (bit === "0") {
            run += 1;
        } else if (run > 0) {
            runs.push(run);
            run = 0;
        }
    }
    if (run > 0) runs.push(run);
    return runs;
}

function bars(values: number[], active: number): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `${value}`,
        value,
        state: (index === active ? "active" : index < active ? "sorted" : "idle") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { limit?: number } | null) ?? {};
    const requested =
        typeof task.limit === "number" && Number.isFinite(task.limit) ? Math.trunc(task.limit) : 32;
    const limit = Math.max(1, Math.min(128, requested));

    const word: number[] = [];
    let step = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"],
    ): VisualFrame => ({
        stepNumber: step,
        entities: bars(word, word.length - 1),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta,
    });

    yield frame(`Start the Baum-Sweet word with no terms, up to n = ${limit}.`, 0, {
        limit,
        word: [],
    });
    step += 1;

    for (let n = 0; n <= limit; n += 1) {
        yield frame(`Compute term ${n}.`, 1, { n, word: word.slice() });
        step += 1;

        const bits = n.toString(2);
        const runs = n === 0 ? [] : runsOfZeros(bits);
        yield frame(
            n === 0
                ? "Zero uses the standard convention b(0) = 1."
                : `${n} is ${bits} in binary, with zero-runs of length ${runs.join(", ") || "none"}.`,
            1,
            { n, bits, runs, word: word.slice() },
        );
        step += 1;

        const oddRun = runs.some((length) => length % 2 === 1);
        let value: number;
        if (oddRun) {
            value = 0;
            yield frame(`A zero-run of odd length appears, so b(${n}) = 0.`, 2, {
                n,
                bits,
                runs,
                value,
                word: word.slice(),
            });
        } else {
            value = 1;
            yield frame(`Every zero-run has even length, so b(${n}) = 1.`, 2, {
                n,
                bits,
                runs,
                value,
                word: word.slice(),
            });
        }
        step += 1;

        word.push(value);
        yield frame(`Append ${value}; the word now has ${word.length} terms.`, 3, {
            n,
            value,
            word: word.slice(),
        });
        step += 1;
    }

    const ones = word.reduce((sum, value) => sum + value, 0);
    yield frame(`Done: ${word.join("")} with ${ones} one(s) among ${word.length} terms.`, 4, {
        limit,
        word: word.slice(),
        ones,
    });
}

const module: AlgorithmModule = {
    id: "baum-sweet-sequence",
    name: "Baum-Sweet Sequence",
    category: "math",
    complexity: { time: "O(limit log limit)", space: "O(limit)" },
    defaultInput: { limit: 32 },
    visualType: "array",
    run,
    pseudocode: [
        "start with an empty Baum-Sweet word",
        "for each n from 0 to N, write n in binary and measure each run of zeros",
        "if any zero-run has odd length set b(n) = 0, otherwise set b(n) = 1",
        "append b(n) to the word",
        "done: report the word and the count of ones",
    ],
    education: {
        intuition:
            "Look at a number in binary and split it at every 1. The remaining gaps are runs of zeros. If every gap has even length the term is 1; a single odd gap makes it 0. The rule is local in the binary digits, which is why the sequence is automatic: a finite machine reading the bits from least significant to most significant can decide every term.",
        invariants: [
            "Each term depends only on the binary expansion of its index.",
            "A term is 0 exactly when some maximal zero-run has odd length.",
            "The recorded word is always the true prefix of the sequence for the indices processed so far.",
        ],
        correctness:
            "The scan records exactly the maximal runs of zeros in the binary expansion, including a trailing run. Checking whether any run has odd length is the definition of the sequence, so each computed term is correct. The special case n = 0 uses the standard convention b(0) = 1, matching the empty run set. Appending the terms in index order produces the documented prefix.",
        complexityRationale:
            "Each index is written in about log2(n) bits and scanned once, so the total work is proportional to the sum of the bit lengths, which is O(N log N). The growing word stores one small integer per index.",
        uses: [
            "Examples in the theory of automatic sequences",
            "Teaching binary representations and run-length reasoning",
            "Test data for morphic and self-similar sequences",
        ],
        references: [
            "Baum and Sweet, Continued fractions of algebraic power series in characteristic 2, Annals of Mathematics, 1976",
            "Allouche and Shallit, Automatic Sequences: Theory, Applications, Generalizations, Cambridge University Press, 2003",
        ],
        workedExample:
            "Take n = 9, which is 1001 in binary. The only zero-run has length 2, which is even, so b(9) = 1. For n = 5, binary 101, the zero-run has length 1, so b(5) = 0. The first terms are 1, 1, 0, 1, 1, 0, 0, 1, 0, 1.",
    },
};

export default module;
