/**
 * pillai-arithmetical-function.ts - Pillai's arithmetical function
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Pillai's function is P(n) = Σ gcd(k, n) for k = 1 … n (OEIS A018804). It also
 * factors as P(n) = Σ d · φ(n/d) over the divisors d of n, which is why it is
 * multiplicative. The module computes it by the direct gcd sum.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(N^2 log N) for the first N values
 *   Space: O(N)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show P(1) through P(n) computed so far.
 *   - The running term is YELLOW (comparing); finished values are GREEN.
 * ---------------------------------------------------------------------------
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_COUNT = 10;

function gcd(a: number, b: number): number {
    let x = a;
    let y = b;
    while (y !== 0) {
        const next = x % y;
        x = y;
        y = next;
    }
    return x;
}

function bars(values: number[], active: number, done = false): VisualEntity[] {
    return values.map((value, index) => {
        const state: EntityState = done ? "sorted" : index === active ? "comparing" : "sorted";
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
    const count = Math.max(1, Math.min(30, Number.isFinite(requested) ? requested : DEFAULT_COUNT));

    const values: number[] = [];
    let step = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        active: number,
        extra: VisualFrame["meta"] = {},
        done = false,
    ): VisualFrame => ({
        stepNumber: step,
        entities: bars(values, active, done),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { values: values.slice(), ...extra },
    });

    yield frame("Start with n = 1 and an empty result list.", 0, -1);
    step += 1;

    for (let n = 1; n <= count; n += 1) {
        let total = 0;
        yield frame(`For n = ${n}, reset the total to 0.`, 1, n - 1, { n, total });
        step += 1;

        for (let k = 1; k <= n; k += 1) {
            const term = gcd(k, n);
            total += term;
            yield frame(`gcd(${k}, ${n}) = ${term}; the total is now ${total}.`, 2, n - 1, {
                n,
                k,
                term,
                total,
            });
            step += 1;
        }

        values.push(total);
        yield frame(`Record P(${n}) = ${total}.`, 3, n - 1, { n, total });
        step += 1;

        if (n < count) {
            yield frame(`Advance to n = ${n + 1}.`, 4, n - 1, { n });
            step += 1;
        }
    }

    yield frame(`Done: P(1..${count}) = ${values.join(", ")}.`, 5, -1, { count }, true);
}

const module: AlgorithmModule = {
    id: "pillai-arithmetical-function",
    name: "Pillai's Arithmetical Function",
    category: "math",
    complexity: { time: "O(N^2 log N)", space: "O(N)" },
    defaultInput: { count: DEFAULT_COUNT },
    visualType: "array",
    run,
    pseudocode: [
        "start with n ← 1 and an empty result list",
        "set total ← 0",
        "for k ← 1 to n: total ← total + gcd(k, n)",
        "record P(n) ← total",
        "n ← n + 1 and repeat",
        "done: return P(1) … P(N)",
    ],
    education: {
        intuition:
            "For each k from 1 to n, measure how much k and n share through their gcd, and add those measures up. The sum counts common divisors with multiplicity, which is why it also has the divisor form Σ d·φ(n/d).",
        invariants: [
            "After k terms the running total equals Σ gcd(j, n) for j = 1 … k.",
            "Each gcd divides n.",
            "The recorded value equals the direct sum for that n.",
        ],
        correctness:
            "The inner loop visits every k from 1 to n exactly once and adds its gcd, so the total is P(n) by definition. Replacing n by n + 1 and resetting the total computes each value independently, so the final list is P(1) … P(N).",
        complexityRationale:
            "The inner loop runs n times and each gcd costs O(log n) by the Euclidean algorithm, so one value costs O(n log n) and the first N cost O(N^2 log N). Storing the results uses O(N) space.",
        uses: [
            "Multiplicative number theory and divisor sums",
            "Counting lattice points visible from a point",
            "Teaching the Euclidean algorithm inside a summation",
        ],
        references: [
            "Pillai, On an arithmetic function, Journal of the Annamalai University, 1933",
            "OEIS A018804 - Pillai's arithmetical function",
            "Weisstein, MathWorld entry on Pillai's Arithmetical Function",
        ],
        workedExample:
            "For n = 4 the gcds are gcd(1,4)=1, gcd(2,4)=2, gcd(3,4)=1, gcd(4,4)=4. Their sum is 8, so P(4) = 8, matching the divisor form 1·φ(4) + 2·φ(2) + 4·φ(1) = 2 + 2 + 4.",
    },
};

export default module;
