/**
 * minimum-cost-for-tickets.ts – Minimum Cost to Cover Travel Days
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A set of travel days and three passes (1-day, 7-day, 30-day, each with its
 * own price) are given. A pass bought on a travel day covers that day and the
 * following span, so one pass may cover many later travel days. The DP works
 * backwards over the sorted travel days:
 *
 *   dp[i] = min(
 *     cost1  + dp[i+1],      // 1-day pass
 *     cost7  + dp[j7],       // 7-day pass, j7 = first day >= days[i] + 7
 *     cost30 + dp[j30]       // 30-day pass, j30 = first day >= days[i] + 30
 *   )
 *
 * dp[i] is the cheapest way to cover days[i..n-1] and dp[n] = 0. Only travel
 * days are states, so long gaps cost nothing and need no calendar table.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) for sorting (O(n) lookups with two moving pointers)
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The travel day being solved is YELLOW (comparing).
 *   - The states each pass would jump to are PINK (highlight).
 *   - Already solved suffixes are GREEN-grey (visited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - dp is non-increasing as i decreases (more days left can only cost more).
 *   - A pass that covers no extra day is never better than the 1-day pass
 *     unless it is cheaper, which the min handles automatically.
 *   - Ties are broken toward the shorter pass for a readable trace.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build the DP cells for one frame.
 *
 * @param dp Costs for suffixes, plus the sentinel dp[n].
 * @param days Sorted travel days.
 * @param active Index being solved.
 * @param referenced Indices read by the current transitions.
 * @returns Cell entities with index metadata (grid layout).
 */
function makeCells(
    dp: number[],
    days: number[],
    active: number,
    referenced: Set<number>,
): VisualEntity[] {
    return dp.map((value, index) => {
        let state: EntityState = "unvisited";
        if (index === active) {
            state = "comparing";
        } else if (referenced.has(index)) {
            state = "highlight";
        } else if (index > active) {
            state = "visited";
        }
        return {
            id: `cell-${index}`,
            type: "cell" as const,
            label: index < days.length ? `${days[index]}: ${value}` : `end: ${value}`,
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                row: 0,
                col: index,
                index,
                day: days[index] ?? -1,
                cost: value,
            },
        };
    });
}

/** First index whose travel day is at least `target`. */
function lowerBound(days: number[], target: number): number {
    let lo = 0;
    let hi = days.length;
    while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if ((days[mid] as number) < target) {
            lo = mid + 1;
        } else {
            hi = mid;
        }
    }
    return lo;
}

