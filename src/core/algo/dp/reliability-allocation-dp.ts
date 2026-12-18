/**
 * reliability-allocation-dp.ts - Redundancy Allocation by Dynamic Programming
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A series system is only as reliable as its weakest subsystem, so engineers
 * add parallel redundant units. Subsystem i with x units and base reliability
 * p_i works when at least one unit works:
 *
 *   r_i(x) = 1 - (1 - p_i)^x.
 *
 * With a budget of B units to split among m subsystems, maximize the product
 * of the subsystem reliabilities. The staged recurrence is
 *
 *   dp[i][b] = max over x = 0..b of dp[i-1][b-x] * r_i(x),
 *
 * with dp[0][b] = 1 for every budget b.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m * B^2)
 *   Space: O(m * B)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows are DP stages: row i holds the best reliability for i subsystems.
 *   - Columns are budgets from 0 to B.
 *   - The transition being evaluated is comparing, and a new best is green.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Reliability never decreases when a subsystem receives more units.
 *   - The product is at most 1 and at least 0.
 *   - With one subsystem the optimum spends the whole budget there.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

function makeCells(matrix: string[][], states: Map<string, EntityState>): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < matrix.length; row += 1) {
        const values = matrix[row];
        if (!values) {
            continue;
        }
        for (let col = 0; col < values.length; col += 1) {
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: values[col] ?? "",
                value: values[col] ?? "",
                state: states.get(`${row},${col}`) ?? "idle",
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

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { budget?: number; baseReliabilities?: number[] } | null) ?? {};
    const budget = Math.max(0, Math.min(8, Math.floor(task.budget ?? 4)));
    const base = (Array.isArray(task.baseReliabilities) ? task.baseReliabilities : [0.6, 0.7, 0.8])
        .slice(0, 20)
        .map((v) => {
            const value = Number(v);
            return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
        });
    const m = base.length;

    const reliability = (p: number, x: number): number => (x <= 0 ? 0 : 1 - Math.pow(1 - p, x));

    const dp: number[][] = Array.from({ length: m + 1 }, () =>
        new Array<number>(budget + 1).fill(0),
    );
    const parent: number[][] = Array.from({ length: m + 1 }, () =>
        new Array<number>(budget + 1).fill(-1),
    );
    for (let b = 0; b <= budget; b += 1) {
        dp[0]![b] = 1;
    }

    const display: string[][] = Array.from({ length: m + 1 }, () =>
        new Array<string>(budget + 1).fill("."),
    );
    display[0] = new Array<string>(budget + 1).fill("1.000");

    let step = 0;
    const frame = (
        line: number,
        states: Map<string, EntityState>,
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(display, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta,
    });

    yield frame(0, new Map(), `Redundancy allocation for ${m} subsystem(s) and budget ${budget}.`);

    const firstRow = new Map<string, EntityState>();
    for (let b = 0; b <= budget; b += 1) {
        firstRow.set(`0,${b}`, "sorted");
    }
    yield frame(1, firstRow, "Base row: zero subsystems are perfectly reliable for every budget.", {
        dp: [...dp[0]!],
    });

    for (let i = 1; i <= m; i += 1) {
        const p = base[i - 1] ?? 0;
        yield frame(2, new Map(), `Subsystem ${i} with base reliability ${p}.`, { subsystem: i });
        for (let b = 0; b <= budget; b += 1) {
            const focus = new Map<string, EntityState>([[`${i},${b}`, "comparing"]]);
            yield frame(3, focus, `Budget ${b} across the first ${i} subsystem(s).`, {
                subsystem: i,
                budget: b,
            });
            for (let x = 0; x <= b; x += 1) {
                const states = new Map<string, EntityState>([
                    [`${i},${b}`, "comparing"],
                    [`${i - 1},${b - x}`, "active"],
                ]);
                yield frame(4, states, `Give ${x} unit(s) to subsystem ${i}.`, {
                    subsystem: i,
                    budget: b,
                    units: x,
                });
                const candidate = (dp[i - 1]?.[b - x] ?? 0) * reliability(p, x);
                yield frame(5, states, `Candidate reliability ${candidate.toFixed(4)}.`, {
                    candidate: Number(candidate.toFixed(8)),
                });
                if (candidate > (dp[i]?.[b] ?? 0)) {
                    dp[i]![b] = candidate;
                    parent[i]![b] = x;
                    display[i]![b] = candidate.toFixed(3);
                    const improved = new Map<string, EntityState>([
                        [`${i},${b}`, "sorted"],
                        [`${i - 1},${b - x}`, "active"],
                    ]);
                    yield frame(
                        6,
                        improved,
                        `New best for (${i}, ${b}) is ${candidate.toFixed(4)}.`,
                        {
                            best: Number(candidate.toFixed(8)),
                        },
                    );
                }
            }
        }
    }

    const allocation = new Array<number>(m).fill(0);
    let remaining = budget;
    for (let i = m; i >= 1; i -= 1) {
        const units = parent[i]?.[remaining] ?? 0;
        allocation[i - 1] = units;
        remaining -= units;
        const states = new Map<string, EntityState>([[`${i},${remaining + units}`, "sorted"]]);
        yield frame(7, states, `Subsystem ${i} receives ${units} unit(s).`, {
            allocation: [...allocation],
        });
    }

    const finalStates = new Map<string, EntityState>();
    for (let b = 0; b <= budget; b += 1) {
        finalStates.set(`${m},${b}`, "sorted");
    }
    yield frame(8, finalStates, `Maximum reliability ${(dp[m]?.[budget] ?? 0).toFixed(4)}.`, {
        bestReliability: Number((dp[m]?.[budget] ?? 0).toFixed(8)),
        allocation: [...allocation],
    });
}

const module: AlgorithmModule = {
    id: "reliability-allocation-dp",
    name: "Redundancy Allocation DP",
    category: "dynamic-programming",
    complexity: { time: "O(m * B^2)", space: "O(m * B)" },
    defaultInput: { budget: 4, baseReliabilities: [0.6, 0.7, 0.8] },
    visualType: "grid",
    run,
    pseudocode: [
        "set up the table dp over subsystems and budgets",
        "base dp[0][b] <- 1 for every budget b (no subsystems)",
        "for each subsystem i",
        "  for each budget b from 0 to B",
        "    for each number of units x from 0 to b",
        "      candidate <- dp[i-1][b-x] * (1 - (1 - p_i)^x)",
        "      if candidate > dp[i][b]: dp[i][b] <- candidate and parent <- x",
        "recover the unit allocation from the parent table",
        "report the maximum reliability dp[m][B]",
    ],
    education: {
        intuition:
            "Splitting a budget among subsystems is a sequence of decisions, one subsystem at a time. If the first i-1 subsystems already use b-x units optimally, the last subsystem only needs to choose x. Storing the best value for every prefix and budget avoids re-solving the same subproblem.",
        invariants: [
            "dp[i][b] is the best product reliability for i subsystems using at most b units.",
            "dp[0][b] is 1 because an empty product is 1.",
            "The parent table records the number of units given to subsystem i at budget b.",
        ],
        correctness:
            "Any allocation of b units to i subsystems gives x units to subsystem i and b-x to the first i-1. By induction the first part is at most dp[i-1][b-x], so the allocation's product is at most the candidate. Taking the maximum over x covers every allocation, so dp[i][b] is optimal.",
        complexityRationale:
            "There are m * B states, and each tries up to B values of x, giving O(m B^2) time. Storing two rows plus the parent table costs O(m B) space, and the displayed grid is the same size.",
        uses: [
            "Reliability engineering of redundant systems",
            "Budget allocation across independent projects with multiplicative returns",
            "Teaching staged dynamic programming with a resource constraint",
        ],
        references: [
            "Bellman, Dynamic Programming, Princeton University Press 1957",
            "Kuo and Zuo, Optimal Reliability Modeling, Wiley 2003",
        ],
        workedExample:
            "With two subsystems of base reliabilities 0.5 and 0.5 and two units, giving both units to one subsystem yields 0.75, while splitting one unit each yields 0.5 * 0.5 = 0.25. The DP picks 0.75, which shows that concentrating redundancy can beat sharing it.",
    },
};

export default module;
