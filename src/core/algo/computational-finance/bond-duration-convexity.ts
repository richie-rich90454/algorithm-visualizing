/**
 * bond-duration-convexity.ts - Bond Duration and Convexity
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Walks the cash flows of a fixed-coupon bond and accumulates the present
 * value, the time-weighted present value, and the time-squared present value.
 * From these it reports the price, the Macaulay duration, the modified
 * duration, and the convexity. Duration is the first-order sensitivity of the
 * price to the yield; convexity is the second-order curvature.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n coupon periods
 *   Space: O(n) for the displayed cash-flow bars
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each period is a bar whose height is its cash flow.
 *   - The period being discounted is YELLOW; processed periods are GREEN.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Task {
    face?: number;
    couponRate?: number;
    yieldRate?: number;
    periods?: number;
}

/** One bar per cash flow; processed bars are green, the current one yellow. */
function makeBars(cashFlows: number[], current: number, done: boolean): VisualEntity[] {
    return cashFlows.map((cash, index) => {
        const state: EntityState =
            done || index < current ? "sorted" : index === current ? "comparing" : "idle";
        return {
            id: `bar-${index}`,
            type: "bar" as const,
            label: cash.toFixed(2),
            value: cash,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { period: index + 1, cash },
        };
    });
}

/** The duration and convexity generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const face = Number.isFinite(task.face) ? Math.max(1, Number(task.face)) : 1000;
    const couponRate = Number.isFinite(task.couponRate)
        ? Math.max(0, Number(task.couponRate))
        : 0.05;
    const yieldRate = Number.isFinite(task.yieldRate)
        ? Math.max(0.0001, Number(task.yieldRate))
        : 0.06;
    const periods = Number.isFinite(task.periods)
        ? Math.max(1, Math.min(12, Math.floor(Number(task.periods))))
        : 5;

    const coupon = face * couponRate;
    const cashFlows: number[] = [];
    for (let t = 1; t <= periods; t += 1) cashFlows.push(coupon + (t === periods ? face : 0));

    let price = 0;
    let durationNumerator = 0;
    let convexityNumerator = 0;
    let step = 0;

    const frame = (
        current: number,
        done: boolean,
        description: string,
        line: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(cashFlows, current, done),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: {
            face,
            coupon,
            couponRate,
            yieldRate,
            periods,
            price,
            durationNumerator,
            convexityNumerator,
            macaulay: price > 0 ? durationNumerator / price : 0,
            modified: price > 0 ? durationNumerator / price / (1 + yieldRate) : 0,
            convexity: price > 0 ? convexityNumerator / (price * (1 + yieldRate) ** 2) : 0,
            ...extra,
        },
    });

    yield frame(
        -1,
        false,
        `A ${periods}-period bond with face ${face}, coupon rate ${couponRate}, and yield ${yieldRate}.`,
        0,
    );
    step += 1;
    yield frame(
        -1,
        false,
        `Coupon payment ${coupon.toFixed(2)} per period; running price starts at zero.`,
        1,
    );
    step += 1;

    for (let t = 1; t <= periods; t += 1) {
        const cash = cashFlows[t - 1] ?? 0;
        yield frame(t - 1, false, `Period ${t}: cash flow ${cash.toFixed(2)}.`, 2);
        step += 1;

        const discountFactor = (1 + yieldRate) ** t;
        const presentValue = cash / discountFactor;
        price += presentValue;
        yield frame(
            t - 1,
            false,
            `Discount by (1 + ${yieldRate})^${t} = ${discountFactor.toFixed(4)}: present value ${presentValue.toFixed(4)}, price ${price.toFixed(4)}.`,
            3,
        );
        step += 1;

        durationNumerator += t * presentValue;
        yield frame(
            t - 1,
            false,
            `Add ${t} times the present value to the duration numerator: ${durationNumerator.toFixed(4)}.`,
            4,
        );
        step += 1;

        convexityNumerator += t * (t + 1) * presentValue;
        yield frame(
            t - 1,
            false,
            `Add ${t} times ${t + 1} times the present value to the convexity numerator: ${convexityNumerator.toFixed(4)}.`,
            5,
        );
        step += 1;
    }

    const macaulay = durationNumerator / price;
    const modified = macaulay / (1 + yieldRate);
    const convexity = convexityNumerator / (price * (1 + yieldRate) ** 2);

    yield frame(
        periods,
        true,
        `Macaulay duration = ${durationNumerator.toFixed(4)} / ${price.toFixed(4)} = ${macaulay.toFixed(6)}.`,
        6,
    );
    step += 1;
    yield frame(
        periods,
        true,
        `Modified duration = ${macaulay.toFixed(6)} / ${(1 + yieldRate).toFixed(4)} = ${modified.toFixed(6)}.`,
        7,
    );
    step += 1;
    yield frame(
        periods,
        true,
        `Convexity = ${convexityNumerator.toFixed(4)} / (${price.toFixed(4)} x ${(1 + yieldRate) ** 2}) = ${convexity.toFixed(6)}.`,
        8,
    );
    step += 1;
    yield frame(
        periods,
        true,
        `Final: price ${price.toFixed(4)}, Macaulay ${macaulay.toFixed(6)}, modified ${modified.toFixed(6)}, convexity ${convexity.toFixed(6)}.`,
        9,
        { macaulay, modified, convexity },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A bond is a stream of dated cash flows, so its price is the sum of those flows discounted at the yield. When the yield moves, each flow changes by an amount proportional to how far in the future it arrives. Duration aggregates that timing into a single number: the present-value-weighted average time until the cash arrives. Convexity adds the next term of the Taylor expansion, capturing the fact that the price-yield curve bends rather than being a straight line.",
        invariants: [
            "The price equals the sum of the discounted cash flows at every step.",
            "The duration numerator is always at least the price, and at most n times the price.",
            "For a zero-coupon bond the Macaulay duration equals its maturity exactly.",
        ],
        correctness:
            "The price P(y) is a sum of terms CF_t (1+y)^(-t). Differentiating once gives P'(y) = -sum t CF_t (1+y)^(-t-1) = -P Macaulay/(1+y), so the modified duration is -P'/P. Differentiating twice gives P''(y) = sum t(t+1) CF_t (1+y)^(-t-2), which is exactly P times convexity. The accumulated numerators are therefore the derivatives of the price, and dividing by the price and the appropriate powers of (1+y) yields the reported sensitivities.",
        complexityRationale:
            "Each of the n periods performs a fixed number of multiplications and additions, so the loop is O(n). The bars shown for the cash flows are the only storage that grows with n.",
        uses: [
            "Measuring interest-rate risk of a bond or a fixed-income portfolio",
            "Estimating price changes from a yield shift with a second-order correction",
            "Immunizing liabilities by matching duration and convexity",
        ],
        references: [
            "Macaulay, Some Theoretical Problems Suggested by Interest Rates, Bond Yields and Stock Prices, 1938",
            "Fabozzi, Bond Markets, Analysis, and Strategies, duration and convexity chapters",
            "Hull, Options, Futures, and Other Derivatives, interest-rate risk section",
        ],
        workedExample:
            "A five-year bond with face 1000, five percent coupon, and six percent yield pays 50 each year and 1050 at maturity. Discounting gives a price near 957.9. The present-value-weighted time is about 4.55 years, so the Macaulay duration is about 4.55, the modified duration about 4.29, and the convexity about 23.3. A one percent drop in yield therefore raises the price by roughly 4.29 percent plus half of 23.3 basis points squared.",
    },
    id: "bond-duration-convexity",
    name: "Bond Duration and Convexity",
    category: "computational-finance",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { face: 1000, couponRate: 0.05, yieldRate: 0.06, periods: 5 },
    visualType: "array",
    run,
    pseudocode: [
        "read face value, coupon rate, yield, and number of periods",
        "set the coupon to face times coupon rate and the price to zero",
        "for each period t from 1 to n",
        "discount its cash flow by (1 + yield)^t and add the present value to the price",
        "add t times the present value to the duration numerator",
        "add t (t + 1) times the present value to the convexity numerator",
        "set Macaulay duration to the duration numerator over the price",
        "set modified duration to Macaulay duration over (1 + yield)",
        "set convexity to the convexity numerator over price times (1 + yield)^2",
        "done: report price, Macaulay duration, modified duration, and convexity",
    ],
};

export default module;
