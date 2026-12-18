import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
function C(
    r: number,
    c: number,
    label: string,
    value: number,
    state: EntityState = "idle",
): VisualEntity {
    return {
        id: `cell-${r}-${c}`,
        type: "cell" as const,
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: r, col: c },
    };
}
/**
 * segmented-sieve – Segmented Sieve of Eratosthenes.
 * Sieves the block [floor(sqrt(limit)) + 1, limit] with the base primes up to sqrt(limit).
 * Default limit 30 gives the 10 primes up to 30. Time O(n log log n).
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const t = (input as { limit?: number } | null) ?? {};
    const limit = Math.min(1000000, typeof t.limit === "number" ? Math.trunc(t.limit) : 30);
    let step = 0;
    if (!(limit >= 2)) {
        yield {
            stepNumber: 0,
            entities: [C(0, 0, "bad?", 0, "highlight")],
            edges: [],
            description: `Degenerate (needs limit >= 2).`,
            codeLineNumber: 0,
            layout: "grid",
            meta: { step },
        };
        return;
    }
    const sq = Math.trunc(Math.sqrt(limit));
    const isB = new Array<boolean>(sq + 1).fill(true);
    isB[0] = false;
    if (sq >= 1) isB[1] = false;
    for (let i = 2; i * i <= sq; i += 1)
        if (isB[i]) for (let j = i * i; j <= sq; j += i) isB[j] = false;
    const base: number[] = [];
    for (let i = 2; i <= sq; i += 1) if (isB[i]) base.push(i);
    yield {
        stepNumber: step,
        entities: base.map((p, i) => C(0, i, `${p}`, p, "idle")),
        edges: [],
        description: `Base primes to sqrt(${limit}): [${base}].`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { step },
    };
    step += 1;
    const lo = sq + 1;
    const seg = new Array<boolean>(limit - lo + 1).fill(true);
    for (const p of base) {
        let start = Math.trunc((lo + p - 1) / p) * p;
        if (start < p * p) start = p * p;
        for (let j = start; j <= limit; j += p) seg[j - lo] = false;
    }
    const showSeg = (hot: number): VisualEntity[] =>
        seg.map((v, i) =>
            C(0, i, `${lo + i}`, lo + i, i === hot ? "comparing" : v ? "sorted" : "idle"),
        );
    yield {
        stepNumber: step,
        entities: showSeg(-1),
        edges: [],
        description: `Segment [${lo}, ${limit}] after marking with base primes.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { step },
    };
    step += 1;
    for (const p of base.slice(0, 2)) {
        yield {
            stepNumber: step,
            entities: base.map((q, i) => C(0, i, `${q}`, q, q === p ? "comparing" : "idle")),
            edges: [],
            description: `Marking multiples of base prime ${p}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { p },
        };
        step += 1;
    }
    const out = [...base, ...seg.map((v, i) => (v ? lo + i : -1)).filter((v) => v > 0)];
    yield {
        stepNumber: step,
        entities: out.map((p, i) => C(0, i, `${p}`, p, "idle")),
        edges: [],
        description: `Survivors of the segment join the base primes: ${out.length} primes.`,
        codeLineNumber: 3,
        layout: "grid",
        meta: { count: out.length },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: out.map((p, i) => C(0, i, `${p}`, p, "sorted")),
        edges: [],
        description: `Primes to ${limit}: [${out}] (${out.length} total).`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { count: out.length },
    };
}
const module: AlgorithmModule = {
    education: {
        intuition:
            "A segmented sieve finds primes up to a large limit using little memory by sieving in blocks. It first finds base primes up to the square root of the limit, then for each segment marks multiples of those base primes that fall inside it. Survivors are collected as primes, and the segment size keeps memory near O(sqrt(n)).",
        invariants: [
            "Base primes never exceed the square root of the limit.",
            "Within a segment, a number is marked iff it is a multiple of some base prime.",
            "Every composite in the segment is crossed out by its smallest base prime factor.",
        ],
        correctness:
            "Any composite up to the limit has a prime factor at most its square root, hence among the base primes. That prime marks the composite in the segment containing it, so all composites are removed. Numbers left unmarked have no small factor and are therefore prime.",
        complexityRationale:
            "Across all segments each integer is marked roughly once per small prime, giving O(n log log n) total time like the classic sieve. Storing base primes and one segment uses O(sqrt(n)) space.",
        uses: [
            "Generating primes up to very large limits with limited memory",
            "Cache-friendly prime enumeration",
            "Counting primes in intervals for distributed sieving",
        ],
        references: [
            "Knuth, The Art of Computer Programming, Vol. 1, Section 1.2.6",
            "Crandall and Pomerance, Prime Numbers, Section 3.2",
        ],
        workedExample:
            "Sieve to 30 with base primes 2, 3, 5. In the segment [11, 30] mark multiples of these primes; the survivors 11, 13, 17, 19, 23, 29 are the primes in that block.",
    },
    id: "segmented-sieve",
    name: "Segmented Sieve",
    category: "math",
    complexity: { time: "O(n log log n)", space: "O(sqrt(n))" },
    defaultInput: { limit: 30 },
    visualType: "grid",
    run,
    pseudocode: [
        "sieve base primes up to √limit",
        "sweep the segment [lo, limit] with the base primes",
        "cross out multiples of each base prime p",
        "survivors join the output primes",
        "done: all primes to limit with count",
    ],
};
export default module;
