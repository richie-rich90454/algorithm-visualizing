/**
 * multiple-choice-knapsack-dp.ts - Multiple-Choice Knapsack
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Items arrive in groups, and at most one item from each group may be packed.
 * With dp[g][w] the best value using the first g groups and capacity w:
 *
 *   dp[g][w] <- max( dp[g-1][w],                              // skip group g
 *                    max over items (t) in group g with wt <= w
 *                        dp[g-1][w - wt] + value(t) )          // take item t
 *
 * This is the bounded-resource version of choosing one option per decision and
 * appears whenever a decision has mutually exclusive alternatives.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(G * C * K) for G groups, capacity C, and K items per group
 *   Space: O(G * C) for the value and choice tables
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows are groups (row 0 means no group processed), columns are capacities.
 *   - The cell being filled is YELLOW; the source cell is BLUE.
 *   - The backtracked choices are GREEN.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

type Group = Array<[number, number]>;

const DEFAULT_GROUPS: Group[] = [
    [
        [2, 3],
        [3, 4],
        [4, 5],
    ],
    [
        [1, 2],
        [2, 4],
    ],
    [
        [3, 6],
        [4, 7],
    ],
];
const DEFAULT_CAPACITY = 6;

function normalizeGroups(raw: Group[] | undefined): Group[] {
    if (!Array.isArray(raw) || raw.length === 0) return DEFAULT_GROUPS;
    const groups = raw
        .map((group) =>
            Array.isArray(group)
                ? group
                      .map(
                          (item) =>
                              [
                                  Math.max(0, Math.round(Number(item[0]))),
                                  Math.round(Number(item[1])),
                              ] as [number, number],
                      )
                      .filter((item) => Number.isFinite(item[0]) && Number.isFinite(item[1]))
                : [],
        )
        .filter((group) => group.length > 0);
    return groups.length > 0 ? groups : DEFAULT_GROUPS;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { groups?: Group[]; capacity?: number } | null) ?? {};
    const groups = normalizeGroups(task.groups).slice(0, 20);
    const capacity =
        typeof task.capacity === "number" && Number.isFinite(task.capacity)
            ? Math.max(0, Math.min(20, Math.round(task.capacity)))
            : DEFAULT_CAPACITY;
    const groupCount = groups.length;
    const dp: number[][] = Array.from({ length: groupCount + 1 }, () =>
        new Array<number>(capacity + 1).fill(0),
    );
    const choice: number[][] = Array.from({ length: groupCount + 1 }, () =>
        new Array<number>(capacity + 1).fill(-1),
    );
    let step = 0;
    let currentRow = 0;

    const makeCells = (states: Map<string, EntityState>): VisualEntity[] => {
        const cells: VisualEntity[] = [];
        for (let row = 0; row <= groupCount; row += 1) {
            for (let col = 0; col <= capacity; col += 1) {
                const value = dp[row]?.[col] ?? 0;
                cells.push({
                    id: `dp-${row}-${col}`,
                    type: "cell" as const,
                    label: row === 0 ? "0" : String(value),
                    value,
                    state:
                        states.get(`dp-${row}-${col}`) ??
                        (row === 0 || row < currentRow ? "visited" : "idle"),
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col },
                });
            }
        }
        return cells;
    };

    const frame = (
        line: number,
        description: string,
        states: Map<string, EntityState> = new Map(),
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { capacity, groups: groupCount, ...meta },
    });

    yield frame(
        0,
        `Choose at most one item from each of ${groupCount} group(s), capacity ${capacity}.`,
    );
    yield frame(1, "Row 0 is the empty choice: value 0 at every capacity.", new Map(), { row: 0 });

    for (let g = 1; g <= groupCount; g += 1) {
        currentRow = g;
        const group = groups[g - 1] ?? [];
        yield frame(2, `Group ${g} has ${group.length} item(s); fill its row.`, new Map(), {
            group: g,
        });
        for (let w = 0; w <= capacity; w += 1) {
            let best = dp[g - 1]?.[w] ?? 0;
            let bestItem = -1;
            yield frame(
                3,
                `Capacity ${w}: skipping group ${g} keeps ${best}.`,
                new Map([
                    [`dp-${g - 1}-${w}`, "comparing"],
                    [`dp-${g}-${w}`, "active"],
                ]),
                { group: g, capacity: w, best },
            );
            for (let item = 0; item < group.length; item += 1) {
                const [weight, value] = group[item] as [number, number];
                if (weight > w) continue;
                yield frame(
                    4,
                    `Try item ${item} of group ${g}: weight ${weight}, value ${value}.`,
                    new Map([
                        [`dp-${g - 1}-${w - weight}`, "comparing"],
                        [`dp-${g}-${w}`, "active"],
                    ]),
                    { group: g, capacity: w, item, weight },
                );
                const candidate = (dp[g - 1]?.[w - weight] ?? 0) + value;
                yield frame(
                    5,
                    `Candidate = dp[${g - 1}][${w - weight}] + ${value} = ${candidate}.`,
                    new Map([
                        [`dp-${g - 1}-${w - weight}`, "comparing"],
                        [`dp-${g}-${w}`, "active"],
                    ]),
                    { group: g, capacity: w, item, candidate },
                );
                if (candidate > best) {
                    best = candidate;
                    bestItem = item;
                    yield frame(
                        6,
                        `Item ${item} becomes the best choice for capacity ${w} with ${best}.`,
                        new Map([[`dp-${g}-${w}`, "active"]]),
                        { group: g, capacity: w, item, best },
                    );
                }
            }
            dp[g]![w] = best;
            choice[g]![w] = bestItem;
        }
    }

    const chosen = new Array<number>(groupCount).fill(-1);
    const pathStates = new Map<string, EntityState>();
    let remaining = capacity;
    for (let g = groupCount; g >= 1; g -= 1) {
        const item = choice[g]?.[remaining] ?? -1;
        chosen[g - 1] = item;
        pathStates.set(`dp-${g}-${remaining}`, "path");
        const weight = item >= 0 ? (groups[g - 1]?.[item]?.[0] ?? 0) : 0;
        yield frame(
            7,
            `Backtrack: group ${g} at capacity ${remaining} chose ${item >= 0 ? `item ${item}` : "nothing"}.`,
            pathStates,
            { group: g, item, capacity: remaining },
        );
        remaining -= weight;
    }

    const answer = dp[groupCount]?.[capacity] ?? 0;
    const picks = chosen.map((item, index) =>
        item >= 0 ? `g${index + 1}:${item}` : `g${index + 1}:-`,
    );
    yield frame(8, `Optimal value ${answer}; choices ${picks.join(", ")}.`, pathStates, {
        answer,
        chosen,
    });
}

const module: AlgorithmModule = {
    id: "multiple-choice-knapsack-dp",
    name: "Multiple-Choice Knapsack (DP)",
    category: "dynamic-programming",
    complexity: { time: "O(G·C·K)", space: "O(G·C)" },
    defaultInput: { groups: DEFAULT_GROUPS, capacity: DEFAULT_CAPACITY },
    visualType: "grid",
    run,
    pseudocode: [
        "read the groups of items and the capacity",
        "row 0: with no groups every capacity has value 0",
        "for each group g and capacity w",
        "start with dp[g][w] <- dp[g-1][w], which skips group g",
        "for each item in group g that fits in w",
        "candidate <- dp[g-1][w - weight] + value",
        "keep the best candidate and remember which item produced it",
        "backtrack from (G, capacity) to list the chosen items",
        "report the optimal value and the chosen items",
    ],
    education: {
        intuition:
            "Each group is one decision with several mutually exclusive options, including the option to take nothing. After deciding the first g groups, all that matters for the future is how much capacity is left, so the table is indexed by (group, capacity). Filling a cell means trying the skip option and every item in the group, which is exactly one row of a max-plus convolution.",
        invariants: [
            "dp[g][w] is the best value using only the first g groups with capacity at most w.",
            "At most one item is chosen from each group, because a row only reads the previous row.",
            "choice[g][w] is either -1 or an item index that is feasible at capacity w.",
        ],
        correctness:
            "Any packing of the first g groups either skips group g, leaving an optimal packing of g-1 groups at w, or takes one item t, leaving an optimal packing of g-1 groups at w - wt. These cases are exhaustive, so the maximum of their values is optimal, and induction from row 0 proves every cell. Backtracking follows the recorded case and returns a packing whose value is dp[G][C].",
        complexityRationale:
            "The table has G * C cells and each tries at most K items, so the work is O(G * C * K). Both the value and choice tables store G * C entries, and the capacity dimension could be reduced to two rows if the witness were not needed.",
        uses: [
            "Menu or product-line selection under a budget",
            "Choosing one configuration per component in system design",
            "Resource allocation when options are mutually exclusive",
        ],
        references: [
            "Dudziński and Walukiewicz, Exact methods for the knapsack problem and its generalizations, European Journal of Operational Research 28 (1987)",
            "Kellerer, Pferschy, and Pisinger, Knapsack Problems, Springer, 2004",
            "Sinha and Zoltners, The multiple-choice knapsack problem, Operations Research 27 (1979)",
        ],
        workedExample:
            "With groups [[2,3],[3,4],[4,5]], [[1,2],[2,4]], [[3,6],[4,7]] and capacity 6, taking the first item of each group uses 2+1+3 = 6 and earns 3+2+6 = 11. Taking the heavier items overshoots the capacity, so the DP records 11 at the final cell and backtracks to items 0, 0, 0.",
    },
};

export default module;
