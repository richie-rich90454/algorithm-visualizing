/**
 * black-scholes-merton.ts - Black-Scholes-Merton Option Pricing
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Prices a European call and put on a stock whose price follows geometric
 * Brownian motion with a continuous dividend yield. The log return of the
 * stock is normal, so the discounted payoff expectation collapses to two
 * standard normal probabilities. The module forms d1 and d2, evaluates the
 * normal CDF, applies the closed-form call formula, and obtains the put from
 * put-call parity.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) closed-form evaluation
 *   Space: O(1) besides the fixed display cells
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One row of cells shows S, K, d1, d2, N(d1), N(d2), call, and put.
 *   - The cell being computed is YELLOW; finished cells are GREEN.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Task {
    spot?: number;
    strike?: number;
    rate?: number;
    volatility?: number;
    maturity?: number;
    dividend?: number;
}

interface Snapshot {
    spot: number;
    strike: number;
    rate: number;
    volatility: number;
    maturity: number;
    dividend: number;
    d1: number;
    d2: number;
    nd1: number;
    nd2: number;
    call: number;
    put: number;
}

/** Error function by the Abramowitz-Stegun 7.1.26 rational approximation. */
function erf(x: number): number {
    const sign = x < 0 ? -1 : 1;
    const ax = Math.abs(x);
    const t = 1 / (1 + 0.3275911 * ax);
    const poly =
        t *
        (0.254829592 +
            t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
    return sign * (1 - poly * Math.exp(-ax * ax));
}

/** Standard normal cumulative distribution function. */
function normalCdf(x: number): number {
    return 0.5 * (1 + erf(x / Math.SQRT2));
}

/** Build the eight display cells; completed cells are green, the active one yellow. */
function makeCells(snapshot: Snapshot, completed: number, active: number): VisualEntity[] {
    const cells: Array<{ key: string; label: string; value: number }> = [
        { key: "spot", label: "S", value: snapshot.spot },
        { key: "strike", label: "K", value: snapshot.strike },
        { key: "d1", label: "d1", value: snapshot.d1 },
        { key: "d2", label: "d2", value: snapshot.d2 },
        { key: "nd1", label: "N(d1)", value: snapshot.nd1 },
        { key: "nd2", label: "N(d2)", value: snapshot.nd2 },
        { key: "call", label: "call", value: snapshot.call },
        { key: "put", label: "put", value: snapshot.put },
    ];
    return cells.map((cell, col) => {
        const state: EntityState =
            col < completed ? "sorted" : col === active ? "comparing" : "idle";
        return {
            id: `cell-${cell.key}`,
            type: "cell" as const,
            label: `${cell.label} ${cell.value.toFixed(4)}`,
            value: cell.value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col },
        };
    });
}

