/**
 * lifecycle-consumption-savings-dp.ts - Life-Cycle Consumption and Saving.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A household lives H years, starts with wealth W, earns income y[t], and
 * consumes c[t], valuing consumption by sqrt(c). Savings carry over without
 * interest. With V[t][w] the best discounted utility from year t onward,
 *
 *   V[H][w] = sqrt(w)
 *   V[t][w] = max over c in [0, w + y[t]] of
 *             sqrt(c) + discount * V[t + 1][w + y[t] - c].
 *
 * Recording the best c per state reconstructs the optimal consumption path.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(H * W^2)
 *   Space: O(H * W)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The state being filled is YELLOW (comparing).
 *   - The next-year state it reads is BLUE (active).
 *   - The optimal consumption path is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every transition reads the already-final next year.
 *   - More initial wealth never lowers the optimal value.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Input {
    horizon?: number;
    wealth?: number;
    income?: number[];
    discount?: number;
}

function makeCells(
    matrix: number[][],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < matrix.length; row += 1) {
        const r = matrix[row];
        if (!r) continue;
        for (let col = 0; col < r.length; col += 1) {
            const value = r[col];
            if (value === undefined) continue;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: value.toFixed(2),
                value,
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
    const task = (input as Input | null) ?? {};
    const horizon = Math.max(1, Math.min(6, Math.floor(task.horizon ?? 5)));
    const wealth = Math.max(0, Math.min(8, Math.floor(task.wealth ?? 5)));
    const income = Array.from({ length: horizon }, (_, t) =>
        Math.max(0, Math.min(5, Math.floor(task.income?.[t] ?? 3))),
    );
    const discount = Math.max(0, Math.min(1, task.discount ?? 0.9));
    const maxWealth = wealth + income.reduce((a, b) => a + b, 0);
    // shortcut: zero interest and certain income, upgrade for a stochastic-income or portfolio model.

    const value: number[][] = Array.from({ length: horizon + 1 }, () =>
        new Array<number>(maxWealth + 1).fill(0),
    );
    const choice: number[][] = Array.from({ length: horizon }, () =>
        new Array<number>(maxWealth + 1).fill(0),
    );
    for (let w = 0; w <= maxWealth; w += 1) value[horizon]![w] = Math.sqrt(w);

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCells(value),
        edges: [],
        description: `Terminal year: utility sqrt(w) for each final wealth w up to ${maxWealth}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { horizon, wealth, discount },
    };
    step += 1;

    const reach: number[] = [wealth];
    for (let t = 0; t < horizon; t += 1) reach[t + 1] = (reach[t] ?? 0) + (income[t] ?? 0);

    for (let t = horizon - 1; t >= 0; t -= 1) {
        yield {
            stepNumber: step,
            entities: makeCells(value),
            edges: [],
            description: `Year ${t}: fill its row from year ${t + 1}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { t },
        };
        step += 1;

        for (let w = 0; w <= (reach[t] ?? 0); w += 1) {
            const available = w + (income[t] ?? 0);
            yield {
                stepNumber: step,
                entities: makeCells(value, new Map([[`${t},${w}`, "comparing"]])),
                edges: [],
                description: `Wealth ${w} plus income ${income[t]} gives ${available} to spend or save.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: { t, w, available },
            };
            step += 1;

            let best = Number.NEGATIVE_INFINITY;
            let bestC = 0;
            for (let c = 0; c <= available; c += 1) {
                const next = available - c;
                const candidate = Math.sqrt(c) + discount * (value[t + 1]?.[next] ?? 0);
                yield {
                    stepNumber: step,
                    entities: makeCells(
                        value,
                        new Map<string, EntityState>([
                            [`${t},${w}`, "comparing"],
                            [`${t + 1},${next}`, "active"],
                        ]),
                    ),
                    edges: [],
                    description: `Consume ${c}, save ${next}: sqrt(${c}) + ${discount} * ${(value[t + 1]?.[next] ?? 0).toFixed(2)} = ${candidate.toFixed(2)}.`,
                    codeLineNumber: 3,
                    layout: "grid",
                    meta: { t, w, c, next, candidate },
                };
                step += 1;
                if (candidate > best + 1e-12) {
                    best = candidate;
                    bestC = c;
                }
            }
            value[t]![w] = best;
            choice[t]![w] = bestC;
            yield {
                stepNumber: step,
                entities: makeCells(
                    value,
                    new Map<string, EntityState>([
                        [`${t},${w}`, "comparing"],
                        [`${t + 1},${available - bestC}`, "active"],
                    ]),
                ),
                edges: [],
                description: `Best is to consume ${bestC}, leaving ${available - bestC} for next year.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: { t, w, c: bestC, next: available - bestC },
            };
            step += 1;
            yield {
                stepNumber: step,
                entities: makeCells(value, new Map([[`${t},${w}`, "sorted"]])),
                edges: [],
                description: `V[${t}][${w}] = ${best.toFixed(2)}.`,
                codeLineNumber: 5,
                layout: "grid",
                meta: { t, w, value: best },
            };
            step += 1;
        }
    }

    const path = new Map<string, EntityState>();
    let w = wealth;
    const plan: number[] = [];
    for (let t = 0; t < horizon; t += 1) {
        const c = choice[t]?.[w] ?? 0;
        plan.push(c);
        path.set(`${t},${w}`, "sorted");
        w = w + (income[t] ?? 0) - c;
        path.set(`${t + 1},${w}`, "sorted");
        yield {
            stepNumber: step,
            entities: makeCells(value, new Map(path)),
            edges: [],
            description: `Year ${t}: consume ${c} and carry ${w} forward.`,
            codeLineNumber: 6,
            layout: "grid",
            meta: { t, c, w },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(value, new Map(path)),
        edges: [],
        description: `Optimal utility ${(value[0]?.[wealth] ?? 0).toFixed(3)} with consumption [${plan.join(", ")}].`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { answer: value[0]?.[wealth] ?? 0 },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Saving is a trade-off between enjoying resources now and having more later. The value V[t][w] summarizes everything the future can offer from wealth w at year t, so each year only chooses how much to consume today versus save for the already-solved next year.",
        invariants: [
            "V[t][w] is the maximum discounted utility from years t through H.",
            "Consumption plus saving equals wealth plus income in every state.",
            "The terminal value V[H][w] is the utility of leftover wealth.",
        ],
        correctness:
            "An optimal plan for year t consumes some feasible c and then behaves optimally from next-year wealth. The recurrence maximizes exactly over those choices, and backward induction makes next-year values final before they are read. Hence V[0][W] is the optimal lifetime utility, and the recorded choices form an optimal plan.",
        complexityRationale:
            "There are H * W states and up to W consumption choices per state, giving O(H * W^2) time. The value and choice tables take O(H * W) space.",
        uses: [
            "Life-cycle saving models in economics",
            "Teaching Bellman's principle with a wealth state",
            "Baseline for richer consumption models with interest and uncertainty",
        ],
        references: [
            "Modigliani and Brumberg, Utility analysis and the consumption function (1954)",
            "Bellman, Dynamic Programming (1957)",
        ],
        workedExample:
            "With five years, starting wealth 5, income 3 each year, and discount 0.9, the household smooths consumption: it saves in early years because the discounted marginal value of future consumption is high relative to consuming everything today.",
    },
    id: "lifecycle-consumption-savings-dp",
    name: "Life-Cycle Consumption and Saving",
    category: "dynamic-programming",
    complexity: { time: "O(H·W²)", space: "O(H·W)" },
    defaultInput: { horizon: 5, wealth: 5, income: [3, 3, 3, 3, 3], discount: 0.9 },
    visualType: "grid",
    run,
    pseudocode: [
        "set up V[H][w] <- sqrt(w) for every final wealth w",
        "work backward from the last year to the first",
        "for each reachable wealth w, resources <- w + income[t]",
        "try each consumption c from 0 to resources",
        "next wealth <- resources - c",
        "V[t][w] <- max over c of sqrt(c) + discount * V[t+1][next]; record c",
        "answer <- V[0][initial wealth] with the optimal consumption path",
    ],
};

export default module;
