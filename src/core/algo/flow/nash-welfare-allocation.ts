/**
 * nash-welfare-allocation.ts - Maximum Nash Welfare Allocation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Allocate a set of indivisible items among agents so that the product of the
 * agents' total utilities is as large as possible. This product objective,
 * called the Nash welfare, balances efficiency with fairness: it refuses an
 * allocation that gives one agent nothing whenever a positive-product
 * allocation exists.
 *
 * The search is a depth-first branch and bound over items. A greedy allocation
 * seeds the incumbent, and each partial assignment is bounded optimistically
 * with the sum of per-item marginal log gains. Because the logarithm is
 * concave, those gains can only shrink as sums grow, so the bound is valid and
 * a branch whose bound cannot beat the incumbent is pruned.
 *
 * Ties are broken by the lexicographically smallest assignment vector, which
 * keeps the output deterministic.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^m) worst case for n agents and m items, much less after pruning
 *   Space: O(n + m) for the recursion and current sums
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each agent is a cell labeled with its running utility sum.
 *   - The item being placed is highlighted; the agent that just received it is
 *     `sorted`, and the rest are `unvisited`.
 *   - Frames also report the optimistic bound and the incumbent product.
 */

import type { AlgorithmModule, MetaValue, VisualEntity, VisualFrame } from "@/types";

type Agent = { name: string };
type Item = { name: string };

const EPSILON = 1e-12;

function lexLess(left: number[], right: number[]): boolean {
    for (let i = 0; i < left.length; i += 1) {
        const a = left[i] ?? 0;
        const b = right[i] ?? 0;
        if (a !== b) return a < b;
    }
    return false;
}

function product(values: number[]): number {
    return values.reduce((result, value) => result * value, 1);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            agents?: Agent[];
            items?: Item[];
            utilities?: number[][];
        } | null) ?? {};
    const agents = task.agents ?? [{ name: "A" }, { name: "B" }, { name: "C" }];
    const items = task.items ?? [{ name: "i0" }, { name: "i1" }, { name: "i2" }, { name: "i3" }];
    const utilities: number[][] = task.utilities ?? [
        [5, 3, 2, 1],
        [2, 4, 1, 3],
        [1, 2, 3, 4],
    ];
    const n = agents.length;
    const m = items.length;

    const sums = new Array<number>(n).fill(0);
    const assignment = new Array<number>(m).fill(-1);
    let bestAssignment: number[] = [];
    let bestValue = -1;
    let bestSums: number[] = new Array<number>(n).fill(0);
    let step = 0;

    const utility = (agent: number, item: number): number => utilities[agent]?.[item] ?? 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, MetaValue> = {},
        currentItem = -1,
        activeAgent = -1,
    ): VisualFrame => {
        const entities: VisualEntity[] = agents.map((agent, index) => ({
            id: `agent-${index}`,
            type: "cell",
            label: `${agent.name}:${sums[index] ?? 0}`,
            value: sums[index] ?? 0,
            state: index === activeAgent ? "sorted" : "unvisited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { kind: "agent", index, sum: sums[index] ?? 0 },
        }));
        if (currentItem >= 0) {
            entities.push({
                id: `item-${currentItem}`,
                type: "character",
                label: items[currentItem]?.name ?? `i${currentItem}`,
                value: currentItem,
                state: "comparing",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { kind: "item", index: currentItem },
            });
        }
        const snapshot = {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid" as const,
            meta: {
                sums: [...sums],
                assignment: [...assignment],
                bestValue,
                bestAssignment: [...bestAssignment],
                bestSums: [...bestSums],
                ...extra,
            },
        };
        step += 1;
        return snapshot;
    };

    yield frame(
        `Allocate ${m} items among ${n} agents to maximize the product of utility sums.`,
        0,
    );

    // Greedy incumbent: give each item to the agent with the largest marginal
    // gain, which gives the branch and bound a strong starting bound.
    const greedy = new Array<number>(n).fill(0);
    const greedyAssignment = new Array<number>(m).fill(0);
    for (let item = 0; item < m; item += 1) {
        let bestAgent = 0;
        let bestGain = -1;
        for (let agent = 0; agent < n; agent += 1) {
            const before = greedy[agent] ?? 0;
            const after = before + utility(agent, item);
            const gain = after / Math.max(before, 1);
            if (gain > bestGain) {
                bestGain = gain;
                bestAgent = agent;
            }
        }
        greedyAssignment[item] = bestAgent;
        greedy[bestAgent] = (greedy[bestAgent] ?? 0) + utility(bestAgent, item);
    }
    const greedyValue = product(greedy);
    if (greedyValue > bestValue) {
        bestValue = greedyValue;
        bestAssignment = [...greedyAssignment];
        bestSums = [...greedy];
    }
    for (let agent = 0; agent < n; agent += 1) {
        sums[agent] = greedy[agent] ?? 0;
    }
    yield frame(
        `Greedy seed: ${greedyAssignment.map((agent) => agents[agent]?.name ?? agent).join(", ")} with product ${greedyValue}.`,
        1,
        {},
        -1,
        -1,
    );
    for (let agent = 0; agent < n; agent += 1) {
        sums[agent] = 0;
    }

    const bound = (item: number): number => {
        let logSum = 0;
        for (let agent = 0; agent < n; agent += 1) {
            const value = sums[agent] ?? 0;
            if (value > 0) {
                logSum += Math.log(value);
            }
        }
        let optimistic = logSum;
        for (let j = item; j < m; j += 1) {
            let bestGain = 0;
            for (let agent = 0; agent < n; agent += 1) {
                const before = sums[agent] ?? 0;
                const after = before + utility(agent, j);
                const gain =
                    before > 0
                        ? Math.log(after) - Math.log(before)
                        : after > 0
                          ? Number.POSITIVE_INFINITY
                          : 0;
                if (gain > bestGain) bestGain = gain;
            }
            optimistic += bestGain;
        }
        return optimistic;
    };

    const search = function* (item: number): Generator<VisualFrame, void, unknown> {
        if (item === m) {
            const value = product(sums);
            const isBetter =
                value > bestValue || (value === bestValue && lexLess(assignment, bestAssignment));
            if (isBetter) {
                bestValue = value;
                bestAssignment = [...assignment];
                bestSums = [...sums];
            }
            yield frame(
                `Complete allocation ${assignment.map((agent) => agents[agent]?.name ?? agent).join(",")} has product ${value}${isBetter ? " - new incumbent" : ""}.`,
                2,
                { leafValue: value },
            );
            return;
        }

        const optimistic = bound(item);
        yield frame(
            `Bound for the remaining items is ${optimistic === Number.POSITIVE_INFINITY ? "infinity" : optimistic.toFixed(4)}; incumbent ${bestValue}.`,
            3,
            { bound: optimistic === Number.POSITIVE_INFINITY ? "infinity" : optimistic },
            item,
        );

        const incumbentLog = bestValue > 0 ? Math.log(bestValue) : Number.NEGATIVE_INFINITY;
        if (optimistic <= incumbentLog + EPSILON) {
            yield frame(
                `Prune: the optimistic bound cannot beat the incumbent ${bestValue}.`,
                4,
                { bound: optimistic === Number.POSITIVE_INFINITY ? "infinity" : optimistic },
                item,
            );
            return;
        }

        for (let agent = 0; agent < n; agent += 1) {
            assignment[item] = agent;
            sums[agent] = (sums[agent] ?? 0) + utility(agent, item);
            yield frame(
                `Assign ${items[item]?.name ?? item} to ${agents[agent]?.name ?? agent}; sums are [${sums.join(", ")}].`,
                5,
                {},
                item,
                agent,
            );
            yield* search(item + 1);
            sums[agent] = (sums[agent] ?? 0) - utility(agent, item);
            assignment[item] = -1;
        }
    };

    yield* search(0);

    yield frame(`Every branch is exhausted; undo the remaining assignments.`, 6);
    yield frame(
        `Done: maximum Nash welfare ${bestValue} with assignment ${bestAssignment.map((agent) => agents[agent]?.name ?? agent).join(", ")} and sums [${bestSums.join(", ")}].`,
        7,
    );
}