/** The Black-Scholes-Merton generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const spot = Number.isFinite(task.spot) ? Math.max(0.01, Number(task.spot)) : 100;
    const strike = Number.isFinite(task.strike) ? Math.max(0.01, Number(task.strike)) : 100;
    const rate = Number.isFinite(task.rate) ? Number(task.rate) : 0.05;
    const volatility = Number.isFinite(task.volatility)
        ? Math.max(0.001, Number(task.volatility))
        : 0.2;
    const maturity = Number.isFinite(task.maturity) ? Math.max(0.001, Number(task.maturity)) : 1;
    const dividend = Number.isFinite(task.dividend) ? Number(task.dividend) : 0;

    const root = volatility * Math.sqrt(maturity);
    const d1 =
        (Math.log(spot / strike) + (rate - dividend + 0.5 * volatility * volatility) * maturity) /
        root;
    const d2 = d1 - root;
    const nd1 = normalCdf(d1);
    const nd2 = normalCdf(d2);
    const growth = Math.exp(-dividend * maturity);
    const discount = Math.exp(-rate * maturity);
    const call = spot * growth * nd1 - strike * discount * nd2;
    const put = strike * discount * normalCdf(-d2) - spot * growth * normalCdf(-d1);

    const snapshot: Snapshot = {
        spot,
        strike,
        rate,
        volatility,
        maturity,
        dividend,
        d1,
        d2,
        nd1,
        nd2,
        call,
        put,
    };

    const frame = (
        completed: number,
        active: number,
        description: string,
        line: number,
    ): VisualFrame => ({
        stepNumber: 0,
        entities: makeCells(snapshot, completed, active),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            spot,
            strike,
            rate,
            volatility,
            maturity,
            dividend,
            d1,
            d2,
            nd1,
            nd2,
            call,
            put,
        },
    });

    const frames: VisualFrame[] = [
        frame(
            2,
            2,
            `Inputs: spot ${spot}, strike ${strike}, rate ${rate}, volatility ${volatility}, maturity ${maturity}, dividend yield ${dividend}.`,
            0,
        ),
        frame(
            3,
            3,
            `d1 = (ln(S/K) + (r - q + sigma^2/2) T) / (sigma sqrt(T)) = ${d1.toFixed(6)}.`,
            1,
        ),
        frame(4, 4, `d2 = d1 - sigma sqrt(T) = ${d2.toFixed(6)}.`, 2),
        frame(
            4,
            4,
            `Discount factors: exp(-q T) = ${growth.toFixed(6)} and exp(-r T) = ${discount.toFixed(6)}.`,
            3,
        ),
        frame(
            7,
            6,
            `Normal probabilities N(d1) = ${nd1.toFixed(6)} and N(d2) = ${nd2.toFixed(6)}; call = ${call.toFixed(6)}.`,
            4,
        ),
        frame(8, 7, `Put by put-call parity or the mirrored formula: ${put.toFixed(6)}.`, 5),
        frame(
            8,
            -1,
            `Final: call ${call.toFixed(6)}, put ${put.toFixed(6)}; call minus put equals ${(call - put).toFixed(6)}.`,
            6,
        ),
    ];

    for (let index = 0; index < frames.length; index += 1) {
        const item = frames[index];
        if (item) {
            item.stepNumber = index;
            yield item;
        }
    }
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Under geometric Brownian motion the stock price at maturity is lognormal, so the expected discounted payoff of an option is an integral against a normal density. Completing the square in that integral turns it into two standard normal probabilities. One probability measures how often the option finishes in the money, and the other weights the average stock price over those outcomes. The closed form is just the discounted difference between the expected stock received and the strike paid.",
        invariants: [
            "d2 always equals d1 minus sigma times the square root of maturity.",
            "The call price is nonnegative and never exceeds the current stock price.",
            "The put and call prices satisfy C - P = S exp(-q T) - K exp(-r T).",
        ],
        correctness:
            "The risk-neutral value of a call is the discounted expectation of max(S_T - K, 0). Writing S_T = S exp(X) with X normal of mean (r - q - sigma^2/2)T and variance sigma^2 T, the expectation splits into S exp(-q T) times the probability that X exceeds the exercise threshold weighted by the price, minus K exp(-r T) times the exercise probability. Changing measure for the first term shifts the mean by sigma^2 T, which is exactly what produces d1 in one probability and d2 in the other. The put formula is the mirrored expectation, and their difference is the forward minus the discounted strike.",
        complexityRationale:
            "The formula evaluates a fixed number of arithmetic operations, one logarithm, and a few exponentials regardless of the input size, so both time and working space are constant. The display row of eight cells is a fixed cost.",
        uses: [
            "Quoting vanilla option prices and Greeks on equity and index underlyings",
            "Benchmarking numerical pricing engines before adding smiles or jumps",
            "Extracting implied volatility from observed market quotes by inversion",
        ],
        references: [
            "Black and Scholes, The Pricing of Options and Corporate Liabilities, Journal of Political Economy, 1973",
            "Merton, Theory of Rational Option Pricing, Bell Journal of Economics and Management Science, 1973",
            "Hull, Options, Futures, and Other Derivatives, the Black-Scholes-Merton chapter",
        ],
        workedExample:
            "With spot and strike both 100, rate 5 percent, volatility 20 percent, and one year to maturity, d1 is 0.35 and d2 is 0.15. The normal probabilities are about 0.637 and 0.560. The call is 100 times 0.637 minus 100 times 0.951 times 0.560, about 10.45, and the put by parity is about 5.57.",
    },
    id: "black-scholes-merton",
    name: "Black-Scholes-Merton Option Pricing",
    category: "computational-finance",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: { spot: 100, strike: 100, rate: 0.05, volatility: 0.2, maturity: 1, dividend: 0 },
    visualType: "grid",
    run,
    pseudocode: [
        "read spot S, strike K, rate r, volatility sigma, maturity T, and dividend yield q",
        "set d1 = (ln(S/K) + (r - q + sigma^2/2) T) / (sigma sqrt(T))",
        "set d2 = d1 - sigma sqrt(T)",
        "set the discount factors exp(-q T) and exp(-r T)",
        "set the call to S exp(-q T) N(d1) - K exp(-r T) N(d2)",
        "set the put to K exp(-r T) N(-d2) - S exp(-q T) N(-d1)",
        "done: report the call and put values",
    ],
};

export default module;
