/**
 * profitable-schemes.ts - Profitable Schemes
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Choose a subset of crimes so that at most n members are needed and the
 * total profit is at least minProfit. Let dp[m][q] count schemes using m
 * members with profit capped at q:
 *
 *   dp[0][0] = 1
 *   for each crime (g, p):
 *       next[m+g][min(minProfit, q+p)] += dp[m][q]
 *
 * Capping profit at minProfit keeps the table finite, and copying dp into
 * next before updating makes each crime usable at most once. The answer is
 * the sum of dp[m][minProfit] over m = 0..n.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(crimes * n * minProfit)
 *   Space: O(n * minProfit)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows are members used, columns are profit capped at minProfit.
 *   - The source cell is PINK (highlight); the target is YELLOW (comparing).
 *   - The final column is GREEN (sorted) once the answer is read.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every crime is processed once, so no scheme uses it twice.
 *   - Profits above the target collapse into the last column.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const MOD = 1_000_000_007;

/**
 * Render the scheme table as grid cells.
 *
 * @param dp Rows are members, columns are capped profit.
 * @param states Optional "row,col" to state overrides.
 * @returns Cell entities for the grid layout.
 */
function makeCells(dp: number[][], states: Map<string, EntityState> = new Map()): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < dp.length; row += 1) {
        const line = dp[row];
        if (!line) continue;
        for (let col = 0; col < line.length; col += 1) {
            const value = line[col] ?? 0;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: String(value),
                value,
                state: states.get(`${row},${col}`) ?? (value > 0 ? "visited" : "idle"),
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        }
    }
    return cells;
}