/** The Maximum Nash Welfare module, registered with the engine. */
const module: AlgorithmModule = {
    id: "nash-welfare-allocation",
    name: "Maximum Nash Welfare Allocation",
    category: "flow",
    complexity: { time: "O(n^m) worst case", space: "O(n + m)" },
    defaultInput: {
        agents: [{ name: "A" }, { name: "B" }, { name: "C" }],
        items: [{ name: "i0" }, { name: "i1" }, { name: "i2" }, { name: "i3" }],
        utilities: [
            [5, 3, 2, 1],
            [2, 4, 1, 3],
            [1, 2, 3, 4],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read agents, items, and utilities; start with empty sums",
        "seed the incumbent with a greedy allocation",
        "if every item is assigned, score the product and keep the best",
        "bound the remaining welfare from the current sums",
        "prune when the bound cannot beat the incumbent",
        "assign the next item to each agent in turn and recurse",
        "undo the assignment when the branch is exhausted",
        "done: return the allocation with maximum Nash welfare",
    ],
    education: {
        intuition:
            "The Nash welfare is the product of what everyone receives. Maximizing it rewards raising the weakest agent's share: moving an item from a rich agent to a poor one usually multiplies the total by more. The exact search tries every assignment but cuts a branch as soon as even an optimistic estimate cannot beat the best allocation found so far.",
        invariants: [
            "Every item is assigned to exactly one agent on any complete branch.",
            "The optimistic bound is never below the best completion of the current partial assignment.",
            "The incumbent is always a feasible complete allocation.",
        ],
        correctness:
            "The bound is valid because log is concave: the marginal gain of an item computed at the current sums is at least the gain after other items have raised those sums, so summing the per-item maxima overestimates the best product reachable below the node. Pruning therefore removes only branches that cannot improve the incumbent. Exhausting the remaining branches leaves the true maximum, and the lexicographic tie-break makes the answer unique.",
        complexityRationale:
            "A complete search visits at most n^m leaves for n agents and m items, with O(n) work per node, so the worst case is O(n^m). The recursion stores one assignment per item and one sum per agent, which is O(n + m) space; pruning usually removes most of the tree.",
        uses: [
            "Fair allocation of indivisible goods such as courses or tasks",
            "Resource assignment where balance across agents matters",
            "Benchmarking heuristics against an exact fairness optimum",
        ],
        references: [
            "Nash, The Bargaining Problem, Econometrica 1950",
            "Caragiannis, Kurokawa, Moulin, Procaccia, Shah, and Wang, The Unreasonable Fairness of Maximum Nash Welfare, ACM TEAC 2019",
            "Nguyen, Nguyen, Rothe, and Steeples, Nash Welfare Allocation for Indivisible Goods, IJCAI 2016",
        ],
        workedExample:
            "With three agents and four items, the greedy seed might give i0 to A, i1 to B, i2 to C, and i3 to C, for sums 5, 4, 7 and product 140. The branch and bound then tries moving i3 to B: sums 5, 7, 3 give product 105, which loses, while giving i2 to B instead gives 5, 5, 4 and product 100. The incumbent 140 survives, and the final assignment is the maximum.",
    },
};

export default module;
