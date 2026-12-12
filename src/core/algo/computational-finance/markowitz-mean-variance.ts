/**
 * markowitz-mean-variance.ts - Markowitz Mean-Variance Portfolio
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Traces the two-asset efficient frontier. For each split between the assets
 * it computes the portfolio return, variance, volatility, and Sharpe ratio,
 * then identifies the minimum-variance portfolio and the maximum-Sharpe
 * (tangency) portfolio. The analytic minimum-variance weight is reported
 * alongside the grid search as a cross-check.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k) for k grid weights
 *   Space: O(k) for the frontier table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid row per weight: w, return, volatility, and Sharpe ratio.
 *   - The row being evaluated is YELLOW; the minimum-variance row is BLUE and
 *     the tangency row is PURPLE once the scan finishes.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Task {
    return1?: number;
    return2?: number;
    vol1?: number;
    vol2?: number;
    correlation?: number;
    riskFree?: number;
    steps?: number;
}

interface FrontierRow {
    w: number;
    ret: number;
    vol: number;
    sharpe: number;
}

/** Four columns per frontier row, revealed up to the current row. */
function makeCells(
    rows: FrontierRow[],
    frontier: number,
    current: number,
    done: boolean,
    minRow: number,
    maxRow: number,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let row = 0; row < rows.length; row += 1) {
        const item = rows[row] as FrontierRow;
        const values = [item.w, item.ret, item.vol, item.sharpe];
        for (let col = 0; col < values.length; col += 1) {
            let state: EntityState;
            if (done) state = row === minRow ? "highlight" : row === maxRow ? "pivot" : "sorted";
            else if (row < frontier) state = "sorted";
            else if (row === current) state = "comparing";
            else state = "idle";
            const value = values[col] ?? 0;
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: row < frontier || done ? value.toFixed(4) : "-",
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        }
    }
    return entities;
}

