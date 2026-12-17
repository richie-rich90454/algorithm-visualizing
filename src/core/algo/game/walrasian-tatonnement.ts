/**
 * walrasian-tatonnement.ts - Walrasian Price Tâtonnement
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * In a pure exchange economy each consumer owns an endowment and wants to
 * spend the income it generates at the current prices on the goods it likes.
 * The excess demand of a good is total demand minus total endowment. Léon
 * Walras imagined an auctioneer calling prices: raise a good's price while its
 * excess demand is positive, lower it while demand is short. This price
 * adjustment is the tâtonnement. With two goods the second price is fixed as
 * the numeraire, so the whole process is a one-dimensional fixed point search
 * that stops when excess demand is essentially zero.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * consumers * goods)
 *   Space: O(consumers * goods)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the price of good 1, total demand, the endowment, and excess
 *     demand.
 *   - The bar touched by the current step is CYAN; equilibrium is GREEN.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** One Cobb-Douglas consumer. */
export interface Consumer {
    alpha: number[];
    endowment: number[];
}

const DEFAULT_CONSUMERS: Consumer[] = [
    { alpha: [0.5, 0.5], endowment: [2, 4] },
    { alpha: [0.3, 0.7], endowment: [3, 1] },
];

/** Income of each consumer at price p for good 1, with good 2 as numeraire. */
export function incomes(p: number, consumers: Consumer[]): number[] {
    return consumers.map(
        (consumer) => p * (consumer.endowment[0] ?? 0) + (consumer.endowment[1] ?? 0),
    );
}

/** Demands of each consumer for both goods at price p. */
export function demands(p: number, consumers: Consumer[]): number[][] {
    const price = Math.max(1e-9, p);
    return consumers.map((consumer, index) => {
        const income = incomes(p, consumers)[index] ?? 0;
        return [0, 1].map(
            (good) => ((consumer.alpha[good] ?? 0) * income) / (good === 0 ? price : 1),
        );
    });
}

/** Excess demand of good 1 at price p. */
export function excessDemand(p: number, consumers: Consumer[]): number {
    const totalDemand = demands(p, consumers).reduce((sum, basket) => sum + (basket[0] ?? 0), 0);
    const endowment = consumers.reduce((sum, consumer) => sum + (consumer.endowment[0] ?? 0), 0);
    return totalDemand - endowment;
}

/** Build one bar per tracked quantity. */
function makeBars(
    p: number,
    demand: number,
    endowment: number,
    excess: number,
    active: number,
    done: boolean,
): VisualEntity[] {
    const values = [p, demand, endowment, excess];
    const labels = ["price p1", "demand D1", "endowment E1", "excess z1"];
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `${labels[index]}: ${value.toFixed(3)}`,
        value,
        state: (done ? "sorted" : index === active ? "comparing" : "idle") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, role: labels[index] ?? "" },
    }));
}

