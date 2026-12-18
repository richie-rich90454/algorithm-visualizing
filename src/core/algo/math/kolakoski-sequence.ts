import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function bars(terms: number[], activeFrom: number, done = false): VisualEntity[] {
    return terms.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `${value}`,
        value,
        state: (done ? "sorted" : index >= activeFrom ? "comparing" : "idle") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/**
 * kolakoski-sequence - the self-generating Kolakoski sequence over {1, 2}.
 * The sequence equals its own run-length encoding, so each run length is read
 * from an earlier term and each run symbol alternates 1, 2, 1, 2, ...
 * Time O(n), space O(n) for the recorded prefix.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const t = (input as { n?: number } | null) ?? {};
    const n = Math.max(3, Math.min(60, typeof t.n === "number" ? Math.trunc(t.n) : 20));

    const terms: number[] = [1, 2, 2];
    let step = 0;

    const frame = (
        line: number,
        description: string,
        activeFrom: number,
        done = false,
    ): VisualFrame => ({
        stepNumber: step,
        entities: bars(terms, activeFrom, done),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: { terms: [...terms], length: terms.length },
    });

    yield frame(0, "Start with the prefix 1, 2, 2; run index 2 is the next run to read.", 0);
    step += 1;

    let i = 2;
    while (terms.length < n) {
        yield frame(
            1,
            `The sequence has ${terms.length} term(s), fewer than ${n}, so continue.`,
            terms.length,
        );
        step += 1;

        const runLength = terms[i] as number;
        yield frame(
            2,
            `Run ${i} has length ${runLength}, read from the sequence itself.`,
            terms.length,
        );
        step += 1;

        const symbol = i % 2 === 0 ? 1 : 2;
        yield frame(3, `Run ${i} is a run of ${symbol}s.`, terms.length);
        step += 1;

        const start = terms.length;
        for (let k = 0; k < runLength && terms.length < n; k += 1) {
            terms.push(symbol);
            yield frame(
                4,
                `Append ${symbol}: run ${i} now has ${k + 1} of ${runLength} term(s).`,
                start,
            );
            step += 1;
        }

        i += 1;
        yield frame(4, `Advance to run ${i}.`, terms.length);
        step += 1;
    }

    const ones = terms.filter((value) => value === 1).length;
    yield frame(
        5,
        `Done: ${n} terms with ${ones} ones and ${n - ones} twos. They encode their own runs.`,
        terms.length,
        true,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Write down a string of 1s and 2s, then read it as instructions: each symbol says how long the next run is. The Kolakoski sequence is the unique string that is unchanged by this round trip, which forces the runs to alternate between 1 and 2 forever.",
        invariants: [
            "Every term is 1 or 2.",
            "The runs alternate between 1s and 2s, starting with a run of 1.",
            "The run lengths, read in order, reproduce the sequence itself.",
        ],
        correctness:
            "The generator keeps the prefix it has emitted consistent with its own run lengths. When run i is processed, its length is looked up at position i, which is already fixed because the prefix grows at least as fast as the run index. Appending the alternating symbol for exactly that many positions preserves the self-encoding property for the extended prefix, so by induction the emitted prefix is always a prefix of the Kolakoski sequence.",
        complexityRationale:
            "Each loop iteration reads one run length and appends that many terms, and the total number of appended terms is n. The sequence stores one number per term, so time and space are both linear in n.",
        uses: [
            "Studying self-referential and automatic sequences",
            "Generating test data with a nontrivial but deterministic structure",
            "Teaching run-length encoding and fixed points of morphisms",
        ],
        references: [
            "Kolakoski, Self generating runs, Problem 5304, American Mathematical Monthly, 1965",
            "Dekking, What is the long range order in the Kolakoski sequence?, 1997",
            "Sloane, OEIS A000002, the Kolakoski sequence",
        ],
        workedExample:
            "The sequence begins 1, 2, 2, 1, 1, 2, 1, 2, 2, 1. Its runs are one 1, two 2s, two 1s, one 2, one 1, ..., with lengths 1, 2, 2, 1, 1, ..., exactly the sequence again.",
    },
    id: "kolakoski-sequence",
    name: "Kolakoski Sequence",
    category: "math",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { n: 20 },
    visualType: "array",
    run,
    pseudocode: [
        "start with the prefix 1, 2, 2 and run index i = 2",
        "while the sequence is shorter than n:",
        "length ← sequence[i], the next run length",
        "symbol ← 1 if i is even, else 2",
        "append symbol exactly length times, then advance i by one",
        "done: return the first n terms",
    ],
};

export default module;
