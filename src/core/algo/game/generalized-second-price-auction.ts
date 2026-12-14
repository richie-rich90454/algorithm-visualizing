/**
 * generalized-second-price-auction.ts - Generalized Second-Price Auction
 *
 * Sponsored search sells several ad slots with decreasing click-through
 * rates. Bidders state a bid per click; the auction ranks them by bid and
 * assigns the best slot to the highest bidder. Each winner pays, per click,
 * the bid of the bidder just below her, so the price of a slot is set by the
 * competition rather than by the winner's own bid. Unlike the single-item
 * Vickrey auction, this rule is not truthful: a bidder can sometimes gain by
 * shading her bid, which is why real systems study equilibrium bidding.
 *
 * Time O(n log n) to rank the bids; space O(n).
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface AuctionInput {
    bidders?: string[];
    bids?: number[];
    values?: number[];
    clickRates?: number[];
}

const DEFAULT_BIDS = [10, 7, 4];
const DEFAULT_VALUES = [12, 8, 3];
const DEFAULT_RATES = [0.5, 0.3, 0.1];

function numbers(raw: unknown, fallback: number[], length: number): number[] {
    if (!Array.isArray(raw) || raw.length === 0) return fallback.slice(0, length);
    return Array.from({ length }, (_, index) => {
        const value = Number(raw[index]);
        return Number.isFinite(value) && value >= 0 ? value : 0;
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as AuctionInput | null) ?? {};
    const n =
        Array.isArray(task.bids) && task.bids.length > 0
            ? Math.min(8, task.bids.length)
            : DEFAULT_BIDS.length;
    const names =
        Array.isArray(task.bidders) && task.bidders.length >= n
            ? task.bidders.slice(0, n).map((name) => String(name))
            : Array.from({ length: n }, (_, index) => `B${index}`);
    const bids = numbers(task.bids, DEFAULT_BIDS, n);
    const values = numbers(task.values, DEFAULT_VALUES, n);
    const rates = numbers(task.clickRates, DEFAULT_RATES, n).map((rate) => Math.min(1, rate));

    const order = bids
        .map((bid, index) => ({ bid, index }))
        .sort((a, b) => b.bid - a.bid || a.index - b.index);
    const slots = Math.min(n, rates.length);
    const assignment: number[] = Array.from(
        { length: slots },
        (_, slot) => order[slot]?.index ?? -1,
    );
    const prices: number[] = Array.from({ length: slots }, (_, slot) => order[slot + 1]?.bid ?? 0);
    const utilities: number[] = Array.from({ length: n }, () => 0);
    for (let slot = 0; slot < slots; slot += 1) {
        const bidder = assignment[slot] ?? -1;
        if (bidder >= 0)
            utilities[bidder] = (rates[slot] ?? 0) * ((values[bidder] ?? 0) - (prices[slot] ?? 0));
    }
    const revenue = prices.reduce((sum, price, slot) => sum + price * (rates[slot] ?? 0), 0);

    const truthfulOrder = values
        .map((value, index) => ({ bid: value, index }))
        .sort((a, b) => b.bid - a.bid || a.index - b.index);
    const truthfulUtility: number[] = Array.from({ length: n }, () => 0);
    for (let slot = 0; slot < Math.min(slots, n); slot += 1) {
        const bidder = truthfulOrder[slot]?.index ?? -1;
        const price = truthfulOrder[slot + 1]?.bid ?? 0;
        if (bidder >= 0)
            truthfulUtility[bidder] = (rates[slot] ?? 0) * ((values[bidder] ?? 0) - price);
    }

    const entities = (highlight: number, final: boolean): VisualEntity[] => {
        const cells: VisualEntity[] = [];
        for (let index = 0; index < n; index += 1) {
            const slot = assignment.indexOf(index);
            const rows: Array<[number, string, EntityState]> = [
                [0, names[index] ?? `B${index}`, index === highlight ? "comparing" : "unvisited"],
                [1, `bid ${bids[index] ?? 0}`, "visited"],
                [
                    2,
                    slot >= 0 ? `slot ${slot}` : "no slot",
                    slot >= 0 ? (final ? "sorted" : "highlight") : "idle",
                ],
                [3, slot >= 0 ? `pay ${(prices[slot] ?? 0).toFixed(2)}` : "-", "idle"],
                [
                    4,
                    `util ${(utilities[index] ?? 0).toFixed(2)}`,
                    (utilities[index] ?? 0) > 0 ? "visited" : "idle",
                ],
            ];
            for (const [row, label, state] of rows) {
                cells.push({
                    id: `cell-${index}-${row}`,
                    type: "cell" as const,
                    label,
                    value:
                        row === 1
                            ? (bids[index] ?? 0)
                            : row === 2
                              ? slot
                              : row === 3
                                ? slot >= 0
                                    ? (prices[slot] ?? 0)
                                    : 0
                                : row === 4
                                  ? (utilities[index] ?? 0)
                                  : index,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: {
                        row,
                        col: index,
                        bidder: index,
                        slot,
                        bid: bids[index] ?? 0,
                        value: values[index] ?? 0,
                        utility: utilities[index] ?? 0,
                    },
                });
            }
        }
        return cells;
    };

    const meta = (extra: Record<string, number | string | number[] | boolean> = {}) => ({
        bidders: n,
        slots,
        bids: [...bids],
        values: [...values],
        clickRates: [...rates],
        assignment: [...assignment],
        prices: [...prices],
        utilities: [...utilities],
        truthfulUtility: [...truthfulUtility],
        revenue,
        ...extra,
    });

    let step = 0;
    yield {
        stepNumber: step,
        entities: entities(-1, false),
        edges: [],
        description: `${n} bidders compete for ${slots} slots with click rates ${rates.slice(0, slots).join(", ")}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: meta(),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: entities(-1, false),
        edges: [],
        description: `Ranked bids: ${order.map((entry) => `${names[entry.index]}=${entry.bid}`).join(" > ")}.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: meta({ order: order.map((entry) => entry.index) }),
    };
    step += 1;

    for (let slot = 0; slot < slots; slot += 1) {
        const bidder = assignment[slot] ?? -1;
        yield {
            stepNumber: step,
            entities: entities(bidder, false),
            edges: [],
            description: `Slot ${slot} with click rate ${rates[slot]} goes to ${names[bidder] ?? "nobody"} for a bid of ${bids[bidder] ?? 0}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: meta({ slot, winner: bidder }),
        };
        step += 1;
    }

    for (let slot = 0; slot < slots; slot += 1) {
        const bidder = assignment[slot] ?? -1;
        yield {
            stepNumber: step,
            entities: entities(bidder, false),
            edges: [],
            description: `Slot ${slot} charges ${names[bidder] ?? "nobody"} the next bid of ${(prices[slot] ?? 0).toFixed(2)} per click.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: meta({ slot, price: prices[slot] ?? 0 }),
        };
        step += 1;
    }

    for (let index = 0; index < n; index += 1) {
        yield {
            stepNumber: step,
            entities: entities(index, false),
            edges: [],
            description: `${names[index]} earns ${(utilities[index] ?? 0).toFixed(2)} in surplus after paying the next bid.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: meta({ bidder: index, utility: utilities[index] ?? 0 }),
        };
        step += 1;
    }

    let deviations = 0;
    for (let index = 0; index < n; index += 1) {
        const gain = (truthfulUtility[index] ?? 0) - (utilities[index] ?? 0);
        if (gain > 1e-9) deviations += 1;
        yield {
            stepNumber: step,
            entities: entities(index, false),
            edges: [],
            description: `${names[index]}: surplus ${(utilities[index] ?? 0).toFixed(2)} now versus ${(truthfulUtility[index] ?? 0).toFixed(2)} from bidding the true value${gain > 1e-9 ? ", so shading pays" : ", so truthful bidding is at least as good"}.`,
            codeLineNumber: 5,
            layout: "grid",
            meta: meta({ bidder: index, truthfulUtility: truthfulUtility[index] ?? 0, gain }),
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: entities(-1, true),
        edges: [],
        description: `Allocation ${assignment.map((bidder, slot) => `${names[bidder]}@${slot}`).join(", ")} yields revenue ${revenue.toFixed(2)}; ${deviations} bidders could gain by bidding truthfully.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: meta({ deviations, truthfulEquilibrium: deviations === 0 }),
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Several advertisers want the few ad slots on a page, and higher slots get more clicks. Rank advertisers by bid and hand out slots in that order. A winner pays the bid of the advertiser just below her, per click, so the price reflects the competition she displaced rather than what she said she would pay.",
        invariants: [
            "Bidders are assigned to slots in nonincreasing order of their bids.",
            "A winner's per-click payment is the next lower bid, never her own.",
            "The last filled slot has no lower rival, so its price is the reserve of zero.",
        ],
        correctness:
            "Sorting the bids and matching the sorted list to the sorted click rates maximizes the sum of bid times click rate among all assignments, because the two lists are oppositely ordered and any crossing pair can be swapped without reducing the total. The payment rule then charges each winner the externality-like next bid. This is exactly the generalized second-price rule; it differs from VCG because the payment depends on the next bid rather than on the welfare lost by the winner, which is why truthful bidding is not generally dominant.",
        complexityRationale:
            "Ranking n bids costs O(n log n) comparisons, and the slot assignment, payments, and utilities are each a linear pass, so the whole auction is O(n log n) time. Storing bids, values, rates, and per-bidder results uses O(n) space.",
        uses: [
            "Sponsored search and display advertising auctions",
            "Marketplace ranking where positions have different conversion rates",
            "Studying strategic bidding and revenue in multi-slot auctions",
        ],
        references: [
            "Edelman, Ostrovsky, and Schwarz, Internet Advertising and the Generalized Second-Price Auction (2007)",
            "Varian, Position Auctions (2007)",
            "Krishna, Auction Theory (2009)",
        ],
        workedExample:
            "Bids 10, 7, 4 with click rates 0.5, 0.3, 0.1 and values 12, 8, 3. The order is bidder 0, then 1, then 2, so bidder 0 pays 7 per click and earns 0.5 times 5 equals 2.5, bidder 1 pays 4 and earns 0.3 times 4 equals 1.2, and bidder 2 pays 0 and earns 0.3. If everyone bid their true values the order is unchanged but bidder 0 would earn only 2.0 while bidder 1 would earn 1.5, showing that shading helps one bidder and hurts another.",
    },
    id: "generalized-second-price-auction",
    name: "Generalized Second-Price Auction",
    category: "game",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: {
        bidders: ["B0", "B1", "B2"],
        bids: DEFAULT_BIDS,
        values: DEFAULT_VALUES,
        clickRates: DEFAULT_RATES,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read each bidder's value per click and sealed bid",
        "sort bidders by bid, breaking ties by index",
        "assign the highest bidder to the highest click-through slot",
        "charge each slot the next lower bid per click",
        "compute surplus as clicks times value minus price",
        "compare each bidder's surplus with bidding the true value",
        "done: report allocation, payments, and revenue",
    ],
};

export default module;
