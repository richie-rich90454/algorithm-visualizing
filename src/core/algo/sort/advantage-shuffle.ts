/**
 * advantage-shuffle.ts – Advantage Shuffle
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given two arrays A and B of the same length, rearrange A so that as many
 * positions as possible satisfy A[i] > B[i]. This is a bipartite matching
 * between values of A and values of B, and a greedy exchange argument solves
 * it: sort both sides, then walk A from smallest to largest. If the current A
 * beats the smallest unassigned B, spend it there. Otherwise it cannot beat
 * any B, so sacrifice it on the largest unassigned B where a loss is
 * unavoidable.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) – sorting dominates; the matching scan is O(n)
 *   Space: O(n) for the sorted copies and the result
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The B position being handled is YELLOW (comparing).
 *   - The current A value is PINK (highlight).
 *   - A winning assignment is GREEN (sorted).
 *   - A sacrificed assignment is RED (swapped).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The result is always a permutation of A.
 *   - Every B is assigned exactly once, either directly or as a sacrifice.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_INPUT = { a: [12, 24, 8, 32], b: [13, 25, 32, 11] };

function makeBars(
    result: number[],
    assigned: boolean[],
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return result.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: assigned[index] ? String(value) : "·",
        value,
        state: states.get(index) ?? (assigned[index] ? "sorted" : "idle"),
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, assigned: assigned[index] ?? false },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { a?: number[]; b?: number[] } | null) ?? {};
    const a =
        Array.isArray(task.a) && task.a.every((v) => typeof v === "number" && Number.isFinite(v))
            ? [...task.a]
            : [...DEFAULT_INPUT.a];
    const b =
        Array.isArray(task.b) &&
        task.b.length === a.length &&
        task.b.every((v) => typeof v === "number" && Number.isFinite(v))
            ? [...task.b]
            : a.map(() => 0);
    const n = a.length;
    const result: number[] = new Array<number>(n).fill(0);
    const assigned: boolean[] = new Array<boolean>(n).fill(false);
    let step = 0;
    let wins = 0;

    yield {
        stepNumber: step,
        entities: makeBars(result, assigned),
        edges: [],
        description: `Shuffle A = [${a.join(", ")}] against B = [${b.join(", ")}].`,
        codeLineNumber: 0,
        layout: "array",
        meta: { wins, size: n },
    };
    step += 1;

    if (n === 0) {
        yield {
            stepNumber: step,
            entities: makeBars(result, assigned),
            edges: [],
            description: "Empty arrays: zero wins.",
            codeLineNumber: 7,
            layout: "array",
            meta: { wins: 0, size: 0 },
        };
        return;
    }

    const sortedA = [...a].sort((x, y) => x - y);
    yield {
        stepNumber: step,
        entities: makeBars(result, assigned),
        edges: [],
        description: `A sorted: [${sortedA.join(", ")}].`,
        codeLineNumber: 1,
        layout: "array",
        meta: { wins, values: [...sortedA] },
    };
    step += 1;

    const bOrder = b
        .map((value, index) => ({ value, index }))
        .sort((x, y) => x.value - y.value || x.index - y.index);
    yield {
        stepNumber: step,
        entities: makeBars(result, assigned),
        edges: [],
        description: `B sorted by value: [${bOrder.map((entry) => entry.value).join(", ")}].`,
        codeLineNumber: 2,
        layout: "array",
        meta: { wins, bValues: bOrder.map((entry) => entry.value) },
    };
    step += 1;

    let low = 0;
    let high = n - 1;
    yield {
        stepNumber: step,
        entities: makeBars(result, assigned),
        edges: [],
        description: `Pointers: smallest B at ${low}, largest B at ${high}.`,
        codeLineNumber: 3,
        layout: "array",
        meta: { wins, low, high },
    };
    step += 1;

    for (let index = 0; index < n; index += 1) {
        const value = sortedA[index] as number;
        const smallest = bOrder[low] as { value: number; index: number };
        yield {
            stepNumber: step,
            entities: makeBars(
                result,
                assigned,
                new Map<number, EntityState>([
                    [smallest.index, "comparing"],
                    [index, "highlight"],
                ]),
            ),
            edges: [],
            description: `Compare A value ${value} with smallest B = ${smallest.value}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { wins, value, bValue: smallest.value },
        };
        step += 1;

        if (value > smallest.value) {
            result[smallest.index] = value;
            assigned[smallest.index] = true;
            wins += 1;
            low += 1;
            yield {
                stepNumber: step,
                entities: makeBars(
                    result,
                    assigned,
                    new Map<number, EntityState>([[smallest.index, "sorted"]]),
                ),
                edges: [],
                description: `${value} beats B[${smallest.index}] = ${smallest.value}: win ${wins}.`,
                codeLineNumber: 5,
                layout: "array",
                meta: { wins, bIndex: smallest.index, assigned: value },
            };
            step += 1;
        } else {
            const largest = bOrder[high] as { value: number; index: number };
            result[largest.index] = value;
            assigned[largest.index] = true;
            high -= 1;
            yield {
                stepNumber: step,
                entities: makeBars(
                    result,
                    assigned,
                    new Map<number, EntityState>([[largest.index, "swapped"]]),
                ),
                edges: [],
                description: `${value} cannot beat ${smallest.value}; sacrifice it to B[${largest.index}] = ${largest.value}.`,
                codeLineNumber: 6,
                layout: "array",
                meta: { wins, bIndex: largest.index, assigned: value },
            };
            step += 1;
        }
    }

    yield {
        stepNumber: step,
        entities: makeBars(
            result,
            assigned,
            new Map<number, EntityState>(
                result.map((_, index) => [index, "sorted"] as [number, EntityState]),
            ),
        ),
        edges: [],
        description: `Done: ${wins} winning position${wins === 1 ? "" : "s"} with [${result.join(", ")}].`,
        codeLineNumber: 7,
        layout: "array",
        meta: { wins, size: n },
    };
}

const module: AlgorithmModule = {
    id: "advantage-shuffle",
    name: "Advantage Shuffle",
    category: "sorting",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "array",
    run,
    pseudocode: [
        "start with the arrays A and B",
        "sort A in increasing order",
        "pair each B value with its original index and sort by value",
        "keep pointers at the smallest and largest unassigned B",
        "for each A value from smallest to largest, compare it with the smallest B",
        "if A is larger, assign it there and count a win",
        "otherwise assign it to the largest B as a sacrifice",
        "done: return the permutation of A and the win count",
    ],
    education: {
        intuition:
            "Matching values of A to values of B to maximize wins is a greedy problem once both sides are sorted. The smallest remaining A is the most flexible: if it beats the smallest B, using it there is safe; if it cannot, it cannot beat anything, so it should absorb a loss on the largest B. This keeps the larger A values available for the harder B values.",
        invariants: [
            "B entries outside [low, high] are already assigned.",
            "Every unassigned A value is at least the current one.",
            "The win count equals the number of direct assignments made so far.",
        ],
        correctness:
            "Take the smallest unassigned A and B. If A beats B, some optimal matching wins B; swapping in the smallest A keeps the rest feasible because any other A paired with B is at least as large, and the displaced value can take whatever the smallest A had. If A does not beat B, A cannot beat any remaining B, so one loss is forced; giving it the largest B preserves the most useful B values. Induction on the number of A values proves optimality.",
        complexityRationale:
            "Sorting A and B costs O(n log n). The scan performs one comparison and one assignment per A value, O(n) total, with constant extra pointers. The sorted copies and result need O(n) space.",
        uses: [
            "Assigning workers to tasks with a threshold they must exceed",
            "Adversarial matching and draft-order problems",
            "Teaching greedy exchange arguments",
        ],
        references: [
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 16 (greedy algorithms)",
            "Kleinberg and Tardos, Algorithm Design, Chapter 4 (greedy algorithms)",
        ],
        workedExample:
            "With A = [12, 24, 8, 32] and B = [13, 25, 32, 11], sorted A is [8, 12, 24, 32] and sorted B is [11, 13, 25, 32]. 8 cannot beat 11, so it goes to 32. 12 beats 11, 24 beats 13, and 32 beats 25. The result [24, 32, 8, 12] wins three positions, the maximum.",
    },
};

export default module;
