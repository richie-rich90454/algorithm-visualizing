/**
 * kyle-lambda.ts - Kyle's Model of Informed Trading
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An informed trader knows the asset value v, drawn from N(p0, Sigma0), and
 * submits an order x. Noise traders add u ~ N(0, sigma_u^2) and the competitive
 * market maker sees only the total y = x + u, setting the price p = p0 + lambda
 * y. The informed trader best-responds with x = beta (v - p0), and the
 * equilibrium solves the two equations
 *
 *   beta   = sigma_u / sqrt(Sigma0)
 *   lambda = sqrt(Sigma0) / (2 sigma_u)
 *
 * so the market depth 1/lambda shrinks as information becomes more valuable,
 * and lambda·beta = 1/2: half of the informed trader's edge is given away.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n scenarios
 *   Space: O(n) for the orders, prices, and profits
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid row per scenario, columns v, u, x, y, and p.
 *   - The current scenario row is YELLOW (comparing); completed rows are GREEN.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    priorMean?: unknown;
    priorVar?: unknown;
    noiseVar?: unknown;
    values?: unknown;
    noise?: unknown;
}

const DEFAULT_PRIOR_MEAN = 100;
const DEFAULT_PRIOR_VAR = 10;
const DEFAULT_NOISE_VAR = 4;
const DEFAULT_VALUES = [102, 98, 105, 95, 101, 99];
const DEFAULT_NOISE = [0.5, -1, 2, -0.5, 1, -2];

function normalize(input: unknown): { p0: number; priorVar: number; noiseVar: number; values: number[]; noise: number[] } {
    const task = (input as Task | null) ?? {};
    const p0 = Number.isFinite(Number(task.priorMean)) ? Number(task.priorMean) : DEFAULT_PRIOR_MEAN;
    const priorVar = Number.isFinite(Number(task.priorVar)) && Number(task.priorVar) > 0 ? Number(task.priorVar) : DEFAULT_PRIOR_VAR;
    const noiseVar = Number.isFinite(Number(task.noiseVar)) && Number(task.noiseVar) > 0 ? Number(task.noiseVar) : DEFAULT_NOISE_VAR;
    const values = Array.isArray(task.values)
        ? (task.values as unknown[]).map(Number).filter((value) => Number.isFinite(value)).slice(0, 10)
        : [...DEFAULT_VALUES];
    const noise = Array.isArray(task.noise)
        ? (task.noise as unknown[]).map(Number).filter((value) => Number.isFinite(value)).slice(0, 10)
        : [...DEFAULT_NOISE];
    return {
        p0,
        priorVar,
        noiseVar,
        values: values.length > 0 ? values : [...DEFAULT_VALUES],
        noise: noise.length === (values.length > 0 ? values.length : DEFAULT_VALUES.length) ? noise : [...DEFAULT_NOISE],
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { p0, priorVar, noiseVar, values, noise } = normalize(input);
    const sigma0 = Math.sqrt(priorVar);
    const sigmaU = Math.sqrt(noiseVar);
    const n = values.length;
    const beta = sigmaU / sigma0;
    const lambda = sigma0 / (2 * sigmaU);
    const orders = new Array<number>(n).fill(0);
    const totals = new Array<number>(n).fill(0);
    const prices = new Array<number>(n).fill(0);
    const profits = new Array<number>(n).fill(0);
    let current = -1;
    let step = 0;

    const frame = (description: string, line: number, extra: Record<string, MetaValue> = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let row = 0; row < n; row += 1) {
            const cells = [values[row] ?? 0, noise[row] ?? 0, orders[row] ?? 0, totals[row] ?? 0, prices[row] ?? 0];
            for (let col = 0; col < cells.length; col += 1) {
                const done = row < current || (row === current && col < 4);
                const state: EntityState = row === current ? (col === 4 ? "active" : "comparing") : done ? "sorted" : "idle";
                entities.push({
                    id: `scenario-${row}-${col}`,
                    type: "cell",
                    label: ["v", "u", "x", "y", "p"][col] + ":" + cells[col]!.toFixed(2),
                    value: cells[col]!,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col, field: ["value", "noise", "order", "total", "price"][col] ?? "value" },
                });
            }
        }
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                p0,
                priorVar,
                noiseVar,
                beta,
                lambda,
                orders: [...orders],
                totals: [...totals],
                prices: [...prices],
                profits: [...profits],
                averageProfit: profits.reduce((sum, value) => sum + value, 0) / (n || 1),
                ...extra,
            },
        };
    };

    yield frame(`Read prior mean ${p0}, prior variance ${priorVar}, noise variance ${noiseVar}, and ${n} scenario(s).`, 0);

    yield frame(`beta = sigma_u / sqrt(Sigma0) = ${sigmaU.toFixed(4)} / ${sigma0.toFixed(4)} = ${beta.toFixed(6)}.`, 1);
    yield frame(`lambda = sqrt(Sigma0) / (2 sigma_u) = ${sigma0.toFixed(4)} / ${(2 * sigmaU).toFixed(4)} = ${lambda.toFixed(6)}.`, 2);

    for (let i = 0; i < n; i += 1) {
        current = i;
        const value = values[i]!;
        const shock = noise[i]!;
        yield frame(`Scenario ${i + 1}: value ${value} and noise order ${shock}.`, 3);

        orders[i] = beta * (value - p0);
        yield frame(`x = beta·(v - p0) = ${beta.toFixed(4)}·(${value} - ${p0}) = ${orders[i]!.toFixed(4)}.`, 4);

        totals[i] = orders[i]! + shock;
        yield frame(`y = x + u = ${orders[i]!.toFixed(4)} + ${shock} = ${totals[i]!.toFixed(4)}.`, 5);

        prices[i] = p0 + lambda * totals[i]!;
        yield frame(`p = p0 + lambda·y = ${p0} + ${lambda.toFixed(4)}·${totals[i]!.toFixed(4)} = ${prices[i]!.toFixed(4)}.`, 6);

        profits[i] = (value - prices[i]!) * orders[i]!;
        yield frame(`profit = (v - p)·x = (${value} - ${prices[i]!.toFixed(4)})·${orders[i]!.toFixed(4)} = ${profits[i]!.toFixed(4)}.`, 7);
    }
    current = -1;

    const average = profits.reduce((sum, value) => sum + value, 0) / n;
    yield frame(`Done: lambda = ${lambda.toFixed(6)}, beta = ${beta.toFixed(6)}, average informed profit = ${average.toFixed(4)}.`, 8);
}

const module: AlgorithmModule = {
    id: "kyle-lambda",
    name: "Kyle's Lambda (Informed Trading)",
    category: "computational-finance",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: {
        priorMean: DEFAULT_PRIOR_MEAN,
        priorVar: DEFAULT_PRIOR_VAR,
        noiseVar: DEFAULT_NOISE_VAR,
        values: [...DEFAULT_VALUES],
        noise: [...DEFAULT_NOISE],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read p0, Sigma0, sigma_u^2, and the scenario values and noise orders",
        "beta <- sigma_u / sqrt(Sigma0)",
        "lambda <- sqrt(Sigma0) / (2 sigma_u)",
        "for each scenario i",
        "  informed order x_i <- beta (v_i - p0)",
        "  total order y_i <- x_i + u_i",
        "  price p_i <- p0 + lambda y_i",
        "  informed profit <- (v_i - p_i) x_i",
        "done: report lambda, beta, and the average profit",
    ],
    education: {
        intuition:
            "The market maker cannot tell an informed order from noise, so the price must move with total order flow. The informed trader knows that and trades less aggressively the more the price will move. In equilibrium the two reactions balance: the price impact lambda is exactly large enough that the informed trader's marginal profit is zero, which pins lambda to the ratio of information volatility to noise trading.",
        invariants: [
            "Price impact is linear: p_i - p0 = lambda·y_i for every scenario.",
            "lambda·beta = 1/2, so the informed trader captures half the edge.",
            "The noise order is independent of the informed order by construction.",
            "The market maker's expected pricing error has variance Sigma0/2 at the equilibrium.",
        ],
        correctness:
            "The informed trader maximizes E[(v - p)x | v] = (v - p0)x - lambda x^2, whose first-order condition gives x = (v - p0)/(2 lambda), so beta = 1/(2 lambda). The market maker earns zero expected profit, which sets lambda = cov(v, y)/var(y) = beta Sigma0 / (beta^2 Sigma0 + sigma_u^2). Substituting beta = 1/(2 lambda) and solving yields lambda = sqrt(Sigma0)/(2 sigma_u) and beta = sigma_u/sqrt(Sigma0), the values the module computes. Linearity of the conditional expectation then gives p = p0 + lambda y.",
        complexityRationale:
            "Each scenario performs a constant number of arithmetic operations to form the order, the total, the price, and the profit, so n scenarios cost O(n). Storing one entry per scenario and field is O(n).",
        uses: [
            "Modeling price impact and market depth",
            "Estimating informed trading from order flow",
            "Designing execution and market-making strategies",
            "Teaching equilibrium in market microstructure courses",
        ],
        references: [
            "A. S. Kyle, Continuous Auctions and Insider Trading, Econometrica 53 (1985)",
            "M. O'Hara, Market Microstructure Theory, Blackwell (1995)",
            "J. Hasbrouck, Empirical Market Microstructure, Oxford University Press (2007)",
        ],
        workedExample:
            "With p0 = 100, Sigma0 = 10, and sigma_u = 2, beta = 0.632 and lambda = 0.791. A trader who sees v = 102 buys x = 0.632·2 = 1.265. If the noise order is 0.5, the total is 1.765 and the price rises to 101.395, leaving a profit of (102 - 101.395)·1.265 = 0.77.",
    },
};

export default module;
