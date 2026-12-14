/**
 * integer-break-dp.ts - Maximum product from splitting an integer.
 *
 * Break n into at least two positive parts so their product is as large as
 * possible. For each length i and cut j, the best product is
 * max(j, best[j]) * max(i - j, best[i - j]), because a part may be kept whole
 * or split further.
 *
 * Time O(n²), space O(n) for the displayed table.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Input = { length?: number };

function frame(
    step: number,
    best: number[],
    computed: number,
    current: number,
    description: string,
    line: number,
): VisualFrame {
    const entities: VisualEntity[] = best.map((value, index) => ({
        id: `cell-${index}`,
        type: "cell" as const,
        label: `${index}: ${value}`,
        value,
        state: (index === current
            ? "active"
            : index <= computed
                ? "sorted"
                : "idle") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col: index, index, value },
    }));
    return {
        stepNumber: step,
        entities,
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { rows: 1, cols: best.length, length: best.length - 1, best: best[best.length - 1] ?? 0 },
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const n = Number.isFinite(task.length)
        ? Math.max(2, Math.min(80, Math.floor(Number(task.length))))
        : 10;
    const best = new Array<number>(n + 1).fill(0);
    let step = 0;

    yield frame(step++, best, 1, -1, `Allocate best[0..${n}]; best[0] and best[1] stay 0.`, 0);

    for (let i = 2; i <= n; i += 1) {
        yield frame(step++, best, i - 1, i, `Consider splitting length i = ${i}.`, 1);
        for (let j = 1; j <= Math.floor(i / 2); j += 1) {
            yield frame(step++, best, i - 1, i, `Try a cut after j = ${j}, leaving ${i - j}.`, 2);
            const left = Math.max(j, best[j] ?? 0);
            const right = Math.max(i - j, best[i - j] ?? 0);
            yield frame(
                step++,
                best,
                i - 1,
                i,
                `Parts max(${j}, best[${j}]) = ${left} and max(${i - j}, best[${i - j}]) = ${right}.`,
                3,
            );
            if (left * right > (best[i] ?? 0)) {
                best[i] = left * right;
            }
            yield frame(step++, best, i - 1, i, `best[${i}] is now ${best[i]}.`, 4);
        }
        yield frame(step++, best, i, i, `Final best[${i}] = ${best[i]}.`, 4);
    }

    yield frame(step, best, n, -1, `The largest product from splitting ${n} is ${best[n]}.`, 5);
}

const module: AlgorithmModule = {
    id: "integer-break-dp",
    name: "Integer Break (Dynamic Programming)",
    category: "dynamic-programming",
    complexity: { time: "O(n²)", space: "O(n)" },
    defaultInput: { length: 10 },
    visualType: "grid",
    run,
    pseudocode: [
        "allocate best[0..n]; best[0] and best[1] stay 0",
        "for length i from 2 to n",
        "  for cut j from 1 to floor(i / 2)",
        "    left ← max(j, best[j]); right ← max(i-j, best[i-j])",
        "    best[i] ← max(best[i], left × right)",
        "report best[n] as the largest product of the parts",
    ],
    education: {
        intuition:
            "The first part of a split is either kept whole or broken further, and the same holds for the remainder. So for a cut j the best product is max(j, best[j]) times max(i - j, best[i - j]). Trying every cut and keeping the maximum solves the problem, and small lengths are solved before large ones.",
        invariants: [
            "best[0] and best[1] are 0 because no split is possible.",
            "After entry i is finalized, best[i] is the maximum product over all splits of i.",
            "Every entry is nonnegative and never exceeds the best product found so far.",
        ],
        correctness:
            "Every split of i has a first part j and a remainder i - j. The best product achievable from a part of size j is max(j, best[j]): either keep it whole or split it optimally. The two sides are independent, so the best split at j is their product. Taking the maximum over all j gives the optimum, and induction on i guarantees best[j] and best[i - j] are already optimal because both indices are smaller than i.",
        complexityRationale:
            "For each i the inner loop runs about i / 2 times, so the total work is O(n²). The table stores n + 1 entries, giving O(n) space.",
        uses: [
            "Reasoning about optimal factorizations in competitive programming",
            "Teaching why the optimal parts are mostly 3s for large n",
            "Warm-up for more complex partition dynamic programs",
        ],
        references: [
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 15",
            "Graham, Knuth, and Patashnik, Concrete Mathematics, products and factorials",
        ],
        workedExample:
            "For n = 10: the split 3 + 3 + 4 gives 36, and 3 + 3 + 3 + 1 gives 27. Since best[9] = 27 and best[8] = 18, the recurrence finds 36, which is the maximum.",
    },
};

export default module;