/**
 * The minimum-cost-for-tickets generator.
 *
 * @param input `{ days, costs }` – travel days and the three pass prices.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { days?: number[]; costs?: number[] } | null) ?? {};
    const rawDays = Array.isArray(task.days) ? task.days : [1, 4, 6, 7, 8, 20];
    const days = [...new Set(rawDays.map((d) => Math.floor(Number(d))).filter((d) => d >= 1))]
        .sort((a, b) => a - b)
        .slice(0, 100);
    const rawCosts = Array.isArray(task.costs) && task.costs.length >= 3 ? task.costs : [2, 7, 15];
    const costs = rawCosts.slice(0, 3).map((c, index) => {
        const value = Number(c);
        return Number.isFinite(value) ? Math.max(0, value) : ([2, 7, 15][index] as number);
    });

    const n = days.length;
    const dp = new Array<number>(n + 1).fill(0);
    let step = 0;

    const emit = (
        line: number,
        description: string,
        active: number,
        referenced: Set<number> = new Set(),
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(dp, days, active, referenced),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            days: n,
            active,
            total: dp[0] ?? 0,
            one: 0,
            seven: 0,
            thirty: 0,
            ...extra,
        },
    });

    yield emit(0, `Sort ${n} travel day(s) and set the empty suffix cost dp[${n}] = 0.`, n);

    for (let i = n - 1; i >= 0; i -= 1) {
        const day = days[i] as number;
        yield emit(1, `Solve the suffix starting at day ${day}.`, i);

        const one = (costs[0] as number) + (dp[i + 1] ?? 0);
        yield emit(2, `1-day pass: ${costs[0]} + dp[${i + 1}] = ${one}.`, i, new Set([i + 1]), {
            one,
        });

        const j7 = lowerBound(days, day + 7);
        const seven = (costs[1] as number) + (dp[j7] ?? 0);
        yield emit(
            3,
            `7-day pass covers through day ${day + 6}: ${costs[1]} + dp[${j7}] = ${seven}.`,
            i,
            new Set([j7]),
            {
                seven,
            },
        );

        const j30 = lowerBound(days, day + 30);
        const thirty = (costs[2] as number) + (dp[j30] ?? 0);
        yield emit(
            4,
            `30-day pass covers through day ${day + 29}: ${costs[2]} + dp[${j30}] = ${thirty}.`,
            i,
            new Set([j30]),
            {
                thirty,
            },
        );

        dp[i] = Math.min(one, seven, thirty);
        yield emit(
            5,
            `dp[${i}] = min(${one}, ${seven}, ${thirty}) = ${dp[i]}.`,
            i,
            new Set([i + 1, j7, j30]),
            {
                one,
                seven,
                thirty,
            },
        );

        const chosen = dp[i] === one ? "1-day" : dp[i] === seven ? "7-day" : "30-day";
        yield emit(6, `Keep the ${chosen} pass for day ${day}.`, i, new Set([i + 1, j7, j30]), {
            chosen,
        });
    }

    yield emit(7, `Answer: covering every travel day costs at least ${dp[0]}.`, 0, new Set(), {
        answer: dp[0] ?? 0,
        total: dp[0] ?? 0,
    });
}

/** The minimum-cost-for-tickets module, registered with the engine. */
const module: AlgorithmModule = {
    id: "minimum-cost-for-tickets",
    name: "Minimum Cost for Tickets",
    category: "dynamic-programming",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: { days: [1, 4, 6, 7, 8, 20], costs: [2, 7, 15] },
    visualType: "grid",
    run,
    pseudocode: [
        "sort the travel days and set dp[n] <- 0",
        "for i from n-1 down to 0",
        "one <- cost1 + dp[i+1]",
        "seven <- cost7 + dp[first index with day >= days[i] + 7]",
        "thirty <- cost30 + dp[first index with day >= days[i] + 30]",
        "dp[i] <- min(one, seven, thirty)",
        "keep the pass that attains the minimum for reconstruction",
        "answer <- dp[0], the minimum cost to cover every travel day",
    ],
    education: {
        intuition:
            "Stand on the first uncovered travel day. Whatever pass you buy there, it must cover that day, and after it expires the remaining problem is another suffix of the same list. So the cheapest plan is the cheapest pass price plus the cheapest plan for the days it leaves uncovered. Working from the last day backward evaluates every suffix once.",
        invariants: [
            "dp[i] is the minimum cost to cover days[i..n-1].",
            "dp[n] = 0 because there is nothing left to cover.",
            "j7 and j30 are the first indices the pass does not cover.",
        ],
        correctness:
            "Any valid plan for days[i..n-1] buys some pass that covers days[i]. That pass is one of the three, and the rest of the plan must cover the suffix starting after the pass expires at cost at least dp at that index. Conversely, each of the three candidates extends an optimal suffix plan, so it is a valid plan. Taking the minimum over the three covers every plan and yields the optimum; backward induction proves each dp entry.",
        complexityRationale:
            "Sorting dominates at O(n log n); the DP itself is O(n) once the lower-bound indices are found, and two moving pointers make those O(1) amortized. The table holds n+1 entries.",
        uses: [
            "Budgeting for transit or subscription passes over an irregular calendar",
            "Covering required days with fixed-duration resources",
            "The unbounded-interval-cover template used by ad and maintenance scheduling",
        ],
        references: [
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, dynamic programming",
            "Kleinberg and Tardos, Algorithm Design, Pearson",
            "Bellman, R., Dynamic Programming, Princeton University Press, 1957",
        ],
        workedExample:
            "For days 1,4,6,7,8,20 and costs 2,7,15, fill from the right. At day 20 the options are 2, 7, 15, so dp[5] = 2. At day 8 they are 2+2=4, 7+0=7, 15+0=15, so dp[4] = 4. At day 7: 2+4=6, 7, 15, so dp[3] = 6. At day 6: 8, 7, 15, so dp[2] = 7. At day 4: 2+7=9, 7+dp[5]=9, 15, so dp[1] = 9. At day 1: 2+9=11, 7+dp[4]=11, 15+0=15, so dp[0] = 11. One optimal plan is a 1-day pass on day 1, a 7-day pass on day 4 (covering 4, 6, 7, 8), and a 1-day pass on day 20: 2+7+2 = 11.",
    },
};

export default module;
