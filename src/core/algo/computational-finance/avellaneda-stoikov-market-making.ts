/**
 * avellaneda-stoikov-market-making.ts - Avellaneda-Stoikov Market Making
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A market maker quotes a bid and an ask around a fair price and earns the
 * spread, but every fill changes inventory, which carries risk. Avellaneda and
 * Stoikov solve the resulting trade-off with risk aversion gamma, volatility
 * sigma, time left tau, and order-arrival decay kappa:
 *
 *   reservation price  r = s - q · gamma · sigma^2 · tau
 *   optimal half-spread h = (gamma · sigma^2 · tau + (2 / gamma) · ln(1 + gamma / kappa)) / 2
 *   bid = r - h,   ask = r + h
 *
 * The reservation price tilts away from the quote that would grow a long or
 * short position: a long book (q > 0) lowers both quotes to encourage selling.
 * The spread widens as time runs out and as risk aversion or volatility rises.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps) - constant work per quoting step
 *   Space: O(steps) for the recorded quotes and inventory
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per time step, labeled with the inventory after that step.
 *   - The current step is YELLOW (comparing); past steps are GREEN (sorted).
 *   - meta carries the mid, reservation price, bid, ask, inventory, and PnL.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    mids?: number[];
    sigma?: number;
    horizon?: number;
    gamma?: number;
    kappa?: number;
    initialInventory?: number;
}

const DEFAULT_MIDS = [100, 101, 101.5, 100, 99, 98.5, 99, 100, 100.5];

const DEFAULTS = {
    sigma: 1,
    horizon: 1,
    gamma: 0.1,
    kappa: 1.5,
    initialInventory: 0,
};

function clampNumber(value: unknown, fallback: number, min: number, max: number): number {
    return typeof value === "number" && Number.isFinite(value)
        ? Math.max(min, Math.min(max, value))
        : fallback;
}

const round6 = (value: number): number => Number(value.toFixed(6));

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const mids =
        Array.isArray(task.mids) && task.mids.length >= 2
            ? task.mids
                  .map(Number)
                  .filter((v) => Number.isFinite(v))
                  .slice(0, 40)
            : [...DEFAULT_MIDS];
    const path = mids.length >= 2 ? mids : [...DEFAULT_MIDS];
    const sigma = clampNumber(task.sigma, DEFAULTS.sigma, 0.01, 10);
    const horizon = clampNumber(task.horizon, DEFAULTS.horizon, 0.01, 10);
    const gamma = clampNumber(task.gamma, DEFAULTS.gamma, 0.01, 5);
    const kappa = clampNumber(task.kappa, DEFAULTS.kappa, 0.01, 10);
    const steps = path.length - 1;

    let inventory = Math.trunc(
        clampNumber(task.initialInventory, DEFAULTS.initialInventory, -10, 10),
    );
    let cash = 0;
    const bidHistory: number[] = [];
    const askHistory: number[] = [];
    const reservationHistory: number[] = [];
    const spreadHistory: number[] = [];
    const inventoryHistory: number[] = [inventory];
    const pnlHistory: number[] = [0];
    let step = 0;
    let current = -1;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = Array.from({ length: steps }, (_unused, index) => {
            const value = inventoryHistory[index] ?? 0;
            let state: EntityState = "idle";
            if (index === current) state = "comparing";
            else if (index < current) state = "sorted";
            return {
                id: `step-${index}`,
                type: "bar" as const,
                label: String(value),
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: Math.abs(value),
                metadata: { index, inventory: value },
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
                inventory,
                cash: round6(cash),
                mids: [...path],
                bid: bidHistory.map(round6),
                ask: askHistory.map(round6),
                reservation: reservationHistory.map(round6),
                spread: spreadHistory.map(round6),
                inventoryHistory: [...inventoryHistory],
                pnlHistory: pnlHistory.map(round6),
                ...extra,
            },
        };
    };

    yield frame(
        `Read ${steps} step(s) of mid prices from ${path[0]}, with gamma ${gamma}, sigma ${sigma}, kappa ${kappa}, horizon ${horizon}.`,
        0,
    );

    for (let t = 0; t < steps; t += 1) {
        current = t;
        yield frame(`Step ${t}: quote around the mid ${path[t]}.`, 1, { t });

        const tau = (horizon * (steps - t)) / steps;
        yield frame(`Time left tau = ${tau.toFixed(4)}.`, 2, { tau: round6(tau) });

        const reservation = (path[t] as number) - inventory * gamma * sigma * sigma * tau;
        yield frame(
            `Reservation price r = ${path[t]} - ${inventory}·${gamma}·${sigma}^2·${tau.toFixed(4)} = ${reservation.toFixed(4)}.`,
            3,
            { reservation: round6(reservation) },
        );

        const halfSpread =
            (gamma * sigma * sigma * tau + (2 / gamma) * Math.log(1 + gamma / kappa)) / 2;
        yield frame(`Optimal half-spread h = ${halfSpread.toFixed(4)}.`, 4, {
            halfSpread: round6(halfSpread),
        });

        const bid = reservation - halfSpread;
        const ask = reservation + halfSpread;
        bidHistory.push(bid);
        askHistory.push(ask);
        reservationHistory.push(reservation);
        spreadHistory.push(ask - bid);
        yield frame(`Quote bid ${bid.toFixed(4)} and ask ${ask.toFixed(4)}.`, 4, {
            bid: round6(bid),
            ask: round6(ask),
        });

        const next = path[t + 1] as number;
        yield frame(`Mid advances from ${path[t]} to ${next}.`, 4, { next });

        if (next >= ask) {
            inventory -= 1;
            cash += ask;
            yield frame(
                `Mid ${next} reaches the ask: sold at ${ask.toFixed(4)}, inventory ${inventory}.`,
                4,
                {
                    fill: "sell",
                    price: round6(ask),
                },
            );
        } else if (next <= bid) {
            inventory += 1;
            cash -= bid;
            yield frame(
                `Mid ${next} reaches the bid: bought at ${bid.toFixed(4)}, inventory ${inventory}.`,
                4,
                {
                    fill: "buy",
                    price: round6(bid),
                },
            );
        } else {
            yield frame(
                `Mid ${next} stays inside the quotes: no fill, inventory ${inventory}.`,
                4,
                {
                    fill: "none",
                },
            );
        }

        inventoryHistory.push(inventory);
        pnlHistory.push(cash + inventory * next);
    }

    current = -1;
    const pnl = cash + inventory * (path[path.length - 1] as number);
    yield frame(
        `Done: inventory ${inventory}, cash ${cash.toFixed(4)}, mark-to-market PnL ${pnl.toFixed(4)}.`,
        5,
        { finalInventory: inventory, pnl: round6(pnl) },
    );
}

const module: AlgorithmModule = {
    id: "avellaneda-stoikov-market-making",
    name: "Avellaneda-Stoikov Market Making",
    category: "computational-finance",
    complexity: { time: "O(steps)", space: "O(steps)" },
    defaultInput: {
        mids: [...DEFAULT_MIDS],
        sigma: DEFAULTS.sigma,
        horizon: DEFAULTS.horizon,
        gamma: DEFAULTS.gamma,
        kappa: DEFAULTS.kappa,
        initialInventory: DEFAULTS.initialInventory,
    },
    visualType: "array",
    run,
    pseudocode: [
        "read the mid-price path, sigma, horizon T, gamma, kappa, and the initial inventory q",
        "for each quoting step t",
        "tau <- T · (steps - t) / steps, the time left",
        "r <- s - q · gamma · sigma^2 · tau, the reservation price",
        "h <- (gamma · sigma^2 · tau + (2 / gamma) · ln(1 + gamma / kappa)) / 2; quote bid <- r - h and ask <- r + h; advance the mid price s to the next value; if s >= ask then sell (q <- q - 1); if s <= bid then buy (q <- q + 1)",
        "done: report the final inventory, cash, and PnL",
    ],
    education: {
        intuition:
            "The maker wants to sit in the middle and collect the spread, but being filled leaves it holding a position it did not choose. The reservation price is the fair value adjusted for that position: long inventory lowers it so the maker is keener to sell, short inventory raises it. The optimal spread balances income per trade against the risk of holding inventory as the horizon shrinks, so it widens when volatility, risk aversion, or time remaining is larger.",
        invariants: [
            "The bid is below the reservation price, which is below the ask.",
            "The spread is positive whenever gamma and kappa are positive.",
            "A long inventory shifts both quotes down relative to the mid.",
            "Inventory changes by exactly one on each fill and not otherwise.",
        ],
        correctness:
            "The reservation price and spread are the closed-form maximizers of the exponential-utility objective under the assumed Poisson fill intensity exp(-kappa·(quote distance)). Differentiating that objective with respect to the two quote distances gives r = s - q·gamma·sigma^2·tau and a symmetric half-spread h. Because the mid path is fixed and the fill rule is deterministic (a fill exactly when the next mid crosses a quote), the recorded inventory and cash are exact functions of the input, and the mark-to-market PnL is cash plus inventory times the current mid.",
        complexityRationale:
            "Each step evaluates a handful of arithmetic expressions regardless of the path length, so the time is linear in the steps. Storing the quote and inventory history costs one entry per step.",
        uses: [
            "Optimal quoting in electronic market making",
            "Inventory risk management for liquidity providers",
            "Baseline model for reinforcement-learning agents in trading",
            "Teaching stochastic control in finance",
        ],
        references: [
            "M. Avellaneda and S. Stoikov, High-frequency trading in a limit order book, Quantitative Finance 8 (2008)",
            "F. Guilbaud, Optimal high-frequency market-making, portfolio choice and inventory",
            "A. Cartea, S. Jaimungal, J. Penalva, Algorithmic and High-Frequency Trading, Cambridge University Press",
        ],
        workedExample:
            "With mid 100, gamma 0.1, sigma 1, tau 1, kappa 1.5 and inventory 0, the half-spread is (0.1 + 20·ln(1.0667))/2 ≈ 0.695, so the quotes are about 99.305 and 100.695. A next mid of 101 crosses the ask and the maker sells one unit, leaving inventory -1. The next reservation price rises above the mid because a short position wants to buy back, which is exactly the inventory correction.",
    },
};

export default module;
