/**
 * revenue-management-bid-price-dp.ts - Seat Inventory Control by Bid Price.
 *
 * An airline has `capacity` seats left to sell over `periods` remaining
 * booking opportunities. In each period a customer arrives with probability
 * `arrival` and is willing to pay `fare`. Accepting the request earns the fare
 * now but gives up a seat that a later customer might value more; rejecting
 * keeps the seat for the future. The opportunity cost of selling one seat,
 *
 *   bid(t, c) = V(t, c) - V(t, c - 1),
 *
 * is the threshold fare: accept exactly when the offer is at least the bid
 * price. The Bellman recursion is
 *
 *   V(t, c) = (1 - arrival) * V(t + 1, c)
 *             + arrival * max(V(t + 1, c), fare + V(t + 1, c - 1))
 *
 * with V(periods, c) = 0 and V(t, 0) = V(t + 1, 0).
 *
 * Time O(periods * capacity), space O(periods * capacity) for the table shown.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Input {
    capacity?: number;
    periods?: number;
    fare?: number;
    arrival?: number;
}

const DEFAULTS = {
    capacity: 4,
    periods: 6,
    fare: 100,
    arrival: 0.6,
};

function makeCells(
    dp: number[][],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < dp.length; row += 1) {
        const line = dp[row];
        if (!line) continue;
        for (let col = 0; col < line.length; col += 1) {
            const value = line[col];
            if (value === undefined) continue;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: String(Math.round(value * 100) / 100),
                value,
                state: states.get(`${row},${col}`) ?? "unvisited",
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

function normalize(input: unknown): Required<Input> {
    const task = (input as Input | null) ?? {};
    return {
        capacity: Math.max(1, Math.min(6, Math.floor(task.capacity ?? DEFAULTS.capacity))),
        periods: Math.max(1, Math.min(8, Math.floor(task.periods ?? DEFAULTS.periods))),
        fare: Math.max(1, task.fare ?? DEFAULTS.fare),
        arrival: Math.max(0, Math.min(1, task.arrival ?? DEFAULTS.arrival)),
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { capacity, periods, fare, arrival } = normalize(input);
    const values: number[][] = Array.from(
        { length: periods + 1 },
        () => new Array<number>(capacity + 1).fill(0),
    );
    const sell: boolean[][] = Array.from(
        { length: periods + 1 },
        () => new Array<boolean>(capacity + 1).fill(false),
    );
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(values),
        edges: [],
        description: `Sell ${capacity} seats over ${periods} periods, each offer worth ${fare} with arrival chance ${arrival}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { periods, capacity, fare, arrival },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(
            values,
            new Map<string, EntityState>(
                Array.from({ length: capacity + 1 }, (_v, c) => [`${periods},${c}`, "sorted"] as [string, EntityState]),
            ),
        ),
        edges: [],
        description: "Terminal row: with no periods left, every remaining seat is worth zero.",
        codeLineNumber: 1,
        layout: "grid",
        meta: { periods, capacity },
    };
    step += 1;

    for (let t = periods - 1; t >= 0; t -= 1) {
        yield {
            stepNumber: step,
            entities: makeCells(values),
            edges: [],
            description: `Period ${t}: value each seat count using the already-solved period ${t + 1}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { period: t },
        };
        step += 1;

        for (let c = 0; c <= capacity; c += 1) {
            yield {
                stepNumber: step,
                entities: makeCells(values, new Map<string, EntityState>([[`${t},${c}`, "comparing"]])),
                edges: [],
                description: `Value V[${t}][${c}]: ${c} seats remaining with ${t} periods to go.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { period: t, capacity: c },
            };
            step += 1;

            const reject = values[t + 1]?.[c] ?? 0;
            yield {
                stepNumber: step,
                entities: makeCells(
                    values,
                    new Map<string, EntityState>([
                        [`${t},${c}`, "active"],
                        [`${t + 1},${c}`, "active"],
                    ]),
                ),
                edges: [],
                description: `Reject: keep the seat and earn ${Math.round(reject * 100) / 100} later.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: { period: t, capacity: c, reject },
            };
            step += 1;

            const accept = c === 0
                ? reject
                : arrival * (fare + (values[t + 1]?.[c - 1] ?? 0)) + (1 - arrival) * reject;
            yield {
                stepNumber: step,
                entities: makeCells(
                    values,
                    new Map<string, EntityState>([
                        [`${t},${c}`, "active"],
                        [`${t + 1},${Math.max(0, c - 1)}`, "active"],
                    ]),
                ),
                edges: [],
                description: c === 0
                    ? `Accept: no seat is left to sell, so the value stays at ${Math.round(accept * 100) / 100}.`
                    : `Accept: fare ${fare} plus the value of ${c - 1} seats, expected ${Math.round(accept * 100) / 100}.`,
                codeLineNumber: 5,
                layout: "grid",
                meta: { period: t, capacity: c, accept },
            };
            step += 1;

            values[t]![c] = Math.max(reject, accept);
            sell[t]![c] = c > 0 && accept > reject;
            const bid = c > 0 ? (values[t]?.[c] ?? 0) - (values[t]?.[c - 1] ?? 0) : 0;
            yield {
                stepNumber: step,
                entities: makeCells(values, new Map<string, EntityState>([[`${t},${c}`, "sorted"]])),
                edges: [],
                description: `V[${t}][${c}] = ${Math.round((values[t]?.[c] ?? 0) * 100) / 100}; bid price for one more seat is ${Math.round(bid * 100) / 100}.`,
                codeLineNumber: 6,
                layout: "grid",
                meta: { period: t, capacity: c, value: values[t]?.[c] ?? 0, bidPrice: bid },
            };
            step += 1;
        }
    }

    const plan: string[] = [];
    let seats = capacity;
    for (let t = 0; t < periods; t += 1) {
        if (sell[t]?.[seats]) {
            plan.push(`sell at ${t}`);
            seats -= 1;
        } else {
            plan.push(`hold at ${t}`);
        }
    }
    const answer = values[0]?.[capacity] ?? 0;
    const finalBid = capacity > 0 ? (values[0]?.[capacity] ?? 0) - (values[0]?.[capacity - 1] ?? 0) : 0;
    yield {
        stepNumber: step,
        entities: makeCells(values, new Map<string, EntityState>([[`0,${capacity}`, "sorted"]])),
        edges: [],
        description: `Optimal expected revenue ${Math.round(answer * 100) / 100}; opening bid price ${Math.round(finalBid * 100) / 100}; policy ${plan.join(", ")}.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: { answer, bidPrice: finalBid, plan },
    };
}

const module: AlgorithmModule = {
    id: "revenue-management-bid-price-dp",
    name: "Revenue Management Bid Price DP",
    category: "dynamic-programming",
    complexity: { time: "O(T\u00b7C)", space: "O(T\u00b7C)" },
    defaultInput: {
        capacity: DEFAULTS.capacity,
        periods: DEFAULTS.periods,
        fare: DEFAULTS.fare,
        arrival: DEFAULTS.arrival,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "set up V with a row per period plus a terminal row and a column per remaining seat",
        "terminal row: V[periods][c] <- 0 for every c",
        "for period t from last to first",
        "for remaining seats c from 0 to capacity",
        "reject <- V[t+1][c]",
        "accept <- arrival*(fare + V[t+1][c-1]) + (1-arrival)*V[t+1][c], or reject when c = 0",
        "V[t][c] <- max(reject, accept); bid price <- V[t][c] - V[t][c-1]",
        "report V[0][capacity] and reconstruct the accept-or-reject policy",
    ],
    education: {
        intuition:
            "A seat sold now cannot be sold later, so the true cost of a sale is the future revenue given up. The DP prices every (period, seats) state; the gap between neighboring capacity states is the bid price, the smallest fare worth accepting. As seats run out the bid price rises, which is exactly why early low fares are accepted and late high fares are protected.",
        invariants: [
            "V[t][c] is the maximum expected revenue from periods t..T-1 with c seats left.",
            "V[t][0] equals V[t+1][0] because no seat can be sold.",
            "V[t][c] is nondecreasing in c, so every bid price is nonnegative.",
        ],
        correctness:
            "At each state the next arrival either does not happen, in which case the value is V[t+1][c], or it happens and the only choices are reject, worth V[t+1][c], and accept, worth fare + V[t+1][c-1]. These cases are exhaustive and disjoint, so the maximum is the true optimum. The terminal row is correct by definition, and backward induction from T to 0 proves every entry; the stored decision reconstructs an optimal policy.",
        complexityRationale:
            "There are (T+1)(C+1) states and each one compares two actions in constant time, giving O(T*C) time. The value table has the same size, so space is O(T*C); only one row is needed to compute the answer, but all rows are kept for display and reconstruction.",
        uses: [
            "Airline seat inventory and fare-class protection",
            "Hotel room and rental capacity allocation",
            "Freight and advertising impression control",
            "A compact example of an accept-or-reject Markov decision process",
        ],
        references: [
            "Talluri and van Ryzin, The Theory and Practice of Revenue Management, Springer, 2004",
            "Bertsekas, Dynamic Programming and Optimal Control, Volume 1, Athena Scientific",
            "Littlewood, Forecasting and control of passenger bookings, AGIFORS Symposium, 1972",
        ],
        workedExample:
            "With one period, two seats, fare 100, and arrival chance 0.5, rejecting is worth 0 and accepting is worth 0.5*(100 + 0) = 50, so V = 50 and the bid price is 50. Adding a second period raises the bid price at one seat, which teaches the DP to protect the last seat for a later, possibly better offer.",
    },
};

export default module;
