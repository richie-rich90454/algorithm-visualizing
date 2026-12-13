/**
 * largest-values-from-labels.ts - Largest Values From Labels
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Each item carries a value and a label. We may take at most numWanted items,
 * and no label may supply more than useLimit of them. Sorting the items by
 * value from largest to smallest and taking greedily is optimal: an item is
 * only ever skipped when its label is already full or when enough items were
 * taken, and in both cases no later item could do better.
 *
 * Ties are broken by original index so the sequence of frames is deterministic.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) - dominated by the sort
 *   Space: O(n) - the sorted order and the per-label usage map
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Every item is a bar whose height is its value.
 *   - The item under inspection is YELLOW (comparing).
 *   - A taken item turns GREEN (sorted).
 *   - A skipped item flashes RED (swapped).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - The answer never exceeds the sum of the numWanted largest values.
 *   - Labels with useLimit 0 can never contribute.
 *   - Non-positive values are skipped because "at most" allows taking fewer.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface LabelInput {
    values: number[];
    labels: number[];
    numWanted: number;
    useLimit: number;
}

const DEFAULT_INPUT: LabelInput = {
    values: [5, 4, 3, 2, 1],
    labels: [1, 1, 2, 2, 3],
    numWanted: 3,
    useLimit: 1,
};

function readInput(input: unknown): LabelInput {
    if (input && typeof input === "object") {
        const candidate = input as Partial<LabelInput>;
        if (Array.isArray(candidate.values)) {
            const values = candidate.values.filter(
                (value): value is number => typeof value === "number" && Number.isFinite(value),
            );
            const labels = Array.isArray(candidate.labels)
                ? candidate.labels.filter(
                      (value): value is number =>
                          typeof value === "number" && Number.isFinite(value),
                  )
                : [];
            const length = Math.min(values.length, labels.length);
            return {
                values: values.slice(0, length),
                labels: labels.slice(0, length),
                numWanted:
                    typeof candidate.numWanted === "number" && candidate.numWanted >= 0
                        ? Math.floor(candidate.numWanted)
                        : DEFAULT_INPUT.numWanted,
                useLimit:
                    typeof candidate.useLimit === "number" && candidate.useLimit >= 0
                        ? Math.floor(candidate.useLimit)
                        : DEFAULT_INPUT.useLimit,
            };
        }
    }
    return {
        values: [...DEFAULT_INPUT.values],
        labels: [...DEFAULT_INPUT.labels],
        numWanted: DEFAULT_INPUT.numWanted,
        useLimit: DEFAULT_INPUT.useLimit,
    };
}

function makeBars(
    values: number[],
    labels: number[],
    taken: boolean[],
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return values.map((value, index) => ({
        id: `item-${index}`,
        type: "bar" as const,
        label: String(value),
        value,
        state: states.get(index) ?? (taken[index] ? "sorted" : "idle"),
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, label: labels[index] ?? 0, taken: taken[index] === true },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { values, labels, numWanted, useLimit } = readInput(input);
    const order = values
        .map((value, index) => ({ value, index }))
        .sort((a, b) => b.value - a.value || a.index - b.index)
        .map((entry) => entry.index);

    const taken = values.map(() => false);
    const usage = new Map<number, number>();
    let score = 0;
    let chosen = 0;
    let step = 0;

    const frame = (
        description: string,
        line: number,
        states: Map<number, EntityState> = new Map(),
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(values, labels, taken, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: { score, chosen, numWanted, useLimit, ...extra },
    });

    yield frame("Pair every value with its label.", 0);
    step += 1;

    yield frame(
        `Sorted by value: ${order.map((index) => `${values[index]}(label ${labels[index]})`).join(", ")}.`,
        1,
    );
    step += 1;

    yield frame("Each label starts with a quota of zero items supplied.", 2);
    step += 1;

    for (const index of order) {
        const value = values[index] ?? 0;
        const label = labels[index] ?? 0;
        const used = usage.get(label) ?? 0;

        yield frame(
            `Inspect ${value} with label ${label}; that label supplied ${used}.`,
            3,
            new Map<number, EntityState>([[index, "comparing"]]),
            { label, used, value, index },
        );
        step += 1;

        if (chosen < numWanted && used < useLimit && value > 0) {
            taken[index] = true;
            usage.set(label, used + 1);
            score += value;
            chosen += 1;
            yield frame(
                `Take ${value}; label ${label} is now at ${used + 1}/${useLimit} and the score is ${score}.`,
                5,
                new Map<number, EntityState>([[index, "highlight"]]),
                { label, used: used + 1, value, index },
            );
            step += 1;
        } else {
            const reason =
                chosen >= numWanted
                    ? `already chose ${numWanted} item(s)`
                    : used >= useLimit
                      ? `label ${label} is full`
                      : `value ${value} adds nothing`;
            yield frame(
                `Skip ${value}: ${reason}.`,
                4,
                new Map<number, EntityState>([[index, "swapped"]]),
                { label, used, value, index },
            );
            step += 1;
        }
    }

    const done = new Map<number, EntityState>();
    taken.forEach((isTaken, index) => {
        if (isTaken) done.set(index, "sorted");
    });
    yield frame(`Done: the best total from ${chosen} item(s) is ${score}.`, 6, done, {
        selected: values.filter((_, index) => taken[index]),
    });
}

const module: AlgorithmModule = {
    id: "largest-values-from-labels",
    name: "Largest Values From Labels",
    category: "sorting",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "array",
    run,
    pseudocode: [
        "pair each value with its label",
        "sort the items by value, largest first",
        "track how many items each label has supplied",
        "for each item in that order",
        "if the label has quota left, the value is positive, and more items are wanted",
        "take the value and charge the label",
        "done: report the total of the taken values",
    ],
    education: {
        intuition:
            "Values are independent except through their labels, and a label's limit only ever hurts later, lower-valued items. So scanning from the largest value down and taking whatever still fits never blocks a better choice: the only reason to skip is that the slot or the label is already gone.",
        invariants: [
            "Score is the sum of the values taken so far.",
            "No label has supplied more than useLimit items.",
            "Every item before the current one in the sorted order was either taken or rejected for a reason that still holds.",
        ],
        correctness:
            "Suppose an optimal solution takes some item x that the greedy skipped. The greedy skipped x only because numWanted items were already taken or x's label was full. Every item the greedy took earlier has a value at least as large as x. Exchanging x for the weakest such item keeps the label counts feasible and cannot lower the total, so some optimal solution agrees with the greedy. Repeating the exchange proves the greedy is optimal.",
        complexityRationale:
            "Sorting n items costs O(n log n), and the greedy scan is O(n). The sorted order, the taken flags, and the usage map each hold O(n) entries.",
        uses: [
            "Recommending items under a per-category cap",
            "Filling ad slots with a limit per advertiser",
            "Teaching exchange arguments on constrained greedy choice",
        ],
        references: [
            "LeetCode 1090, Largest Values From Labels",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 16 (greedy algorithms)",
        ],
        workedExample:
            "For values [5, 4, 3, 2, 1], labels [1, 1, 2, 2, 3], numWanted 3, and useLimit 1, the sorted order is 5, 4, 3, 2, 1. Take 5 (label 1), skip 4 (label 1 full), take 3 (label 2), skip 2 (label 2 full), take 1 (label 3) for a total of 9.",
    },
};

export default module;