/** The tâtonnement generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            consumers?: Consumer[];
            start?: number;
            step?: number;
            iterations?: number;
        } | null) ?? {};
    const consumers =
        Array.isArray(task.consumers) && task.consumers.length > 0
            ? task.consumers
            : DEFAULT_CONSUMERS;
    const stepSize = typeof task.step === "number" && task.step > 0 ? task.step : 0.2;
    const maxIterations =
        typeof task.iterations === "number" && task.iterations >= 1
            ? Math.floor(task.iterations)
            : 10;
    const endowment = consumers.reduce((sum, consumer) => sum + (consumer.endowment[0] ?? 0), 0);
    let price = typeof task.start === "number" && task.start > 0 ? task.start : 1.5;
    let step = 0;
    const trace: number[] = [];

    const meta = (iteration: number, converged: boolean, done: boolean) => {
        const demand = demands(price, consumers);
        const excess = excessDemand(price, consumers);
        return {
            iteration,
            price,
            excess,
            demand1: demand.reduce((sum, basket) => sum + (basket[0] ?? 0), 0),
            endowment,
            consumers: consumers.length,
            converged,
            trace: [...trace],
            done,
        };
    };

    yield {
        stepNumber: step++,
        entities: makeBars(
            price,
            demands(price, consumers).reduce((sum, basket) => sum + (basket[0] ?? 0), 0),
            endowment,
            excessDemand(price, consumers),
            0,
            false,
        ),
        edges: [],
        description: `Two-good exchange economy with ${consumers.length} consumers; good 2 is the numeraire and p1 starts at ${price.toFixed(3)}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: meta(0, false, false),
    };

    let converged = false;
    let used = 0;
    for (let iteration = 1; iteration <= maxIterations; iteration += 1) {
        used = iteration;
        const income = incomes(price, consumers);
        if (iteration === 1) {
            yield {
                stepNumber: step++,
                entities: makeBars(
                    price,
                    demands(price, consumers).reduce((sum, basket) => sum + (basket[0] ?? 0), 0),
                    endowment,
                    excessDemand(price, consumers),
                    0,
                    false,
                ),
                edges: [],
                description: `Incomes at p1 = ${price.toFixed(3)}: ${income.map((value) => value.toFixed(2)).join(", ")}.`,
                codeLineNumber: 1,
                layout: "array",
                meta: meta(iteration, false, false),
            };
        }
        const basket = demands(price, consumers);
        yield {
            stepNumber: step++,
            entities: makeBars(
                price,
                basket.reduce((sum, item) => sum + (item[0] ?? 0), 0),
                endowment,
                excessDemand(price, consumers),
                1,
                false,
            ),
            edges: [],
            description: `Each consumer spends its share of income: good 1 demand is ${basket.map((item) => (item[0] ?? 0).toFixed(2)).join(", ")}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: meta(iteration, false, false),
        };
        const excess = excessDemand(price, consumers);
        yield {
            stepNumber: step++,
            entities: makeBars(
                price,
                basket.reduce((sum, item) => sum + (item[0] ?? 0), 0),
                endowment,
                excess,
                3,
                false,
            ),
            edges: [],
            description: `Aggregate demand minus endowment gives excess demand ${excess.toFixed(3)} for good 1.`,
            codeLineNumber: 3,
            layout: "array",
            meta: meta(iteration, false, false),
        };
        yield {
            stepNumber: step++,
            entities: makeBars(
                price,
                basket.reduce((sum, item) => sum + (item[0] ?? 0), 0),
                endowment,
                excess,
                3,
                false,
            ),
            edges: [],
            description:
                excess > 0
                    ? `Excess demand is positive, so the auctioneer raises p1.`
                    : `Excess demand is not positive, so the auctioneer lowers p1.`,
            codeLineNumber: 4,
            layout: "array",
            meta: meta(iteration, false, false),
        };
        price = Math.max(0.01, price + stepSize * excess);
        trace.push(price);
        yield {
            stepNumber: step++,
            entities: makeBars(
                price,
                demands(price, consumers).reduce((sum, basket) => sum + (basket[0] ?? 0), 0),
                endowment,
                excessDemand(price, consumers),
                0,
                false,
            ),
            edges: [],
            description: `p1 moves by ${stepSize} times excess demand to ${price.toFixed(3)}.`,
            codeLineNumber: 5,
            layout: "array",
            meta: meta(iteration, false, false),
        };
        converged = Math.abs(excessDemand(price, consumers)) < 1e-3;
        if (converged) break;
    }

    yield {
        stepNumber: step++,
        entities: makeBars(
            price,
            demands(price, consumers).reduce((sum, basket) => sum + (basket[0] ?? 0), 0),
            endowment,
            excessDemand(price, consumers),
            3,
            false,
        ),
        edges: [],
        description: converged
            ? `Excess demand ${excessDemand(price, consumers).toFixed(5)} is nearly zero, so the market clears and the loop stops.`
            : `Excess demand ${excessDemand(price, consumers).toFixed(5)} is still nonzero after ${used} round(s); the loop stops at the iteration cap.`,
        codeLineNumber: 6,
        layout: "array",
        meta: meta(used, converged, false),
    };

    const finalBasket = demands(price, consumers);
    yield {
        stepNumber: step,
        entities: makeBars(
            price,
            finalBasket.reduce((sum, item) => sum + (item[0] ?? 0), 0),
            endowment,
            excessDemand(price, consumers),
            0,
            true,
        ),
        edges: [],
        description: `Equilibrium price p1 = ${price.toFixed(4)} after ${used} round(s); allocations are ${finalBasket.map((item) => `(${item[0]?.toFixed(2)}, ${item[1]?.toFixed(2)})`).join(" and ")}.`,
        codeLineNumber: 7,
        layout: "array",
        meta: meta(used, converged, true),
    };
}

/** The Walrasian tâtonnement module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Think of an auctioneer who knows only whether a good is in surplus or shortage. If buyers want more of a good than exists, the price rises and some of that demand fades; if the good is piling up, the price falls and buyers return. Repeating this adjustment walks toward the price where every market clears. Fixing one price as the unit of account removes the scaling ambiguity, because only relative prices matter.",
        invariants: [
            "Every consumer spends exactly its income, so each consumer's budget balances.",
            "Total value of excess demand is zero at every price (Walras' law).",
            "Demand for each good is nonnegative at every positive price.",
            "The price of the numeraire stays at one.",
        ],
        correctness:
            "Cobb-Douglas demand is continuous and homogeneous of degree zero in prices, and with both goods normal the excess demand of good 1 decreases as its relative price rises. A decreasing continuous function that is positive at a tiny price and negative at a huge one has a zero in between, and the tâtonnement step moves in the sign of that function, so it converges to the zero for a small enough step. At that price both goods clear because Walras' law forces the second excess demand to zero whenever the first is zero and the numeraire price is positive.",
        complexityRationale:
            "Each round evaluates every consumer's income and demand for both goods, which is O(consumers * goods), and a fixed number of rounds gives the stated time. Storing the consumers and the current allocation is O(consumers * goods).",
        uses: [
            "Teaching general equilibrium and the role of prices",
            "Market-clearing solvers in computational economics",
            "Price adjustment models in agent-based simulation",
        ],
        references: [
            "Walras, Elements of Pure Economics, 1874",
            "Mas-Colell, Whinston, and Green, Microeconomic Theory, 1995",
            "Varian, Microeconomic Analysis, 1992",
        ],
        workedExample:
            "With shares 0.5 and 0.3 for good 1 and endowments (2, 4) and (3, 1), the equilibrium solves 1.9 + 2.3 / p = 5, so p = 0.742. Starting at 1.5 the excess demand is about 1.9 + 1.53 - 5 = -1.57, so the price falls to about 1.19. After a few rounds the price settles near 0.742 and the demand for good 1 equals the total endowment of 5.",
    },
    id: "walrasian-tatonnement",
    name: "Walrasian Tâtonnement",
    category: "game",
    complexity: { time: "O(iterations * consumers * goods)", space: "O(consumers * goods)" },
    defaultInput: { consumers: DEFAULT_CONSUMERS, start: 1.5, step: 0.2, iterations: 10 },
    visualType: "array",
    run,
    pseudocode: [
        "fix good 2 as the numeraire with price 1 and start good 1 at a guess",
        "each consumer earns income by selling its endowment at current prices",
        "each consumer spends a fixed share of income on each good",
        "aggregate demand and subtract total endowment to get excess demand",
        "if excess demand is positive raise the price, if negative lower it",
        "move the price by a step proportional to excess demand",
        "repeat until excess demand is nearly zero",
        "done: report the equilibrium price and allocation",
    ],
};

export default module;
