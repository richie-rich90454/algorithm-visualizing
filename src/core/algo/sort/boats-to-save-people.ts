/**
 * boats-to-save-people.ts – Boats to Save People
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Each boat carries at most two people and at most `limit` total weight. Sort
 * the weights, then pair the heaviest remaining person with the lightest one
 * whenever they fit together; otherwise the heaviest must sail alone. This
 * greedy is optimal because the heaviest person has to take a boat anyway,
 * and giving them the lightest possible companion never hurts anyone else.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) – sorting dominates the linear pairing
 *   Space: O(n) for the sorted copy
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The lightest and heaviest candidates are YELLOW (comparing).
 *   - A shared boat is PINK (highlight).
 *   - A solo boat is RED (swapped).
 *   - Everyone is GREEN (sorted) when the boats are counted.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The number of boats is at least ceil(n / 2) and at most n.
 *   - A person heavier than the limit cannot be rescued; the input is assumed
 *     to have every weight within the limit.
 *   - Empty input needs zero boats.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface BoatInput {
    people: number[];
    limit: number;
}

const DEFAULT_INPUT: BoatInput = { people: [3, 2, 2, 1], limit: 3 };

function readInput(input: unknown): BoatInput {
    if (input && typeof input === "object") {
        const candidate = input as Partial<BoatInput>;
        if (Array.isArray(candidate.people)) {
            const people = candidate.people.filter(
                (value): value is number => typeof value === "number" && Number.isFinite(value),
            );
            const limit =
                typeof candidate.limit === "number" && Number.isFinite(candidate.limit)
                    ? candidate.limit
                    : DEFAULT_INPUT.limit;
            return { people, limit };
        }
    }
    return { people: [...DEFAULT_INPUT.people], limit: DEFAULT_INPUT.limit };
}

function makeBars(values: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return values.map((value, index) => ({
        id: `person-${index}`,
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
    const { people, limit } = readInput(input);
    const sorted = [...people].sort((a, b) => a - b);

    let step = 0;
    let left = 0;
    let right = sorted.length - 1;
    let boats = 0;

    const frame = (
        description: string,
        line: number,
        states: Map<number, EntityState> = new Map(),
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(sorted, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: { left, right, boats, answer: boats },
    });

    yield frame("Start with the weights and the boat limit.", 0);
    step += 1;

    yield frame(
        `Sorted weights: [${sorted.join(", ")}], limit ${limit}.`,
        1,
        new Map<number, EntityState>(
            sorted.map((_, index) => [index, "idle"] as [number, EntityState]),
        ),
    );
    step += 1;

    while (left <= right) {
        yield frame(
            `Lightest ${sorted[left] ?? "none"} and heaviest ${sorted[right] ?? "none"} remain.`,
            2,
            new Map<number, EntityState>([
                [left, "comparing"],
                [right, left === right ? "comparing" : "highlight"],
            ]),
        );
        step += 1;

        if (left < right && (sorted[left] as number) + (sorted[right] as number) <= limit) {
            boats += 1;
            yield frame(
                `${sorted[left]} and ${sorted[right]} share boat ${boats}.`,
                3,
                new Map<number, EntityState>([
                    [left, "highlight"],
                    [right, "highlight"],
                ]),
            );
            step += 1;
            left += 1;
            right -= 1;
        } else {
            boats += 1;
            yield frame(
                `${sorted[right]} cannot share a boat, so it sails alone as boat ${boats}.`,
                4,
                new Map<number, EntityState>([[right, "swapped"]]),
            );
            step += 1;
            right -= 1;
        }
    }

    yield frame(
        `Done: ${boats} boat(s) are needed.`,
        5,
        new Map<number, EntityState>(
            sorted.map((_, index) => [index, "sorted"] as [number, EntityState]),
        ),
    );
}

const module: AlgorithmModule = {
    id: "boats-to-save-people",
    name: "Boats to Save People",
    category: "sorting",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "array",
    run,
    pseudocode: [
        "start with the weights and the boat limit",
        "sort the weights from lightest to heaviest",
        "put one pointer on the lightest and one on the heaviest",
        "if the two can share a boat, pair them and move both pointers",
        "otherwise the heaviest goes alone",
        "done: report the number of boats used",
    ],
    education: {
        intuition:
            "The heaviest person must board some boat, and the cheapest companion to give them is the lightest person. If even that pair is too heavy, no one can join the heaviest, so they sail alone. Repeating this removes one or two people per boat and never wastes capacity.",
        invariants: [
            "Everyone outside [left, right] is already assigned to a boat.",
            "boats is the number of boats assigned so far.",
            "The remaining weights are sorted in sorted[left..right].",
        ],
        correctness:
            "Consider the heaviest remaining person h. Any feasible solution puts h in some boat. If h can share with the lightest l, swapping l into h's boat keeps every other boat feasible because l is no heavier than any other companion. If h + l exceeds the limit, no one can share with h, so h must be alone. The greedy therefore matches an optimal assignment boat by boat.",
        complexityRationale:
            "Sorting costs O(n log n) and each iteration removes one or two people, so the pairing is O(n). The sorted copy is O(n) space.",
        uses: [
            "Loading trucks and ferries with paired items",
            "Packing two-per-container shipments",
            "Teaching exchange arguments for greedy algorithms",
        ],
        references: [
            "LeetCode 881, Boats to Save People",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 16 (greedy algorithms)",
            "Sedgewick and Wayne, Algorithms, Section 2.1 (sorting)",
        ],
        workedExample:
            "For weights [3, 2, 2, 1] with limit 3, the sorted order is [1, 2, 2, 3]. The heaviest 3 cannot pair with 1 (4 > 3), so 3 sails alone. Then 1 and 2 fit and share a boat, leaving 2 alone. That is 3 boats.",
    },
};

export default module;
