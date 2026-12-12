/**
 * almgren-chriss-optimal-execution.ts - Almgren-Chriss Optimal Execution
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Liquidating X shares over N intervals trades market impact against price
 * risk. Trading fast pays temporary impact proportional to the square of the
 * trade size; trading slow leaves inventory exposed to volatility. With
 * temporary impact eta, volatility sigma, and risk aversion lambda, minimizing
 *
 *   sum_j (eta / tau) n_j^2 + lambda sigma^2 tau sum_j x_j^2
 *
 * over holdings x_0 = X, x_N = 0 and trades n_j = x_{j-1} - x_j gives the
 * tridiagonal system
 *
 *   -x_{j-1} + (2 + q) x_j - x_{j+1} = 0,   q = lambda sigma^2 tau^2 / eta,
 *
 * with the first right-hand side equal to X. Thomas elimination solves it in
 * one forward and one backward pass.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(N) for N intervals
 *   Space: O(N) for the holdings and the elimination coefficients
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per time index 0..N, labeled with the holdings left.
 *   - The unknown being eliminated or solved is YELLOW (comparing).
 *   - Solved holding values turn GREEN (sorted).
 *   - meta carries the system, the trades, and the expected cost.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    shares: number;
    steps: number;
    tau: number;
    impact: number;
    volatility: number;
    riskAversion: number;
}

const DEFAULT_TASK: Task = {
    shares: 10000,
    steps: 8,
    tau: 0.25,
    impact: 1e-5,
    volatility: 0.3,
    riskAversion: 1e-3,
};

function normalize(input: unknown): Task {
    const task = (input as Partial<Task> | null) ?? {};
    const read = (value: unknown, fallback: number, min: number): number =>
        Number.isFinite(value) ? Math.max(min, Number(value)) : fallback;
    return {
        shares: read(task.shares, DEFAULT_TASK.shares, 1),
        steps: Math.max(1, Math.min(24, Math.floor(read(task.steps, DEFAULT_TASK.steps, 1)))),
        tau: read(task.tau, DEFAULT_TASK.tau, 1e-3),
        impact: read(task.impact, DEFAULT_TASK.impact, 1e-9),
        volatility: read(task.volatility, DEFAULT_TASK.volatility, 1e-6),
        riskAversion: read(task.riskAversion, DEFAULT_TASK.riskAversion, 1e-12),
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { shares, steps, tau, impact, volatility, riskAversion } = normalize(input);
    const q = (riskAversion * volatility * volatility * tau * tau) / impact;
    const n = steps;
    const m = n - 1;
    const holdings = new Array<number>(n + 1).fill(0);
    holdings[0] = shares;
    const solved = new Set<number>([0, n]);
    let active = -1;
    let step = 0;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = holdings.map((value, index) => {
            let state: EntityState = "idle";
            if (index === active) state = "comparing";
            else if (solved.has(index)) state = "sorted";
            return {
                id: `bar-${index}`,
                type: "bar" as const,
                label: value.toFixed(1),
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { index },
            };
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "array",
            meta: {
                shares,
                steps,
                tau,
                impact,
                volatility,
                riskAversion,
                q: Number(q.toFixed(8)),
                kappa: Number((Math.sqrt((riskAversion * volatility * volatility) / impact)).toFixed(8)),
                holdings: holdings.map((v) => Number(v.toFixed(6))),
                ...extra,
            },
        };
    };

    yield frame(
        `Liquidate ${shares} share(s) over ${steps} interval(s) of length ${tau}; impact ${impact}, volatility ${volatility}, risk aversion ${riskAversion}.`,
        0,
    );
    yield frame(`q = lambda sigma^2 tau^2 / eta = ${q.toFixed(8)}; solve for x_1..x_${m}.`, 1, { m });

    if (m === 0) {
        yield frame("One interval: no interior unknown needs solving.", 8);
    } else {
        yield frame(`First row: (2 + q) x_1 - x_2 = ${shares}.`, 2);
        for (let j = 2; j <= m - 1; j += 1) {
            yield frame(`Row ${j}: -x_${j - 1} + (2 + q) x_${j} - x_${j + 1} = 0.`, 3);
        }
        yield frame(`Last row: -x_${m - 1} + (2 + q) x_${m} = 0.`, 4);

        const b = new Array<number>(m).fill(2 + q);
        const d = new Array<number>(m).fill(0);
        d[0] = shares;
        const cp = new Array<number>(m).fill(0);
        const dp = new Array<number>(m).fill(0);

        for (let k = 0; k < m; k += 1) {
            active = k + 1;
            const a = k === 0 ? 0 : -1;
            const c = k === m - 1 ? 0 : -1;
            const denom = k === 0 ? b[k]! : b[k]! - a * (cp[k - 1] as number);
            cp[k] = c / denom;
            dp[k] = (k === 0 ? d[k]! : d[k]! - a * (dp[k - 1] as number)) / denom;
            yield frame(
                `Eliminate row ${k + 1}: pivot ${denom.toFixed(6)}, c' = ${cp[k]!.toFixed(6)}, d' = ${dp[k]!.toFixed(6)}.`,
                5,
                { row: k + 1 },
            );
        }

        active = m;
        holdings[m] = dp[m - 1] as number;
        solved.add(m);
        yield frame(`Back-substitute x_${m} = ${holdings[m]!.toFixed(6)}.`, 6, {});
        for (let k = m - 2; k >= 0; k -= 1) {
            active = k + 1;
            holdings[k + 1] = (dp[k] as number) - (cp[k] as number) * holdings[k + 2]!;
            solved.add(k + 1);
            yield frame(
                `x_${k + 1} = d' - c' x_${k + 2} = ${holdings[k + 1]!.toFixed(6)}.`,
                7,
                {},
            );
        }
    }

    active = -1;
    holdings[n] = 0;
    const trades = Array.from({ length: n }, (_, j) => holdings[j]! - holdings[j + 1]!);
    yield frame(
        `Trades n_j = x_{j-1} - x_j: ${trades.map((t) => t.toFixed(2)).join(", ")}.`,
        8,
        { trades: trades.map((t) => Number(t.toFixed(6))) },
    );

    const impactCost = (impact / tau) * trades.reduce((sum, t) => sum + t * t, 0);
    const riskCost = riskAversion * volatility * volatility * tau * holdings
        .slice(1, n)
        .reduce((sum, x) => sum + x * x, 0);
    const cost = impactCost + riskCost;
    yield frame(
        `Expected cost = impact ${impactCost.toFixed(4)} + risk ${riskCost.toFixed(4)} = ${cost.toFixed(4)}.`,
        9,
        { impactCost: Number(impactCost.toFixed(6)), riskCost: Number(riskCost.toFixed(6)), cost: Number(cost.toFixed(6)) },
    );

    const twapTrades = new Array<number>(n).fill(shares / n);
    const twapImpact = (impact / tau) * twapTrades.reduce((sum, t) => sum + t * t, 0);
    const twapRisk = riskAversion * volatility * volatility * tau * Array.from(
        { length: n - 1 },
        (_, j) => shares * (n - 1 - j) / n,
    ).reduce((sum, x) => sum + x * x, 0);
    yield frame(
        `Done: optimal cost ${cost.toFixed(4)} versus uniform-trading cost ${(twapImpact + twapRisk).toFixed(4)}.`,
        10,
        {
            twapCost: Number((twapImpact + twapRisk).toFixed(6)),
            cost: Number(cost.toFixed(6)),
            impactCost: Number(impactCost.toFixed(6)),
            riskCost: Number(riskCost.toFixed(6)),
            trades: trades.map((t) => Number(t.toFixed(6))),
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Selling a large position too fast hammers the price; selling too slowly leaves you exposed to it drifting against you. The two penalties pull in opposite directions: impact grows with the square of each trade, risk grows with the inventory you still hold. The optimum is a smooth front-loaded decay, fast at the start when inventory is large and tapering near the end.",
        invariants: [
            "Holdings start at X and end at zero.",
            "Trades telescope: the sum of the trades is X.",
            "The holdings satisfy the tridiagonal recurrence at every interior index.",
            "Any other trajectory has at least the optimal expected cost.",
        ],
        correctness:
            "The cost is a strictly convex quadratic in the interior holdings because it is a positive weighted sum of squares of trades and holdings, and the tridiagonal matrix is symmetric positive definite when q > 0. Setting the gradient to zero gives exactly the displayed recurrence, so its unique solution is the global minimizer. Thomas elimination computes that solution without forming the inverse: forward elimination subtracts multiples of each pivot row from the next, and back substitution solves the resulting upper-triangular system. The boundary values x_0 = X and x_N = 0 are enforced by the right-hand side.",
        complexityRationale:
            "Forward elimination visits each of the N - 1 rows once with constant work, and back substitution visits them once more, so the time is O(N). The coefficient arrays and the holdings hold O(N) numbers.",
        uses: [
            "Optimal order scheduling for institutional trades",
            "Inventory liquidation in market-making books",
            "Balancing tracking error against transaction costs in portfolio rebalancing",
        ],
        references: [
            "R. Almgren, N. Chriss, 'Optimal Execution of Portfolio Transactions', Journal of Risk, 2001",
            "R. Almgren, N. Chriss, 'Value under Liquidation', Risk, 1999",
            "R. Burden, J. Faires, Numerical Analysis, tridiagonal sections",
        ],
        workedExample:
            "With X = 10000, N = 8, tau = 0.25, eta = 1e-5, sigma = 0.3, and lambda = 1e-3, q is about 0.5625. The optimal holdings decay from 10000 to 0 with trades larger at the start, and the expected cost is below the uniform 1250-per-interval strategy because uniform trading holds more risk early on.",
    },
    id: "almgren-chriss-optimal-execution",
    name: "Almgren-Chriss Optimal Execution",
    category: "computational-finance",
    complexity: { time: "O(N)", space: "O(N)" },
    defaultInput: {
        shares: DEFAULT_TASK.shares,
        steps: DEFAULT_TASK.steps,
        tau: DEFAULT_TASK.tau,
        impact: DEFAULT_TASK.impact,
        volatility: DEFAULT_TASK.volatility,
        riskAversion: DEFAULT_TASK.riskAversion,
    },
    visualType: "array",
    run,
    pseudocode: [
        "read initial holdings X, horizon N, step tau, impact eta, volatility sigma, risk aversion lambda",
        "set q = lambda sigma^2 tau^2 / eta and build the tridiagonal system for x_1..x_{N-1}",
        "first row: (2+q) x_1 - x_2 = X",
        "middle rows: -x_{j-1} + (2+q) x_j - x_{j+1} = 0",
        "last row: -x_{N-2} + (2+q) x_{N-1} = 0",
        "forward elimination: divide each row by its pivot and subtract it from the next",
        "back substitution: x_{N-1} = rhs_{N-1} / pivot_{N-1}",
        "for j = N-2 down to 1: x_j = (rhs_j + x_{j+1}) / pivot_j",
        "set x_0 = X and x_N = 0; trades n_j = x_{j-1} - x_j",
        "expected cost = eta/tau sum n_j^2 + lambda sigma^2 tau sum x_j^2",
        "done: report the optimal holdings and their cost",
    ],
};

export default module;
