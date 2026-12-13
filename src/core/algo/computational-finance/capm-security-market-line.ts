/**
 * capm-security-market-line.ts - Capital Asset Pricing Model
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The CAPM relates an asset's expected excess return to the market's:
 *
 *   r_a = alpha + beta · r_m + epsilon,   beta = Cov(r_m, r_a) / Var(r_m)
 *
 * Beta measures how much the asset moves with the market, alpha is the average
 * return left unexplained by that exposure, and the security market line plots
 * the fitted relation. Regressing asset returns on market returns estimates
 * both coefficients by least squares, and R^2 reports how much of the asset's
 * variance the market explains.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n return observations
 *   Space: O(n) for the residuals and the frames
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each observation is a node at its (market, asset) return.
 *   - The fitted security market line is drawn between two nodes.
 *   - The current observation is YELLOW (comparing); past ones are BLUE
 *     (visited); the line endpoints are PURPLE (pivot).
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Task {
    market: number[];
    asset: number[];
}

const DEFAULT_MARKET = [0.02, -0.01, 0.03, 0.015, -0.02, 0.01, 0.025, -0.005];
const DEFAULT_ASSET = [0.02, -0.015, 0.045, 0.01, -0.02, 0.02, 0.03, -0.018];

const LEFT = 80;
const RIGHT = 440;
const TOP = 70;
const BOTTOM = 320;

function normalize(input: unknown): Task {
    const task = (input as { market?: unknown; asset?: unknown } | null) ?? {};
    const parse = (value: unknown, fallback: number[]): number[] => {
        if (!Array.isArray(value)) return [...fallback];
        const numbers = value.map(Number).filter((entry) => Number.isFinite(entry)).slice(0, 64);
        return numbers.length >= 2 ? numbers : [...fallback];
    };
    const market = parse(task.market, DEFAULT_MARKET);
    const asset = parse(task.asset, DEFAULT_ASSET);
    const n = Math.min(market.length, asset.length);
    return { market: market.slice(0, n), asset: asset.slice(0, n) };
}

function mean(values: number[]): number {
    return values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { market, asset } = normalize(input);
    const n = market.length;
    const meanMarket = mean(market);
    const meanAsset = mean(asset);
    let sxy = 0;
    let sxx = 0;
    let syy = 0;
    let beta = 0;
    let alpha = 0;
    let r2 = 0;
    let residuals: number[] = [];
    let current = -1;
    let step = 0;

    const minMarket = Math.min(...market);
    const maxMarket = Math.max(...market);
    const minAsset = Math.min(...asset);
    const maxAsset = Math.max(...asset);
    const mapX = (value: number): number =>
        LEFT + ((value - minMarket) / (maxMarket - minMarket || 1)) * (RIGHT - LEFT);
    const mapY = (value: number): number =>
        BOTTOM - ((value - minAsset) / (maxAsset - minAsset || 1)) * (BOTTOM - TOP);

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = market.map((value, index) => {
            let state: EntityState = "idle";
            if (index === current) state = "comparing";
            else if (index < current) state = "visited";
            return {
                id: `obs-${index}`,
                type: "node",
                label: `${index}`,
                value: [value, asset[index] ?? 0],
                state,
                x: mapX(value),
                y: mapY(asset[index] ?? 0),
                width: 0,
                height: 0,
                metadata: { index, market: value, asset: asset[index] ?? 0 },
            };
        });
        const lineLeft = { x: mapX(minMarket), y: mapY(alpha + beta * minMarket) };
        const lineRight = { x: mapX(maxMarket), y: mapY(alpha + beta * maxMarket) };
        entities.push(
            {
                id: "line-left",
                type: "node",
                label: "fit",
                value: [minMarket, alpha + beta * minMarket],
                state: "pivot",
                x: lineLeft.x,
                y: lineLeft.y,
                width: 0,
                height: 0,
                metadata: { index: -1 },
            },
            {
                id: "line-right",
                type: "node",
                label: "fit",
                value: [maxMarket, alpha + beta * maxMarket],
                state: "pivot",
                x: lineRight.x,
                y: lineRight.y,
                width: 0,
                height: 0,
                metadata: { index: -2 },
            },
        );
        const edges: VisualEdge[] = [
            {
                id: "security-market-line",
                sourceId: "line-left",
                targetId: "line-right",
                label: `beta ${beta.toFixed(3)}`,
                state: "path",
                directed: false,
            },
        ];
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "point",
            meta: {
                meanMarket,
                meanAsset,
                sxy,
                sxx,
                syy,
                covariance: n > 1 ? sxy / (n - 1) : 0,
                varianceMarket: n > 1 ? sxx / (n - 1) : 0,
                beta,
                alpha,
                r2,
                residuals: [...residuals],
                current,
                ...extra,
            },
        };
    };

    yield frame(`Read ${n} market and asset return observation(s).`, 0);
    yield frame(`Mean market return = ${meanMarket.toFixed(6)}.`, 1);
    yield frame(`Mean asset return = ${meanAsset.toFixed(6)}.`, 2);

    for (let index = 0; index < n; index += 1) {
        current = index;
        const dx = (market[index] as number) - meanMarket;
        const dy = (asset[index] as number) - meanAsset;
        sxy += dx * dy;
        sxx += dx * dx;
        syy += dy * dy;
        yield frame(
            `Observation ${index}: dx = ${dx.toFixed(6)}, dy = ${dy.toFixed(6)}; running sums are ${sxy.toFixed(6)}, ${sxx.toFixed(6)}, ${syy.toFixed(6)}.`,
            3,
            { index, dx, dy },
        );
    }

    beta = sxx > 0 ? sxy / sxx : 0;
    yield frame(`Beta = covariance / market variance = ${sxy.toFixed(6)} / ${sxx.toFixed(6)} = ${beta.toFixed(6)}.`, 4);

    alpha = meanAsset - beta * meanMarket;
    yield frame(`Alpha = ${meanAsset.toFixed(6)} - ${beta.toFixed(6)}·${meanMarket.toFixed(6)} = ${alpha.toFixed(6)}.`, 5);

    r2 = sxx > 0 && syy > 0 ? (sxy * sxy) / (sxx * syy) : 0;
    yield frame(`R^2 = ${(sxy * sxy).toFixed(9)} / (${sxx.toFixed(6)}·${syy.toFixed(6)}) = ${r2.toFixed(6)}.`, 6);

    residuals = [];
    for (let index = 0; index < n; index += 1) {
        current = index;
        const residual = (asset[index] as number) - (alpha + beta * (market[index] as number));
        residuals.push(residual);
        yield frame(`Residual ${index} = r_a - (alpha + beta·r_m) = ${residual.toFixed(6)}.`, 7, { index, residual });
    }

    current = -1;
    yield frame(
        `Done: beta = ${beta.toFixed(4)}, alpha = ${alpha.toFixed(4)}, R^2 = ${r2.toFixed(4)} over ${n} observation(s).`,
        8,
        { beta, alpha, r2 },
    );
}

const module: AlgorithmModule = {
    id: "capm-security-market-line",
    name: "CAPM Security Market Line",
    category: "computational-finance",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { market: [...DEFAULT_MARKET], asset: [...DEFAULT_ASSET] },
    visualType: "point",
    run,
    pseudocode: [
        "read the market and asset return series",
        "compute the mean market return",
        "compute the mean asset return",
        "for each observation, accumulate dx·dy, dx·dx, and dy·dy",
        "beta <- covariance / variance of the market",
        "alpha <- mean asset - beta·mean market",
        "R^2 <- squared correlation from the accumulated sums",
        "for each observation, residual <- asset - (alpha + beta·market)",
        "done: report beta, alpha, and R^2",
    ],
    education: {
        intuition:
            "Some of an asset's return is just the market moving and some is its own story. CAPM separates the two: beta scales the market's move, alpha is the average drift that the market does not explain, and the residual is what is left each day. Plotting the fitted line turns the equation into the security market line, where higher beta means higher expected return for taking more systematic risk.",
        invariants: [
            "Beta is the least-squares slope of asset on market returns.",
            "The residuals sum to zero and are orthogonal to the market returns.",
            "R^2 lies in [0, 1] and equals the squared correlation of the two series.",
            "The fitted line passes through the point of means.",
        ],
        correctness:
            "Least squares minimizes the sum of squared residuals, and setting the derivative with respect to the slope to zero gives beta = sum(dx·dy) / sum(dx·dx), which is the sample covariance over the sample variance. The intercept is forced through the point of means, alpha = mean asset - beta·mean market, so the average residual is zero. The normal equation also makes the residuals orthogonal to the centered market returns. R^2 is the explained sum of squares over the total, which simplifies to the squared correlation, so it is between zero and one by Cauchy-Schwarz.",
        complexityRationale:
            "One pass accumulates the three sums and a second pass computes the residuals, so the time is linear in the number of observations. The residual list and the emitted frames hold one entry per observation, giving O(n) space.",
        uses: [
            "Estimating a stock's market exposure and abnormal return",
            "Computing cost of equity with the capital asset pricing model",
            "Performance attribution of a portfolio against a benchmark",
            "Teaching the difference between systematic and idiosyncratic risk",
        ],
        references: [
            "W. Sharpe, Capital Asset Prices: A Theory of Market Equilibrium under Conditions of Risk, Journal of Finance, 1964",
            "J. Lintner, The Valuation of Risk Assets, Review of Economics and Statistics, 1965",
            "J. Y. Campbell, A. W. Lo, A. C. MacKinlay, The Econometrics of Financial Markets, Chapter 5",
        ],
        workedExample:
            "With the default eight observations the market returns average 0.008125 and the asset returns average 0.009. The centered sums give a slope near 1.29, so the asset moves about 29 percent more than the market. The intercept is then about -0.0015, a small negative drift once exposure is accounted for, and R^2 near 0.91 says most of the asset's variation tracks the market.",
    },
};

export default module;
