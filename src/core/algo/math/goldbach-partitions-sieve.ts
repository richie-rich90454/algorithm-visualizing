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
 * goldbach-partitions-sieve – Goldbach Partitions.
 * Sieves to n, pairs each prime p with q = n-p if prime.
 * Default 20 = 3+17 = 7+13 (2 partitions). Time O(n log log n).
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const t = (input as { n?: number } | null) ?? {};
    const n = Math.min(100000, typeof t.n === "number" ? Math.trunc(t.n) : 20);
    let step = 0;
    if (!(n >= 4) || n % 2 !== 0) {
        yield {
            stepNumber: 0,
            entities: [C(0, 0, "bad?", 0, "highlight")],
            edges: [],
            description: `Degenerate (needs even n >= 4).`,
            codeLineNumber: 0,
            layout: "grid",
            meta: { step },
        };
        return;
    }
    const isP = new Array<boolean>(n + 1).fill(true);
    isP[0] = false;
    isP[1] = false;
    for (let i = 2; i * i <= n; i += 1)
        if (isP[i]) for (let j = i * i; j <= n; j += i) isP[j] = false;
    const primes: number[] = [];
    for (let i = 2; i <= n; i += 1) if (isP[i]) primes.push(i);
    yield {
        stepNumber: step,
        entities: primes.map((p, i) => C(0, i, `${p}`, p, "idle")),
        edges: [],
        description: `Primes to ${n}: [${primes}].`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { step },
    };
    step += 1;
    const parts: Array<[number, number]> = [];
    let shown = 0;
    const SHOW_LIMIT = 12;
    for (const p of primes) {
        if (p > n / 2) break;
        const q = n - p;
        const show = shown < SHOW_LIMIT;
        if (show) {
            yield {
                stepNumber: step,
                entities: [C(0, 0, `${p}`, p, "comparing"), C(0, 1, `${q}`, q, "idle")],
                edges: [],
                description: `Test ${p} + ${q} = ${n}.`,
                codeLineNumber: 1,
                layout: "grid",
                meta: { step, p, q },
            };
            step += 1;
            shown += 1;
        }
        if (isP[q]) {
            parts.push([p, q]);
            if (show) {
                yield {
                    stepNumber: step,
                    entities: [C(0, 0, `${p}`, p, "comparing"), C(0, 1, `${q}`, q, "sorted")],
                    edges: [],
                    description: `${q} is prime – partition ${parts.length}: ${p} + ${q}.`,
                    codeLineNumber: 2,
                    layout: "grid",
                    meta: { step, p, q },
                };
                step += 1;
                shown += 1;
            }
        } else if (show) {
            yield {
                stepNumber: step,
                entities: [C(0, 0, `${p}`, p, "comparing"), C(0, 1, `${q}`, q, "idle")],
                edges: [],
                description: `${q} is composite – skip ${p}.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { step, p, q },
            };
            step += 1;
            shown += 1;
        }
    }
    yield {
        stepNumber: step,
        entities: parts.flatMap(([p, q], i) => [
            C(0, 2 * i, `${p}`, p, "sorted"),
            C(0, 2 * i + 1, `${q}`, q, "sorted"),
        ]),
        edges: [],
        description: `${n} has ${parts.length} partition(s): ${parts.map(([p, q]) => `${p}+${q}`).join(", ")}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { count: parts.length },
    };
}
const module: AlgorithmModule = {
    education: {
        intuition:
            "Goldbach's conjecture says every even integer greater than 2 is the sum of two primes. This visualization sieves the primes up to n, then for each prime p tests whether n - p is also prime. Each such pair is one Goldbach partition, and counting them shows how the number of representations tends to grow with n.",
        invariants: [
            "The sieve marks exactly the primes up to n.",
            "A recorded pair (p, n-p) consists of two primes summing to n.",
            "Each partition is counted once by iterating primes in increasing order.",
        ],
        correctness:
            "The sieve correctly identifies primes, so testing n-p for primality is reliable. Any pair found genuinely sums to n, and because p ranges over all primes up to n every distinct partition is examined. The reported count and list therefore enumerate exactly the Goldbach partitions of n.",
        complexityRationale:
            "Sieving to n costs O(n log log n), and testing each of the O(n / log n) primes with a table lookup is O(1), so the sieve dominates. The prime table uses O(n) space.",
        uses: [
            "Exploring Goldbach's conjecture empirically",
            "Generating prime-pair decompositions for even numbers",
            "Teaching sieve reuse for additive number theory",
        ],
        references: [
            "Goldbach, letter to Euler (1742)",
            "Niven and Zuckerman, An Introduction to the Theory of Numbers, Chapter 2",
        ],
        workedExample:
            "For n = 20 the prime pairs are 3+17 and 7+13, giving two partitions. Both entries are prime and sum to 20, so the Goldbach partition count is 2.",
    },
    id: "goldbach-partitions-sieve",
    name: "Goldbach Partitions",
    category: "math",
    complexity: { time: "O(n log log n)", space: "O(n)" },
    defaultInput: { n: 20 },
    visualType: "grid",
    run,
    pseudocode: [
        "sieve the primes up to n",
        "for each prime p up to n/2, test q = n - p",
        "if q is prime, record the partition p + q",
        "otherwise skip that p",
        "done: count partitions with every pair shown",
    ],
};
export default module;
