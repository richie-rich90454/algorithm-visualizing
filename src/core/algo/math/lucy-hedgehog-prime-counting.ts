import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function cell(
    row: number,
    col: number,
    label: string,
    value: number,
    state: EntityState = "idle",
): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell" as const,
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

/**
 * lucy-hedgehog-prime-counting – Prime counting in O(n^(3/4)) time.
 *
 * Only the O(sqrt(n)) distinct values of floor(n / i) matter. S[v] starts as
 * v - 1 (all numbers from 2 to v) and each prime p removes the composites whose
 * smallest factor is p, using S[v / p] which is already known for the smaller
 * value. After processing every p up to sqrt(n), S[n] is pi(n).
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    const raw = typeof task.n === "number" && Number.isFinite(task.n) ? Math.trunc(task.n) : 100;
    const n = Math.max(1, Math.min(1_000_000, raw));
    const r = Math.floor(Math.sqrt(n));

    const values: number[] = [];
    for (let i = 1; i <= r; i += 1) values.push(Math.floor(n / i));
    for (let v = (values[values.length - 1] ?? 1) - 1; v >= 1; v -= 1) values.push(v);

    const S = new Map<number, number>();
    for (const v of values) S.set(v, v - 1);

    let step = 0;
    let p = 0;
    let activeV = -1;

    const frame = (line: number, description: string, meta: Record<string, number | string> = {}): VisualFrame => {
        const entities = values.map((v, index) => {
            const s = S.get(v) ?? 0;
            let state: EntityState = "idle";
            if (v === activeV) state = "active";
            else if (v === p) state = "pivot";
            else if (v < p * p) state = "sorted";
            return cell(Math.floor(index / 8), index % 8, `${v}:${s}`, s, state);
        });
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: { n, p, pi: S.get(n) ?? 0, values: [...values], ...meta },
        };
    };

    yield frame(0, `n = ${n}: build the ${values.length} distinct values of floor(n / i) and set S[v] = v - 1.`);
    step += 1;

    for (p = 2; p <= r; p += 1) {
        yield frame(1, `Process p = ${p}.`);
        step += 1;

        if ((S.get(p) ?? 0) > (S.get(p - 1) ?? 0)) {
            const sp = S.get(p - 1) ?? 0;
            const p2 = p * p;
            yield frame(2, `S[${p}] > S[${p - 1}], so ${p} is prime with sp = ${sp}; remove multiples from v = ${p2}.`, { sp });
            step += 1;

            for (const v of values) {
                if (v < p2) break;
                activeV = v;
                const before = S.get(v) ?? 0;
                const inner = S.get(Math.floor(v / p)) ?? 0;
                const after = before - (inner - sp);
                S.set(v, after);
                yield frame(3, `S[${v}] = ${before} - (S[${Math.floor(v / p)}] - ${sp}) = ${after}.`, { v, before, inner, after });
                step += 1;
            }
            activeV = -1;
        }
    }

    yield frame(4, `Done: S[${n}] = ${S.get(n) ?? 0} primes up to ${n}.`);
}

const module: AlgorithmModule = {
    education: {
        intuition: "A sieve over every number up to n is too big when n is large. Lucy_Hedgehog notices that the recurrence only ever asks for S at values of the form floor(n / i), and there are just O(sqrt(n)) of those. Start with S[v] = v - 1, the count of candidates 2..v, and for each prime p peel away numbers whose smallest factor is p by subtracting S[v / p] - S[p - 1].",
        invariants: [
            "Before processing p, S[v] counts integers in 2..v with no prime factor below p.",
            "After processing p, the same statement holds for the next prime.",
            "v / p is always one of the stored values, so no lookup is missing."
        ],
        correctness: "The update S[v] -= S[v/p] - S[p-1] removes exactly the numbers whose smallest prime factor is p: there are S[v/p] of them among 2..v/p, except the p - 1 primes below p already excluded from S[v/p], which are added back by S[p-1]. Induction over primes up to sqrt(n) leaves only primes (and 1) in S, so S[n] = pi(n).",
        complexityRationale: "There are O(sqrt(n)) stored values. For each prime p <= sqrt(n) the inner loop touches values at least p^2, and summing over primes gives O(n^(3/4)/log n) updates in the standard analysis, commonly quoted as O(n^(3/4)). The table uses O(sqrt(n)) space.",
        uses: [
            "Counting primes up to a large bound in competitive programming",
            "Project Euler style number theory problems",
            "Precomputing prime counts for segmented sieves"
        ],
        references: [
            "Hedgehog, 'Computing pi(n) in O(n^(3/4))', Project Euler discussion, 2013",
            "Bostan, Mori, and others, notes on the Meissel-Lehmer and combinatorial prime-counting methods",
            "Sloane, OEIS A000720, prime counting function"
        ],
        workedExample: "For n = 10, the distinct values are 10, 5, 3, 2, 1 with S = 9, 4, 2, 1, 0. For p = 2, sp = 0 and p^2 = 4: S[10] = 9 - (S[5] - 0) = 5, S[5] = 4 - S[2] = 3. Nothing changes below 4. For p = 3, sp = S[2] = 1 and p^2 = 9: S[10] = 5 - (S[3] - 1) = 4. The final S[10] = 4, and pi(10) = 4."
    },
    id: "lucy-hedgehog-prime-counting",
    name: "Lucy_Hedgehog Prime Counting",
    category: "math",
    complexity: { time: "O(n^(3/4))", space: "O(sqrt n)" },
    defaultInput: { n: 100 },
    visualType: "grid",
    run,
    pseudocode: [
        "collect the distinct values V = { floor(n / i) } and set S[v] = v - 1",
        "for each p from 2 to sqrt(n):",
        "if S[p] > S[p - 1] then p is prime; save sp = S[p - 1] and p2 = p * p",
        "for each v in V with v >= p2, set S[v] = S[v] - (S[v / p] - sp)",
        "done: S[n] is the number of primes up to n",
    ],
};

export default module;