/** The Markowitz frontier generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const return1 = Number.isFinite(task.return1) ? Number(task.return1) : 0.08;
    const return2 = Number.isFinite(task.return2) ? Number(task.return2) : 0.12;
    const vol1 = Number.isFinite(task.vol1) ? Math.max(1e-4, Number(task.vol1)) : 0.15;
    const vol2 = Number.isFinite(task.vol2) ? Math.max(1e-4, Number(task.vol2)) : 0.25;
    const correlation = Number.isFinite(task.correlation)
        ? Math.max(-1, Math.min(1, Number(task.correlation)))
        : 0.3;
    const riskFree = Number.isFinite(task.riskFree) ? Number(task.riskFree) : 0.02;
    const steps = Number.isFinite(task.steps)
        ? Math.max(2, Math.min(20, Math.floor(Number(task.steps))))
        : 10;

    const covariance = correlation * vol1 * vol2;
    const rows: FrontierRow[] = [];
    for (let i = 0; i <= steps; i += 1) {
        const w = i / steps;
        const ret = w * return1 + (1 - w) * return2;
        const variance =
            w * w * vol1 * vol1 + (1 - w) * (1 - w) * vol2 * vol2 + 2 * w * (1 - w) * covariance;
        const vol = Math.sqrt(Math.max(0, variance));
        const sharpe = vol > 1e-12 ? (ret - riskFree) / vol : 0;
        rows.push({ w, ret, vol, sharpe });
    }

    let minRow = 0;
    let maxRow = 0;
    for (let r = 1; r < rows.length; r += 1) {
        if ((rows[r]?.vol ?? Infinity) < (rows[minRow]?.vol ?? Infinity)) minRow = r;
        if ((rows[r]?.sharpe ?? -Infinity) > (rows[maxRow]?.sharpe ?? -Infinity)) maxRow = r;
    }
    const denominator = vol1 * vol1 + vol2 * vol2 - 2 * covariance;
    const analytic =
        Math.abs(denominator) < 1e-12
            ? 0
            : Math.max(0, Math.min(1, (vol2 * vol2 - covariance) / denominator));

    let step = 0;
    const frame = (
        frontier: number,
        current: number,
        done: boolean,
        description: string,
        line: number,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeCells(rows, frontier, current, done, minRow, maxRow),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            steps,
            covariance,
            riskFree,
            minRow,
            maxRow,
            minWeight: rows[minRow]?.w ?? 0,
            minVol: rows[minRow]?.vol ?? 0,
            tangencyWeight: rows[maxRow]?.w ?? 0,
            tangencySharpe: rows[maxRow]?.sharpe ?? 0,
            analytic,
            ...extra,
        },
    });

    yield frame(
        0,
        -1,
        false,
        `Two assets: returns ${return1} and ${return2}, volatilities ${vol1} and ${vol2}, correlation ${correlation}.`,
        0,
    );
    step += 1;
    yield frame(
        0,
        -1,
        false,
        `Covariance = ${correlation} x ${vol1} x ${vol2} = ${covariance.toFixed(6)}.`,
        1,
    );
    step += 1;

    for (let i = 0; i <= steps; i += 1) {
        const item = rows[i] as FrontierRow;
        yield frame(i + 1, i, false, `Weight ${i}/${steps}: w = ${item.w.toFixed(4)}.`, 2);
        step += 1;
        yield frame(
            i + 1,
            i,
            false,
            `Return = ${item.w.toFixed(4)} x ${return1} + ${(1 - item.w).toFixed(4)} x ${return2} = ${item.ret.toFixed(6)}.`,
            3,
        );
        step += 1;
        const variance = item.vol * item.vol;
        yield frame(
            i + 1,
            i,
            false,
            `Variance = ${variance.toFixed(8)} from the weighted squares plus the cross term.`,
            4,
        );
        step += 1;
        yield frame(
            i + 1,
            i,
            false,
            `Volatility ${item.vol.toFixed(6)}; Sharpe (${item.ret.toFixed(4)} - ${riskFree}) / ${item.vol.toFixed(4)} = ${item.sharpe.toFixed(4)}.`,
            5,
        );
        step += 1;
    }

    yield frame(
        rows.length,
        -1,
        true,
        `Scan complete: minimum-variance weight ${(rows[minRow]?.w ?? 0).toFixed(4)}, tangency weight ${(rows[maxRow]?.w ?? 0).toFixed(4)}.`,
        6,
    );
    step += 1;
    yield frame(
        rows.length,
        -1,
        true,
        `Analytic minimum-variance weight = ${analytic.toFixed(6)}.`,
        7,
    );
    step += 1;
    yield frame(
        rows.length,
        -1,
        true,
        `Final: min-variance volatility ${(rows[minRow]?.vol ?? 0).toFixed(6)}, best Sharpe ${(rows[maxRow]?.sharpe ?? 0).toFixed(6)} at weight ${(rows[maxRow]?.w ?? 0).toFixed(4)}.`,
        8,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Two assets with different returns and risks can be blended. The blend's return is a straight weighted average, but its risk is not, because the assets move partly together and partly apart. Sweeping the weight traces a curve of achievable risk and return; the leftmost point is the safest portfolio and the point with the steepest line to the risk-free rate gives the best reward per unit of risk.",
        invariants: [
            "The weights sum to one at every point on the frontier.",
            "The portfolio variance is a convex quadratic in the weight.",
            "The tangency portfolio has the highest Sharpe ratio on the grid.",
        ],
        correctness:
            "For a weight w the portfolio return is w mu1 + (1-w) mu2 and the variance is w^2 s1^2 + (1-w)^2 s2^2 + 2w(1-w) rho s1 s2, which are exactly the mean and variance of the weighted sum of the two returns. Differentiating the variance with respect to w and setting it to zero gives the analytic minimum-variance weight used as a check. Scanning the grid evaluates every candidate, so the rows selected as extrema are the true grid extrema.",
        complexityRationale:
            "Each of the k grid weights needs a constant number of arithmetic operations, so the sweep is O(k). The frontier table stores four numbers per row, which is O(k). Choosing extrema is a single linear pass.",
        uses: [
            "Constructing an efficient frontier for a two-fund allocation",
            "Teaching the trade-off between diversification and concentration",
            "Locating the tangency portfolio for a given risk-free rate",
        ],
        references: [
            "Markowitz, Portfolio Selection, Journal of Finance, 1952",
            "Sharpe, Capital Asset Prices: A Theory of Market Equilibrium, Journal of Finance, 1964",
            "Bodie, Kane, and Marcus, Investments, the efficient frontier chapter",
        ],
        workedExample:
            "With returns 8 and 12 percent, volatilities 15 and 25 percent, correlation 0.3, and a 2 percent risk-free rate, the covariance is 0.01125. The analytic minimum-variance weight is about 0.78 in the first asset. The tangency portfolio sits at a lower weight because the second asset's extra return compensates for its extra risk, and its Sharpe ratio is the highest on the grid.",
    },
    id: "markowitz-mean-variance",
    name: "Markowitz Mean-Variance Portfolio",
    category: "computational-finance",
    complexity: { time: "O(k)", space: "O(k)" },
    defaultInput: {
        return1: 0.08,
        return2: 0.12,
        vol1: 0.15,
        vol2: 0.25,
        correlation: 0.3,
        riskFree: 0.02,
        steps: 10,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the two expected returns, volatilities, correlation, and risk-free rate",
        "set the covariance to correlation times the two volatilities",
        "for each weight w from 0 to 1 in equal steps",
        "set the portfolio return to w mu1 + (1 - w) mu2",
        "set the portfolio variance to w^2 s1^2 + (1 - w)^2 s2^2 + 2 w (1 - w) covariance",
        "record the volatility and the Sharpe ratio (return - risk-free) / volatility",
        "track the minimum-variance weight and the maximum-Sharpe weight",
        "set the analytic minimum-variance weight to (s2^2 - covariance) / (s1^2 + s2^2 - 2 covariance)",
        "done: report the frontier, the minimum-variance portfolio, and the tangency portfolio",
    ],
};

export default module;
