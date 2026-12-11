/**
 * quicksort-expected-comparisons-dp.ts - Expected Comparisons in Randomized Quicksort.
 *
 * With a uniformly random pivot, a subarray of size m splits into parts of
 * sizes k and m-1-k with probability 1/m each. The expected number of
 * comparisons C(m) therefore satisfies
 *
 *   C(0) = C(1) = 0,
 *   C(m) = (m-1) + (2/m) * sum over k = 0..m-1 of C(k).
 *
 * The (m-1) term counts the comparisons against the pivot, and the doubled sum
 * counts both subproblems. The closed form is C(m) = 2(m+1)H_m - 4m.
 *
 * Time O(n^2), space O(n).
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function makeBars(values: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: value.toFixed(2),
        value,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    const n =
        typeof task.n === "number" && Number.isFinite(task.n)
            ? Math.max(0, Math.min(16, Math.floor(task.n)))
            : 12;

    const values = new Array<number>(n + 1).fill(0);
    let step = 0;

    const frame = (
        line: number,
        states: Map<number, EntityState>,
        description: string,
        meta: Record<string, number> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(values, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta,
    });

    yield frame(0, new Map([[0, "comparing"]]), "Base cases: sorting 0 or 1 item costs no comparisons.", {
        n,
    });

    for (let m = 2; m <= n; m += 1) {
        yield frame(1, new Map([[m - 1, "sorted"]]), `Solve subarrays of size ${m}.`, { n, size: m });
        let acc = 0;
        yield frame(2, new Map(), `Start the sum acc = 0 for size ${m}.`, { n, size: m, acc });
        for (let k = 0; k < m; k += 1) {
            yield frame(3, new Map([[k, "comparing"]]), `Add C(${k}) = ${(values[k] ?? 0).toFixed(2)} to acc.`, {
                n,
                size: m,
                k,
            });
            acc += values[k] ?? 0;
        }
        values[m] = m - 1 + (2 / m) * acc;
        yield frame(
            4,
            new Map([[m, "sorted"]]),
            `C(${m}) = ${m - 1} + (2/${m}) * ${acc.toFixed(2)} = ${(values[m] ?? 0).toFixed(2)}.`,
            { n, size: m, value: values[m] ?? 0 },
        );
    }

    yield frame(5, new Map([[n, "sorted"]]), `Done: expected comparisons for ${n} items is ${(values[n] ?? 0).toFixed(2)}.`, {
        n,
        value: values[n] ?? 0,
    });
}

const module: AlgorithmModule = {
    id: "quicksort-expected-comparisons-dp",
    name: "Quicksort Expected Comparisons",
    category: "dynamic-programming",
    complexity: { time: "O(n^2)", space: "O(n)" },
    defaultInput: { n: 12 },
    visualType: "array",
    run,
    pseudocode: [
        "set C[0] <- C[1] <- 0",
        "for m from 2 to n",
        "  acc <- 0",
        "  for k from 0 to m-1: acc <- acc + C[k]",
        "  C[m] <- (m-1) + (2/m) * acc",
        "report C[n] as the expected comparisons of randomized quicksort",
    ],
    education: {
        intuition:
            "The first pivot is compared with every other element in the subarray, exactly m-1 comparisons. It then splits the subarray into a left part of size k and a right part of size m-1-k, and each split size k is equally likely because the pivot is uniformly random. The expected cost of the two parts is therefore the average of C(k) + C(m-1-k), which equals 2/m times the sum of C(k) by symmetry. Adding the pivot comparisons gives the recurrence.",
        invariants: [
            "C(k) is final for every k < m before C(m) is computed.",
            "The pivot always costs exactly m-1 comparisons regardless of the split.",
            "Every split size k from 0 to m-1 is equally likely for a random pivot.",
        ],
        correctness:
            "Condition on the rank of the pivot. Each rank occurs with probability 1/m, the pivot is compared to all other m-1 elements, and the two subproblems are then independent quicksort instances on the left and right parts. Taking expectations gives C(m) = (m-1) + (1/m) * sum over k of (C(k) + C(m-1-k)). The two sums are equal, so the expression collapses to (m-1) + (2/m) * sum C(k). Induction on m proves the recurrence computes the exact expectation.",
        complexityRationale:
            "Computing C(m) sums m earlier values, so the total work is O(n^2). The one-dimensional table uses O(n) space, and a prefix sum of C would reduce each step to O(1).",
        uses: [
            "Analyzing the average-case running time of quicksort",
            "Predicting expected comparisons before choosing a pivot rule",
            "A compact example of expectation recurrences in algorithm analysis",
        ],
        references: [
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, quicksort analysis",
            "Sedgewick, Quicksort, average-case analysis",
            "Knuth, The Art of Computer Programming, Volume 3, sorting and searching",
        ],
        workedExample:
            "For m = 3: C(0) = 0, C(1) = 0, C(2) = 1 + (2/2) * 0 = 1. Then C(3) = 2 + (2/3) * (0 + 0 + 1) = 2 + 2/3 = 8/3. The closed form 2(4)H_3 - 12 = 8 * 11/6 - 12 = 44/3 - 12 = 8/3 agrees.",
    },
};

export default module;
