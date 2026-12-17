/**
 * grasp.ts – Greedy Randomized Adaptive Search Procedure
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * GRASP solves a combinatorial problem by repeating two phases. A greedy
 * construction builds a solution one choice at a time, but instead of always
 * taking the best option it draws from a restricted candidate list (RCL) of
 * near-best options, which injects diversification. A local search then
 * repairs and improves that solution. The best solution over all restarts is
 * returned.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(restarts × (n log n + local search))
 *   Space: O(n) for the items, selection and candidate list
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per item; height is its value and the label shows weight/value.
 *   - Items in the RCL are YELLOW (comparing), the chosen one PINK
 *     (highlight), selected items GREEN (sorted), and the rest IDLE.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The RCL parameter α trades greediness (α=1) for randomness (α=0).
 *   - The local search makes every restart at least as good as its greedy
 *     construction.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Item {
    weight: number;
    value: number;
}

const ITEMS: Item[] = [
    { weight: 2, value: 3 },
    { weight: 3, value: 4 },
    { weight: 4, value: 5 },
    { weight: 5, value: 8 },
    { weight: 6, value: 9 },
    { weight: 7, value: 10 },
];

const CAPACITY = 12;
const ALPHA = 0.7;

/** Deterministic Park–Miller generator. */
function makeRng(seed: number): () => number {
    let state = seed % 2147483647;
    if (state <= 0) {
        state += 2147483646;
    }
    return () => {
        state = (state * 16807) % 2147483647;
        return (state - 1) / 2147483646;
    };
}

function totalValue(selected: boolean[]): number {
    return ITEMS.reduce((sum, item, index) => sum + (selected[index] ? item.value : 0), 0);
}

function totalWeight(selected: boolean[]): number {
    return ITEMS.reduce((sum, item, index) => sum + (selected[index] ? item.weight : 0), 0);
}

