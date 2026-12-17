/**
 * minimum-increment-to-make-array-unique.ts - Minimum Increment to Make Array Unique
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Each move raises one element by one. The goal is to spend as few moves as
 * possible making every value distinct. After sorting, equal values are
 * adjacent, so a single left-to-right pass suffices: keep the smallest value
 * still allowed, and raise any value that does not exceed it to one past it.
 * The total raise is the answer.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) - dominated by the sort
 *   Space: O(1) auxiliary beyond the working array
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The value being processed is YELLOW (comparing).
 *   - A value that had to be raised flashes RED (swapped).
 *   - Values already fixed are GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_INPUT: number[] = [3, 2, 1, 2, 1, 7];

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
    const raw: number[] = Array.isArray(input)
        ? (input as unknown[])
              .filter(
                  (value): value is number => typeof value === "number" && Number.isFinite(value),
              )
              .map((value) => Math.trunc(value))
              .slice()
        : [...DEFAULT_INPUT];
    const values = [...raw];

    let step = 0;
    let total = 0;

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(values, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { total, ...extra },
    });

    yield frame(new Map(), "Start with the array; duplicates have to be separated.", 0);
    step += 1;

    const sorted = [...values].sort((a, b) => a - b);
    for (let i = 0; i < values.length; i += 1) values[i] = sorted[i] as number;
    yield frame(
        new Map<number, EntityState>(
            values.map((_, index) => [index, "highlight"] as [number, EntityState]),
        ),
        "Sort ascending so equal values sit next to each other.",
        1,
    );
    step += 1;

    let floor = -Infinity;
    yield frame(new Map(), "Smallest allowed value starts at negative infinity.", 2, {
        floor: floor === -Infinity ? Number.MIN_SAFE_INTEGER : floor,
    });
    step += 1;

    for (let i = 0; i < values.length; i += 1) {
        const current = values[i] as number;
        yield frame(
            new Map<number, EntityState>([[i, "comparing"]]),
            `Process value ${current} at index ${i}.`,
            3,
            { index: i },
        );
        step += 1;

        if (current <= floor) {
            const raised = floor + 1;
            total += raised - current;
            values[i] = raised;
            yield frame(
                new Map<number, EntityState>([[i, "swapped"]]),
                `Raise ${current} to ${raised} and add ${raised - current} to the total.`,
                4,
                { index: i, raised },
            );
            step += 1;
        }

        floor = Math.max(floor, values[i] as number);
        yield frame(
            new Map<number, EntityState>([[i, "sorted"]]),
            `The next value must exceed ${floor}; the running total is ${total}.`,
            5,
            { index: i, floor },
        );
        step += 1;
    }

    yield frame(
        new Map<number, EntityState>(
            values.map((_, index) => [index, "sorted"] as [number, EntityState]),
        ),
        `Done: all values are distinct after ${total} increments.`,
        6,
    );
}

const module: AlgorithmModule = {
    id: "minimum-increment-to-make-array-unique",
    name: "Minimum Increment to Make Array Unique",
    category: "sorting",
    complexity: { time: "O(n log n)", space: "O(1)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "array",
    run,
    pseudocode: [
        "start with the array; duplicates must be separated",
        "sort the values ascending",
        "let floor be the smallest value still allowed",
        "for each value in sorted order",
        "if the value is at most floor, raise it to floor + 1 and add the cost",
        "set floor to the value just placed",
        "done: report the total number of increments",
    ],
    education: {
        intuition:
            "Once the values are sorted, a duplicate can only be fixed by pushing one copy past its neighbor. Keeping the smallest value still allowed turns this into a single sweep: each value is raised just enough to exceed the previous one, never more, so no move is wasted.",
        invariants: [
            "The values processed so far are strictly increasing.",
            "floor is the largest value placed so far.",
            "total equals the sum of the raises applied so far.",
        ],
        correctness:
            "After sorting, consider the values in order. Any final distinct assignment must satisfy final[i] >= original[i] and final[i] > final[i - 1]. Setting final[i] = max(original[i], final[i - 1] + 1) is the smallest value satisfying both constraints, so it minimizes this element's raise and leaves the most room for later elements. By induction the greedy assignment has minimum total cost.",
        complexityRationale:
            "Sorting costs O(n log n) and the sweep is O(n), so time is O(n log n). The sweep reuses the input array and keeps only a counter and a floor, so the auxiliary space is constant.",
        uses: [
            "Assigning distinct identifiers to colliding keys",
            "Resolving duplicate timestamps or sequence numbers",
            "Teaching the exchange argument for greedy optimality",
        ],
        references: [
            "Kleinberg and Tardos, Algorithm Design, Chapter 4 (greedy algorithms)",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 16 (greedy algorithms)",
        ],
        workedExample:
            "For [3, 2, 1, 2, 1, 7] the sorted order is [1, 1, 2, 2, 3, 7]. The first 1 stays, the second rises to 2, the next 2 rises to 3, the following 2 rises to 4, the 3 rises to 5, and 7 stays. The raises are 1 + 1 + 1 + 1 = 4, giving the distinct values [1, 2, 3, 4, 5, 7].",
    },
};

export default module;
