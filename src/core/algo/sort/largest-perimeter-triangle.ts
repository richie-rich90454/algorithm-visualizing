/**
 * largest-perimeter-triangle.ts - Largest Perimeter Triangle
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given side lengths, returns the largest perimeter of any nondegenerate
 * triangle that can be formed, or 0 when none exists. After sorting the sides
 * in nonincreasing order, the first triple that satisfies the triangle
 * inequality is optimal: if a[i] >= a[i+1] + a[i+2], then a[i] is too long to
 * be in any triangle with the remaining (no larger) sides, so it is discarded.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) - the sort dominates; the greedy scan is O(n)
 *   Space: O(n) for the sorted copy
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The triple being tested is YELLOW (comparing).
 *   - A side that is discarded turns RED (error).
 *   - The winning triple turns GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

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

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { values?: number[] } | null) ?? {};
    const sides = Array.isArray(task.values) ? [...task.values] : [1, 10, 3, 4, 5];
    let step = 0;
    let comparisons = 0;
    let checks = 0;
    let index = -1;
    let perimeter = 0;

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(sides, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { comparisons, checks, index, perimeter, ...extra },
    });

    yield frame(new Map(), `Find the largest triangle perimeter among [${sides.join(", ")}].`, 0, {
        n: sides.length,
    });
    step += 1;

    sides.sort((a, b) => b - a);
    comparisons += Math.max(0, sides.length - 1);
    yield frame(
        new Map(sides.map((_, position) => [position, "active"] as [number, EntityState])),
        `Sorted in nonincreasing order: [${sides.join(", ")}].`,
        1,
    );
    step += 1;

    let found = false;
    for (let i = 0; i + 2 < sides.length; i += 1) {
        index = i;
        const a = sides[i] as number;
        const b = sides[i + 1] as number;
        const c = sides[i + 2] as number;
        checks += 1;
        yield frame(
            new Map<number, EntityState>([
                [i, "comparing"],
                [i + 1, "comparing"],
                [i + 2, "comparing"],
            ]),
            `Test sides ${a}, ${b}, ${c}: is ${a} < ${b} + ${c}?`,
            2,
            { a, b, c },
        );
        step += 1;

        comparisons += 1;
        if (a < b + c) {
            perimeter = a + b + c;
            found = true;
            yield frame(
                new Map<number, EntityState>([
                    [i, "sorted"],
                    [i + 1, "sorted"],
                    [i + 2, "sorted"],
                ]),
                `Yes: perimeter ${perimeter}. This is the largest because the sides are nonincreasing.`,
                3,
                { a, b, c },
            );
            step += 1;
            break;
        }

        yield frame(
            new Map<number, EntityState>([[i, "error"]]),
            `No: ${a} is at least ${b} + ${c}, so it cannot belong to any triangle; discard it.`,
            4,
            { discarded: a },
        );
        step += 1;
    }

    if (!found) {
        yield frame(
            new Map(),
            "No triple satisfies the triangle inequality, so the answer is 0.",
            4,
        );
        step += 1;
    }

    yield frame(
        new Map(
            found
                ? sides.map(
                      (_, position) =>
                          [
                              position,
                              position >= index && position <= index + 2 ? "sorted" : "idle",
                          ] as [number, EntityState],
                  )
                : [],
        ),
        found
            ? `Done: the largest perimeter is ${perimeter}.`
            : "Done: no triangle can be formed, perimeter 0.",
        5,
        { result: perimeter },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "To make the biggest triangle, use the biggest sides. Sort from largest to smallest and look at three neighbors at a time. If the largest side is shorter than the other two combined, that triple forms a triangle and its perimeter is maximal. If not, the largest side is longer than or equal to the sum of every remaining pair, so it can never be part of any triangle and can be thrown away.",
        invariants: [
            "The array is nonincreasing at every tested index.",
            "Every discarded side cannot be part of any triangle with the sides to its right.",
            "The first triple that passes the test has the largest possible perimeter.",
        ],
        correctness:
            "Suppose a[i] >= a[i+1] + a[i+2] with the array sorted descending. For any j, k > i we have a[j] <= a[i+1] and a[k] <= a[i+2], so a[i] >= a[j] + a[k]. Thus a[i] cannot be in a triangle, and the search may continue at i+1 without losing the optimum. When a[i] < a[i+1] + a[i+2], this triple is a valid triangle, and no earlier-side triangle exists, so its perimeter, the sum of the three largest usable sides, is maximal.",
        complexityRationale:
            "Sorting n sides costs O(n log n) and the single greedy scan costs O(n) comparisons. The sorted copy takes O(n) space; the scan itself uses constant extra space.",
        uses: [
            "Choosing the strongest compatible beam or brace lengths",
            "Filtering candidate triples in geometric constraint problems",
            "Teaching the exchange argument behind a greedy discard",
        ],
        references: [
            "LeetCode 976, Largest Perimeter Triangle",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 4 (greedy choice property)",
        ],
        workedExample:
            "For [1, 10, 3, 4, 5] the sorted order is [10, 5, 4, 3, 1]. The triple (10, 5, 4) fails because 10 >= 9, so 10 is discarded. The triple (5, 4, 3) passes because 5 < 7, giving perimeter 12.",
    },
    id: "largest-perimeter-triangle",
    name: "Largest Perimeter Triangle",
    category: "sorting",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: { values: [1, 10, 3, 4, 5] },
    visualType: "array",
    run,
    pseudocode: [
        "start with the side lengths",
        "sort the sides in nonincreasing order",
        "for each consecutive triple a[i], a[i+1], a[i+2]",
        "if a[i] < a[i+1] + a[i+2]: return their sum",
        "otherwise discard a[i]: it cannot be in any triangle; if no triple works, the answer is 0",
        "done: return the largest perimeter",
    ],
};

export default module;
