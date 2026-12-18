/**
 * colonel-blotto.ts - Colonel Blotto Best Response
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Two colonels split troops across battlefields. On each battlefield the side
 * with more troops wins its value, an equal split ties, and the loser gets
 * nothing. Given the enemy allocation and a fixed troop budget, the best
 * response allocates our troops to maximize the weighted number of fields won.
 * A dynamic program over fields and remaining troops finds the optimum, and a
 * stored choice per state reconstructs the allocation.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(fields * troops^2)
 *   Space: O(fields * troops) for the table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Two bars per battlefield: the enemy allocation and ours.
 *   - A won field is green, a lost field red, a tie yellow.
 *   - The final frame reports the optimal allocation and its payoff.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Task {
    troops?: number;
    enemy?: number[];
    values?: number[];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const enemy =
        Array.isArray(task.enemy) && task.enemy.length > 0
            ? task.enemy.map((v) => Math.max(0, Math.floor(Number(v) || 0)))
            : [3, 2, 5];
    const n = enemy.length;
    const values = Array.from({ length: n }, (_, i) => {
        const supplied = task.values?.[i];
        return Number.isFinite(supplied) && Number(supplied) > 0 ? Number(supplied) : i + 1;
    });
    const total = Math.max(1, Math.min(30, Math.floor(Number(task.troops ?? 10)) || 10));

    const dp: number[][] = Array.from({ length: n + 1 }, () =>
        new Array<number>(total + 1).fill(-Infinity),
    );
    dp[n]![0] = 0;
    const choice: number[][] = Array.from({ length: n }, () =>
        new Array<number>(total + 1).fill(0),
    );

    for (let i = n - 1; i >= 0; i -= 1) {
        for (let t = 0; t <= total; t += 1) {
            let best = -Infinity;
            let bestA = 0;
            for (let a = 0; a <= t; a += 1) {
                const score = (values[i] ?? 1) * Math.sign(a - (enemy[i] ?? 0));
                const candidate = score + (dp[i + 1]?.[t - a] ?? 0);
                if (candidate > best) {
                    best = candidate;
                    bestA = a;
                }
            }
            dp[i]![t] = best;
            choice[i]![t] = bestA;
        }
    }

    const allocation = new Array<number>(n).fill(0);
    let remaining = total;
    for (let i = 0; i < n; i += 1) {
        const a = choice[i]?.[remaining] ?? 0;
        allocation[i] = a;
        remaining -= a;
    }
    const payoff = dp[0]?.[total] ?? 0;

    const current = new Array<number>(n).fill(0);
    const entities = (field: number): VisualEntity[] => {
        const result: VisualEntity[] = [];
        for (let i = 0; i < n; i += 1) {
            const mine = current[i] ?? 0;
            const theirs = enemy[i] ?? 0;
            let state: EntityState = i === field ? "comparing" : "idle";
            if (mine > 0 || i < field) {
                state = mine > theirs ? "sorted" : mine < theirs ? "error" : "highlight";
            }
            result.push({
                id: `enemy-${i}`,
                type: "bar" as const,
                label: `E${i}:${theirs}`,
                value: theirs,
                state: i === field ? "comparing" : "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { field: i, side: "enemy" },
            });
            result.push({
                id: `ours-${i}`,
                type: "bar" as const,
                label: `A${i}:${mine}`,
                value: mine,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { field: i, side: "ours", enemy: theirs },
            });
        }
        return result;
    };

    const meta = (extra: Record<string, number | number[][]> = {}) => ({
        dp: dp.map((row) => row.map((value) => (Number.isFinite(value) ? value : 0))),
        choice: choice.map((row) => [...row]),
        allocation: [...allocation],
        payoff,
        enemy: [...enemy],
        values: [...values],
        troops: total,
        ...extra,
    });

    let step = 0;
    yield {
        stepNumber: step,
        entities: entities(-1),
        edges: [],
        description: `${total} troops against enemy [${enemy.join(", ")}] on ${n} battlefield(s) worth [${values.join(", ")}].`,
        codeLineNumber: 0,
        layout: "array",
        meta: meta(),
    };
    step += 1;

    for (let i = n - 1; i >= 0; i -= 1) {
        yield {
            stepNumber: step,
            entities: entities(i),
            edges: [],
            description: `Field ${i} (value ${values[i]}): solving for every remaining troop count.`,
            codeLineNumber: 1,
            layout: "array",
            meta: meta({ field: i }),
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: entities(i),
            edges: [],
            description: `Field ${i}: best payoff for t = 0 to ${total} troops using later fields.`,
            codeLineNumber: 2,
            layout: "array",
            meta: meta({ field: i }),
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: entities(i),
            edges: [],
            description: `Field ${i}: each candidate a is scored as win, tie, or loss against ${enemy[i]}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: meta({ field: i }),
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: entities(i),
            edges: [],
            description: `Field ${i}: the score is added to the best payoff of the remaining fields.`,
            codeLineNumber: 4,
            layout: "array",
            meta: meta({ field: i }),
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: entities(i),
            edges: [],
            description: `Field ${i}: recorded the best split for each troop count.`,
            codeLineNumber: 5,
            layout: "array",
            meta: meta({ field: i }),
        };
        step += 1;
    }

    for (let i = 0; i < n; i += 1) {
        current[i] = allocation[i] ?? 0;
        const outcome =
            (allocation[i] ?? 0) > (enemy[i] ?? 0)
                ? "wins"
                : (allocation[i] ?? 0) < (enemy[i] ?? 0)
                  ? "loses"
                  : "ties";
        yield {
            stepNumber: step,
            entities: entities(i),
            edges: [],
            description: `Reconstructing: assign ${allocation[i]} troop(s) to field ${i}, which ${outcome} against ${enemy[i]}.`,
            codeLineNumber: 6,
            layout: "array",
            meta: meta({ field: i, allocated: i + 1 }),
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: entities(-1),
        edges: [],
        description: `Done: allocation [${allocation.join(", ")}] achieves payoff ${payoff}.`,
        codeLineNumber: 7,
        layout: "array",
        meta: meta(),
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Spreading troops evenly is often wasteful. If the enemy has committed three troops to a field worth one, sending four there wins it but so does any larger number, while the surplus could win another field. The best response trades off the value of each field against how many troops are needed to beat the enemy there, which is exactly a resource-allocation problem solved by dynamic programming.",
        invariants: [
            "The allocation uses exactly the troop budget.",
            "Each battlefield is decided by comparing our troops with the enemy's.",
            "The stored choice for a state is the split that maximized the table entry.",
        ],
        correctness:
            "Define the table entry as the best total payoff obtainable on fields from i onward with t troops. The last field has no remainder, giving the base case. For field i the recurrence tries every split a for the current field and adds the already optimal payoff of the remaining fields with t minus a troops, so by induction every entry is optimal. Reconstructing follows the stored argmax from the full budget, so the produced allocation attains the table's optimum.",
        complexityRationale:
            "There are n fields and up to T troops per state, and each state tries up to T splits, so the table takes O(n T^2) work. It stores one value and one choice per state, giving O(n T) space.",
        uses: [
            "Resource allocation and security games",
            "Teaching zero-sum games with multiple battlefields",
            "Budget planning where each target has a different value",
        ],
        references: [
            "Borel, La theorie du jeu et les equations integrales, 1921",
            "Wikipedia, Colonel Blotto game",
        ],
        workedExample:
            "With ten troops, enemy [3, 2, 5], and values [1, 2, 3], beating field 2 costs six troops for a value of 3, beating field 1 costs three for a value of 2, and field 0 costs four for a value of 1. The dynamic program prefers the two cheap fields, allocating six and three and accepting one loss.",
    },
    id: "colonel-blotto",
    name: "Colonel Blotto Best Response",
    category: "game",
    complexity: { time: "O(fields * troops^2)", space: "O(fields * troops)" },
    defaultInput: { troops: 10, enemy: [3, 2, 5], values: [1, 2, 3] },
    visualType: "array",
    run,
    pseudocode: [
        "read the battlefields, values, enemy allocation, and our troop count",
        "for each battlefield from last to first",
        "for each remaining troop count compute the best payoff",
        "try assigning a troops here and score win, tie, or loss",
        "add the best payoff of the remaining battlefields",
        "remember the assignment that maximizes the total",
        "reconstruct the chosen allocation from the stored choices",
        "done: report the allocation and the achieved payoff",
    ],
};

export default module;
