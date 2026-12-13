/**
 * catalog/computational-finance.ts - GENERATED. Do not edit by hand.
 *
 * Metadata and code loaders for the 16 algorithms in the
 * computational-finance category. Regenerate with: bun scripts/gen-manifest.ts
 */

import type { CatalogEntry } from "./index";

export const ENTRIES: CatalogEntry[] = [
    {
        id: "almgren-chriss-optimal-execution",
        name: "Almgren-Chriss Optimal Execution",
        category: "computational-finance" as const,
        complexity: { time: "O(N)", space: "O(N)" },
        visualType: "array" as const,
        load: () => import("../algo/computational-finance/almgren-chriss-optimal-execution"),
    },
    {
        id: "black-litterman-model",
        name: "Black-Litterman Model",
        category: "computational-finance" as const,
        complexity: { time: "O(n^3 + k^3)", space: "O(n^2 + k^2)" },
        visualType: "grid" as const,
        load: () => import("../algo/computational-finance/black-litterman-model"),
    },
    {
        id: "black-scholes-merton",
        name: "Black-Scholes-Merton Option Pricing",
        category: "computational-finance" as const,
        complexity: { time: "O(1)", space: "O(1)" },
        visualType: "grid" as const,
        load: () => import("../algo/computational-finance/black-scholes-merton"),
    },
    {
        id: "bond-duration-convexity",
        name: "Bond Duration and Convexity",
        category: "computational-finance" as const,
        complexity: { time: "O(n)", space: "O(n)" },
        visualType: "array" as const,
        load: () => import("../algo/computational-finance/bond-duration-convexity"),
    },
    {
        id: "capm-security-market-line",
        name: "CAPM Security Market Line",
        category: "computational-finance" as const,
        complexity: { time: "O(n)", space: "O(n)" },
        visualType: "point" as const,
        load: () => import("../algo/computational-finance/capm-security-market-line"),
    },
    {
        id: "heston-stochastic-volatility",
        name: "Heston Stochastic Volatility",
        category: "computational-finance" as const,
        complexity: { time: "O(paths · steps)", space: "O(paths)" },
        visualType: "array" as const,
        load: () => import("../algo/computational-finance/heston-stochastic-volatility"),
    },
    {
        id: "historical-value-at-risk",
        name: "Historical Value at Risk",
        category: "computational-finance" as const,
        complexity: { time: "O(n^2)", space: "O(n)" },
        visualType: "array" as const,
        load: () => import("../algo/computational-finance/historical-value-at-risk"),
    },
    {
        id: "internal-rate-of-return",
        name: "Internal Rate of Return",
        category: "computational-finance" as const,
        complexity: { time: "O(G·n + I·n)", space: "O(G)" },
        visualType: "array" as const,
        load: () => import("../algo/computational-finance/internal-rate-of-return"),
    },
    {
        id: "kelly-criterion",
        name: "Kelly Criterion",
        category: "computational-finance" as const,
        complexity: { time: "O(k)", space: "O(k)" },
        visualType: "array" as const,
        load: () => import("../algo/computational-finance/kelly-criterion"),
    },
    {
        id: "limit-order-book-matching",
        name: "Limit Order Book Matching",
        category: "computational-finance" as const,
        complexity: { time: "O(orders * book)", space: "O(orders + trades)" },
        visualType: "grid" as const,
        load: () => import("../algo/computational-finance/limit-order-book-matching"),
    },
    {
        id: "longstaff-schwartz-american-option",
        name: "Longstaff-Schwartz American Option",
        category: "computational-finance" as const,
        complexity: { time: "O(paths x steps)", space: "O(paths x steps)" },
        visualType: "grid" as const,
        load: () => import("../algo/computational-finance/longstaff-schwartz-american-option"),
    },
    {
        id: "markowitz-mean-variance",
        name: "Markowitz Mean-Variance Portfolio",
        category: "computational-finance" as const,
        complexity: { time: "O(k)", space: "O(k)" },
        visualType: "grid" as const,
        load: () => import("../algo/computational-finance/markowitz-mean-variance"),
    },
    {
        id: "maximum-drawdown",
        name: "Maximum Drawdown",
        category: "computational-finance" as const,
        complexity: { time: "O(n)", space: "O(n)" },
        visualType: "array" as const,
        load: () => import("../algo/computational-finance/maximum-drawdown"),
    },
    {
        id: "merton-jump-diffusion",
        name: "Merton Jump-Diffusion Pricing",
        category: "computational-finance" as const,
        complexity: { time: "O(N)", space: "O(N)" },
        visualType: "array" as const,
        load: () => import("../algo/computational-finance/merton-jump-diffusion"),
    },
    {
        id: "nelson-siegel-yield-curve",
        name: "Nelson-Siegel Yield Curve",
        category: "computational-finance" as const,
        complexity: { time: "O(n)", space: "O(n)" },
        visualType: "array" as const,
        load: () => import("../algo/computational-finance/nelson-siegel-yield-curve"),
    },
    {
        id: "vasicek-short-rate",
        name: "Vasicek Short-Rate Model",
        category: "computational-finance" as const,
        complexity: { time: "O(n)", space: "O(n)" },
        visualType: "array" as const,
        load: () => import("../algo/computational-finance/vasicek-short-rate"),
    },
];