/**
 * The profitable-schemes counter.
 *
 * @param input `{ n, minProfit, group, profit }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            n?: number;
            minProfit?: number;
            group?: number[];
            profit?: number[];
        } | null) ?? {};
    const n = Number.isInteger(task.n) && (task.n ?? 0) >= 0 ? Math.min(task.n as number, 20) : 5;
    const minProfit =
        Number.isInteger(task.minProfit) && (task.minProfit ?? 0) >= 0
            ? Math.min(task.minProfit as number, 20)
            : 3;
    const group =
        Array.isArray(task.group) && task.group.length > 0 ? task.group.slice(0, 12) : [2, 2];
    const profit =
        Array.isArray(task.profit) && task.profit.length === group.length ? task.profit : [2, 3];
    const crimes = group.map((g, index) => ({
        g: Math.max(0, Math.floor(Number(g)) || 0),
        p: Math.max(0, Math.floor(Number(profit[index] ?? 0)) || 0),
    }));
    const cols = minProfit + 1;
    let dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(cols).fill(0));
    dp[0]![0] = 1;
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(dp, new Map([["0,0", "sorted"]])),
        edges: [],
        description: `Set up dp[0][0] = 1: the empty scheme uses no members and earns no profit. Target profit is ${minProfit} with at most ${n} members.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { n, minProfit, crimes: crimes.length, rows: n + 1, cols },
    };
    step += 1;

    for (let c = 0; c < crimes.length; c += 1) {
        const { g, p } = crimes[c]!;
        yield {
            stepNumber: step,
            entities: makeCells(dp),
            edges: [],
            description: `Crime ${c}: it needs ${g} members and earns ${p} profit.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { crime: c, group: g, profit: p },
        };
        step += 1;

        const next = dp.map((row) => [...row]);
        yield {
            stepNumber: step,
            entities: makeCells(next),
            edges: [],
            description: "Copy the table into next so this crime is added at most once.",
            codeLineNumber: 2,
            layout: "grid",
            meta: { crime: c },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeCells(dp),
            edges: [],
            description: "Scan every reachable (members, profit) state of the old table.",
            codeLineNumber: 3,
            layout: "grid",
            meta: { crime: c },
        };
        step += 1;

        for (let m = 0; m + g <= n; m += 1) {
            for (let q = 0; q <= minProfit; q += 1) {
                const value = dp[m]?.[q] ?? 0;
                if (value === 0) continue;
                const targetProfit = Math.min(minProfit, q + p);
                next[m + g]![targetProfit] = ((next[m + g]?.[targetProfit] ?? 0) + value) % MOD;
                yield {
                    stepNumber: step,
                    entities: makeCells(
                        next,
                        new Map([
                            [`${m},${q}`, "highlight"],
                            [`${m + g},${targetProfit}`, "comparing"],
                        ]),
                    ),
                    edges: [],
                    description: `Take the crime: next[${m + g}][${targetProfit}] += dp[${m}][${q}] = ${value}, now ${next[m + g]?.[targetProfit]}.`,
                    codeLineNumber: 4,
                    layout: "grid",
                    meta: {
                        crime: c,
                        fromMembers: m,
                        fromProfit: q,
                        toMembers: m + g,
                        toProfit: targetProfit,
                    },
                };
                step += 1;
            }
        }

        dp = next;
        yield {
            stepNumber: step,
            entities: makeCells(dp),
            edges: [],
            description: `Finish crime ${c}: dp <- next.`,
            codeLineNumber: 5,
            layout: "grid",
            meta: { crime: c },
        };
        step += 1;
    }

    let answer = 0;
    for (let m = 0; m <= n; m += 1) {
        answer = (answer + (dp[m]?.[minProfit] ?? 0)) % MOD;
    }
    const finalStates = new Map<string, EntityState>();
    for (let m = 0; m <= n; m += 1) finalStates.set(`${m},${minProfit}`, "sorted");
    yield {
        stepNumber: step,
        entities: makeCells(dp, finalStates),
        edges: [],
        description: `Done: ${answer} schemes reach at least ${minProfit} profit with at most ${n} members.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { n, minProfit, answer },
    };
}

/** The profitable-schemes module, registered with the engine. */
const module: AlgorithmModule = {
    id: "profitable-schemes",
    name: "Profitable Schemes",
    category: "dynamic-programming",
    complexity: { time: "O(crimes * n * minProfit)", space: "O(n * minProfit)" },
    defaultInput: { n: 5, minProfit: 3, group: [2, 2], profit: [2, 3] },
    visualType: "grid",
    run,
    pseudocode: [
        "set up dp[0][0] <- 1: one empty scheme",
        "for each crime with group g and profit p",
        "next <- copy of dp: each crime may be used at most once",
        "for members m and capped profit q with dp[m][q] > 0",
        "next[m+g][min(minProfit, q+p)] <- next[m+g][min(minProfit, q+p)] + dp[m][q]",
        "dp <- next; answer <- sum of dp[m][minProfit] for m = 0..n",
    ],
    education: {
        intuition:
            "This is a knapsack where the weight is members and the value is profit, but only the threshold matters. Once a scheme reaches minProfit, extra profit is irrelevant, so all of it is stored in the last column and the table stays small.",
        invariants: [
            "dp[m][q] counts schemes over the crimes processed so far using exactly m members.",
            "q is the true profit up to minProfit, and minProfit means at least minProfit.",
            "Updating next instead of dp keeps each crime out of its own transition.",
        ],
        correctness:
            "Processing crimes one at a time, every scheme either excludes the current crime, which next inherits from dp, or includes it, which moves a state (m, q) to (m+g, min(minProfit, q+p)). Because the source is the old table, the crime is never added twice. Induction over the crimes shows next describes all schemes of the processed prefix, and summing the last column over members counts exactly those meeting the target.",
        complexityRationale:
            "For each crime the code scans (n+1)(minProfit+1) states with constant work, so the time is O(crimes * n * minProfit). Two tables of that size are kept, which is O(n * minProfit) space.",
        uses: [
            "Budgeted selection with a minimum payoff",
            "Resource allocation with a threshold objective",
            "A two-dimensional knapsack with a capped value dimension",
        ],
        references: [
            "LeetCode problem 879, Profitable Schemes",
            "Cormen et al., Introduction to Algorithms, knapsack dynamic programming",
        ],
        workedExample:
            "With n = 5, minProfit = 3, and crimes (2 members, 2 profit) and (2 members, 3 profit), the valid schemes are the second crime alone and both crimes together, so the answer is 2.",
    },
};

export default module;