function makeBars(
    selected: boolean[],
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return ITEMS.map((item, index) => ({
        id: `item-${index}`,
        type: "bar" as const,
        label: `${item.weight}/${item.value}`,
        value: item.value,
        state: states.get(index) ?? (selected[index] ? "sorted" : "idle"),
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: {
            index,
            weight: item.weight,
            value: item.value,
            selected: selected[index] ?? false,
        },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { capacity?: number; restarts?: number; alpha?: number } | null) ?? {};
    const capacity = Math.max(1, Math.floor(task.capacity ?? CAPACITY));
    const restarts = Math.max(1, Math.min(8, Math.floor(task.restarts ?? 4)));
    const alpha = Math.max(0, Math.min(1, task.alpha ?? ALPHA));
    const rand = makeRng(98765);

    let step = 0;
    const emit = (
        selected: boolean[],
        description: string,
        codeLineNumber: number,
        states: Map<number, EntityState> = new Map(),
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeBars(selected, states),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: {
                capacity,
                weight: totalWeight(selected),
                value: totalValue(selected),
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    let bestSelected = ITEMS.map(() => false);
    let bestValue = 0;

    yield emit(bestSelected, `Empty selection; capacity ${capacity}, best value 0.`, 0);

    const order = ITEMS.map((item, index) => ({ index, ratio: item.value / item.weight }))
        .sort((a, b) => b.ratio - a.ratio || a.index - b.index)
        .map((entry) => entry.index);

    yield emit(
        bestSelected,
        `Ranked by value per unit weight: [${order.map((index) => `${index}:${(ITEMS[index]?.value ?? 0) / (ITEMS[index]?.weight ?? 1)}`).join(", ")}].`,
        1,
    );

    for (let restart = 0; restart < restarts; restart += 1) {
        const selected = ITEMS.map(() => false);
        let weight = 0;

        // Greedy randomized construction.
        let added = true;
        while (added) {
            added = false;
            const feasible = order.filter((index) => {
                const item = ITEMS[index];
                return !selected[index] && item !== undefined && weight + item.weight <= capacity;
            });
            if (feasible.length === 0) {
                yield emit(
                    selected,
                    `Restart ${restart + 1}: no item fits the remaining capacity ${capacity - weight}.`,
                    4,
                );
                break;
            }
            const bestRatio = Math.max(
                ...feasible.map(
                    (index) => (ITEMS[index]?.value ?? 0) / (ITEMS[index]?.weight ?? 1),
                ),
            );
            const rcl = feasible.filter(
                (index) =>
                    (ITEMS[index]?.value ?? 0) / (ITEMS[index]?.weight ?? 1) >= alpha * bestRatio,
            );
            const rclStates = new Map<number, EntityState>(
                rcl.map((index) => [index, "comparing"]),
            );
            yield emit(
                selected,
                `Restart ${restart + 1}: RCL = [${rcl.join(", ")}] (α=${alpha}).`,
                2,
                rclStates,
            );

            const pick = rcl[Math.floor(rand() * rcl.length)] ?? rcl[0];
            if (pick === undefined) {
                break;
            }
            const item = ITEMS[pick];
            if (item === undefined || weight + item.weight > capacity) {
                continue;
            }
            selected[pick] = true;
            weight += item.weight;
            added = true;
            const pickStates = new Map<number, EntityState>([[pick, "highlight"]]);
            yield emit(
                selected,
                `Add item ${pick} (weight ${item.weight}, value ${item.value}); weight ${weight}/${capacity}.`,
                3,
                pickStates,
            );
        }

        // Local search: add anything that fits, then improve by swaps.
        let improving = true;
        while (improving) {
            improving = false;

            let addIndex = -1;
            for (let index = 0; index < ITEMS.length; index += 1) {
                const item = ITEMS[index];
                if (!selected[index] && item !== undefined && weight + item.weight <= capacity) {
                    if (addIndex < 0 || item.value > (ITEMS[addIndex]?.value ?? -Infinity)) {
                        addIndex = index;
                    }
                }
            }
            if (addIndex >= 0) {
                const item = ITEMS[addIndex];
                if (item !== undefined) {
                    selected[addIndex] = true;
                    weight += item.weight;
                    improving = true;
                    const states = new Map<number, EntityState>([[addIndex, "highlight"]]);
                    yield emit(
                        selected,
                        `Local search adds item ${addIndex}; weight ${weight}/${capacity}, value ${totalValue(selected)}.`,
                        5,
                        states,
                    );
                    continue;
                }
            }

            let removeIndex = -1;
            let insertIndex = -1;
            let bestGain = 0;
            for (let out = 0; out < ITEMS.length; out += 1) {
                if (!selected[out]) {
                    continue;
                }
                for (let into = 0; into < ITEMS.length; into += 1) {
                    const added = ITEMS[into];
                    const removed = ITEMS[out];
                    if (selected[into] || added === undefined || removed === undefined) {
                        continue;
                    }
                    const newWeight = weight - removed.weight + added.weight;
                    const gain = added.value - removed.value;
                    if (newWeight <= capacity && gain > bestGain) {
                        bestGain = gain;
                        removeIndex = out;
                        insertIndex = into;
                    }
                }
            }
            if (removeIndex >= 0 && insertIndex >= 0) {
                selected[removeIndex] = false;
                selected[insertIndex] = true;
                const removed = ITEMS[removeIndex];
                const added = ITEMS[insertIndex];
                weight = weight - (removed?.weight ?? 0) + (added?.weight ?? 0);
                improving = true;
                const states = new Map<number, EntityState>([
                    [insertIndex, "highlight"],
                    [removeIndex, "swapped"],
                ]);
                yield emit(
                    selected,
                    `Local search swaps ${removeIndex} → ${insertIndex} for a gain of ${bestGain}; weight ${weight}/${capacity}.`,
                    5,
                    states,
                );
            }
        }

        if (totalValue(selected) > bestValue) {
            bestValue = totalValue(selected);
            bestSelected = [...selected];
            yield emit(
                bestSelected,
                `Restart ${restart + 1} improves the best value to ${bestValue}.`,
                6,
            );
        } else {
            yield emit(
                bestSelected,
                `Restart ${restart + 1} ends at value ${totalValue(selected)}, no better than ${bestValue}.`,
                6,
            );
        }

        if (restart < restarts - 1) {
            yield emit(
                bestSelected,
                `Restart ${restart + 2} with a fresh randomized construction.`,
                7,
            );
        }
    }

    yield emit(
        bestSelected,
        `Done: best selection [${bestSelected
            .map((on, index) => (on ? index : -1))
            .filter((index) => index >= 0)
            .join(
                ", ",
            )}] with value ${bestValue} and weight ${totalWeight(bestSelected)}/${capacity}.`,
        8,
    );
}

const module: AlgorithmModule = {
    id: "grasp",
    name: "GRASP",
    category: "searching",
    complexity: { time: "O(restarts × (n log n + local search))", space: "O(n)" },
    defaultInput: { capacity: 12, restarts: 4, alpha: 0.7 },
    visualType: "array",
    run,
    pseudocode: [
        "start with an empty selection and best value zero",
        "rank items by value per unit weight",
        "build a restricted candidate list near the best ratio",
        "pick one candidate at random and add it if it fits",
        "repeat until no candidate fits the remaining capacity",
        "improve by adding or swapping in better items",
        "keep the result if it beats the best found so far",
        "restart with a fresh randomized construction",
        "done: report the best selection and its total value",
    ],
    education: {
        intuition:
            "Pure greed is fast but blind to the global picture, and pure randomness wastes time. GRASP mixes them: the restricted candidate list keeps only good-looking choices, and a random draw among them produces different solutions on every restart. Each one is then polished by local search, and the best polished solution wins.",
        invariants: [
            "The selected set never exceeds the knapsack capacity.",
            "Every item in the RCL fits the remaining capacity at the moment it is offered.",
            "The best value is monotone non-decreasing across restarts.",
        ],
        correctness:
            "The construction only adds an item after checking the capacity, and the local search only performs additions or swaps that keep the weight within capacity, so every reported solution is feasible. The best-so-far update compares complete feasible solutions, hence the final answer is the best of all restarts. GRASP is a metaheuristic and does not guarantee the optimum in general; on this six-item instance the restarts explore enough of the 64 subsets to reach it.",
        complexityRationale:
            "Sorting the n items once costs O(n log n). Each construction scans the items for the RCL, and each local-search round scans all pairs for swaps, O(n²) worst case. Over r restarts this is O(r·n²), and the O(n) storage holds the items, the selection and the candidate list.",
        uses: [
            "Set covering and crew scheduling",
            "Graph coloring and maximum independent set",
            "Facility location and network design",
            "Knapsack-style resource allocation under a budget",
        ],
        references: [
            "Feo and Resende, Greedy Randomized Adaptive Search Procedures, Journal of Global Optimization, 1995",
            "Resende and Ribeiro, GRASP with Path-Relinking: Recent Advances and Applications, 2005",
        ],
        workedExample:
            "With capacity 12 and items (weight,value) 2/3, 3/4, 4/5, 5/8, 6/9, 7/10, the ratio order is 2/3, 5/8, 3/4, 6/9, 4/5, 7/10. One construction might take items 0 and 1 (weight 5, value 7), then item 3 (weight 10, value 15); local search adds item 0 if missing and swaps to reach weight 12 with value 17.",
    },
};

export default module;
