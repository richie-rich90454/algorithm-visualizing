/**
 * limit-order-book-matching.ts - Limit Order Book Matching
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A continuous double auction keeps a bid book and an ask book. Each incoming
 * limit order first trades against the best opposite price while that price
 * crosses its limit, then rests. Matching follows price-time priority: the
 * best price wins, and at equal prices the earliest resting order wins. A buy
 * never pays more than its limit, and every trade prints at the resting
 * order's price, which is how exchanges quote the book.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(orders * book + trades), a linear best-price scan per match
 *   Space: O(orders + trades) for the book, the ladder, and the trade log
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The ladder has one column per distinct price, asks on the top row and
 *     bids on the bottom row, with the incoming order in the middle.
 *   - The price being matched is YELLOW (comparing); filled levels are GREEN.
 *   - meta carries the trades, the book, and the remaining quantity.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Order {
    side: "buy" | "sell";
    price: number;
    quantity: number;
}

interface Resting {
    price: number;
    quantity: number;
    seq: number;
}

function parseOrders(value: unknown): Order[] {
    if (!Array.isArray(value)) return [];
    const orders: Order[] = [];
    for (const entry of value) {
        if (!entry || typeof entry !== "object") continue;
        const raw = entry as Partial<Order>;
        const price = Number(raw.price);
        const quantity = Math.trunc(Number(raw.quantity));
        if (
            (raw.side === "buy" || raw.side === "sell") &&
            Number.isFinite(price) &&
            price > 0 &&
            quantity > 0
        ) {
            orders.push({ side: raw.side, price, quantity });
        }
    }
    return orders.slice(0, 12);
}

const DEFAULT_ORDERS: Order[] = [
    { side: "sell", price: 100, quantity: 5 },
    { side: "sell", price: 102, quantity: 3 },
    { side: "buy", price: 101, quantity: 4 },
    { side: "sell", price: 99, quantity: 2 },
    { side: "buy", price: 103, quantity: 5 },
    { side: "buy", price: 98, quantity: 2 },
    { side: "sell", price: 97, quantity: 3 },
];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const parsed = parseOrders((input as { orders?: unknown } | null)?.orders);
    const orders = parsed.length > 0 ? parsed : DEFAULT_ORDERS;
    const prices = [...new Set(orders.map((order) => order.price))].sort((a, b) => a - b);
    const bids: Resting[] = [];
    const asks: Resting[] = [];
    const trades: string[] = [];
    let incoming: { side: "buy" | "sell"; price: number; remaining: number; seq: number } | null =
        null;
    let activePrice: number | null = null;
    let activeRow = -1;
    let stepNumber = 0;

    const bestAsk = (): Resting | null => {
        let best: Resting | null = null;
        for (const order of asks) {
            if (
                !best ||
                order.price < best.price ||
                (order.price === best.price && order.seq < best.seq)
            )
                best = order;
        }
        return best;
    };
    const bestBid = (): Resting | null => {
        let best: Resting | null = null;
        for (const order of bids) {
            if (
                !best ||
                order.price > best.price ||
                (order.price === best.price && order.seq < best.seq)
            )
                best = order;
        }
        return best;
    };
    const remove = (book: Resting[], order: Resting): void => {
        const at = book.indexOf(order);
        if (at >= 0) book.splice(at, 1);
    };
    const levels = (book: Resting[], descending: boolean): string[] => {
        const totals = new Map<number, number>();
        for (const order of book)
            totals.set(order.price, (totals.get(order.price) ?? 0) + order.quantity);
        return [...totals.entries()]
            .sort((a, b) => (descending ? b[0] - a[0] : a[0] - b[0]))
            .map(([price, quantity]) => `${price}x${quantity}`);
    };

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let row = 0; row < 3; row += 1) {
            for (let col = 0; col < prices.length; col += 1) {
                const price = prices[col] as number;
                let label = "-";
                let quantity = 0;
                let kind = "empty";
                if (row === 0) {
                    for (const order of asks) if (order.price === price) quantity += order.quantity;
                    kind = "ask";
                } else if (row === 1) {
                    for (const order of bids) if (order.price === price) quantity += order.quantity;
                    kind = "bid";
                } else if (incoming && incoming.price === price) {
                    quantity = incoming.remaining;
                    kind = incoming.side;
                }
                if (quantity > 0)
                    label =
                        row === 2 ? `${kind === "buy" ? "B" : "S"}${quantity}` : String(quantity);
                let state: EntityState = "idle";
                if (row === activeRow && price === activePrice) state = "comparing";
                else if (quantity > 0) state = "sorted";
                entities.push({
                    id: `ladder-${row}-${col}`,
                    type: "cell" as const,
                    label,
                    value: quantity,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col, price, kind },
                });
            }
        }
        const ask = bestAsk();
        const bid = bestBid();
        return {
            stepNumber: stepNumber++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                prices: prices.slice(),
                asks: levels(asks, false),
                bids: levels(bids, true),
                bestAsk: ask ? ask.price : null,
                bestBid: bid ? bid.price : null,
                trades: trades.slice(),
                tradeCount: trades.length,
                tradedQuantity: trades.reduce((sum, trade) => {
                    const match = / (\d+)@/.exec(trade);
                    return sum + (match ? Number(match[1]) : 0);
                }, 0),
                remaining: incoming ? incoming.remaining : 0,
                incoming: incoming
                    ? `${incoming.side} ${incoming.remaining}@${incoming.price}`
                    : null,
                ...extra,
            },
        };
    };

    yield frame("Initialize an empty bid book and an empty ask book.", 0, {
        orders: orders.length,
    });

    for (let seq = 0; seq < orders.length; seq += 1) {
        const order = orders[seq] as Order;
        let remaining = order.quantity;
        incoming = { side: order.side, price: order.price, remaining, seq };
        yield frame(`Order #${seq} arrives: ${order.side} ${order.quantity}@${order.price}.`, 1, {
            seq,
            side: order.side,
            price: order.price,
        });

        if (order.side === "buy") {
            yield frame(
                `A buy compares its limit ${order.price} with the best ask ${bestAsk()?.price ?? "none"}.`,
                2,
                { seq },
            );
            while (true) {
                const best = bestAsk();
                const canTrade = best !== null && best.price <= order.price && remaining > 0;
                activeRow = 0;
                activePrice = best ? best.price : null;
                yield frame(
                    canTrade
                        ? `Best ask ${best!.price} is at or below ${order.price}: trade.`
                        : `No ask crosses ${order.price}; stop matching.`,
                    3,
                    { seq, bestAsk: best ? best.price : null },
                );
                if (!canTrade || !best) break;
                const fill = Math.min(remaining, best.quantity);
                yield frame(`Fill ${fill} at the resting price ${best.price}.`, 4, {
                    seq,
                    maker: best.seq,
                    price: best.price,
                    fill,
                });
                remaining -= fill;
                best.quantity -= fill;
                incoming.remaining = remaining;
                trades.push(`buy ${fill}@${best.price} (maker #${best.seq})`);
                yield frame(
                    `Reduce both quantities; ${remaining} of the buy remains and ${trades.length} trade(s) are logged.`,
                    4,
                    {
                        seq,
                        maker: best.seq,
                        remaining,
                    },
                );
                if (best.quantity === 0) remove(asks, best);
            }
        } else {
            yield frame(
                `A sell compares its limit ${order.price} with the best bid ${bestBid()?.price ?? "none"}.`,
                4,
                { seq },
            );
            while (true) {
                const best = bestBid();
                const canTrade = best !== null && best.price >= order.price && remaining > 0;
                activeRow = 1;
                activePrice = best ? best.price : null;
                yield frame(
                    canTrade
                        ? `Best bid ${best!.price} is at or above ${order.price}: trade.`
                        : `No bid crosses ${order.price}; stop matching.`,
                    3,
                    { seq, bestBid: best ? best.price : null },
                );
                if (!canTrade || !best) break;
                const fill = Math.min(remaining, best.quantity);
                yield frame(`Fill ${fill} at the resting price ${best.price}.`, 4, {
                    seq,
                    maker: best.seq,
                    price: best.price,
                    fill,
                });
                remaining -= fill;
                best.quantity -= fill;
                incoming.remaining = remaining;
                trades.push(`sell ${fill}@${best.price} (maker #${best.seq})`);
                yield frame(
                    `Reduce both quantities; ${remaining} of the sell remains and ${trades.length} trade(s) are logged.`,
                    4,
                    {
                        seq,
                        maker: best.seq,
                        remaining,
                    },
                );
                if (best.quantity === 0) remove(bids, best);
            }
        }

        if (remaining > 0) {
            const book = order.side === "buy" ? bids : asks;
            book.push({ price: order.price, quantity: remaining, seq });
            yield frame(
                `Insert the remaining ${remaining}@${order.price} with price then time priority.`,
                4,
                {
                    seq,
                    resting: remaining,
                },
            );
        }
        incoming = null;
        activeRow = -1;
        activePrice = null;
    }

    yield frame(
        `Done: ${trades.length} trade(s); the book has ${levels(asks, false).join(", ") || "no asks"} on the ask side and ${levels(bids, true).join(", ") || "no bids"} on the bid side.`,
        5,
        { finalBestAsk: bestAsk()?.price ?? null, finalBestBid: bestBid()?.price ?? null },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Buyers and sellers post limits, and the book keeps them sorted: the lowest ask and the highest bid are the next to trade. An incoming order only cares about the best opposite price, and it keeps trading while that price is acceptable. At the same price, the order that arrived first has already waited longer, so it is served first.",
        invariants: [
            "Every resting order has positive quantity and a unique arrival sequence.",
            "The best ask is the lowest ask price, breaking ties by earliest sequence.",
            "The best bid is the highest bid price, breaking ties by earliest sequence.",
            "A trade prints at the resting order's price and never violates the taker's limit.",
            "At the end the book is uncrossed: the best bid is below the best ask.",
        ],
        correctness:
            "At every match the taker trades with the best opposite order, so no better price is available and no earlier order at that price is skipped, which is exactly price-time priority. The taker's limit is checked before each fill, so no trade violates it, and the fill is the smaller of the two quantities, so neither side goes negative. When a match stops, either the book is empty on that side or the best price no longer crosses, so the remainder can rest without crossing the book.",
        complexityRationale:
            "Finding the best price scans the book, which holds at most one entry per order, so each match decision costs O(book). Each trade removes or shrinks at least one order, so there are O(orders) fills, and building a ladder frame costs O(rows * prices).",
        uses: [
            "Matching engines in stock, futures, and crypto exchanges",
            "Backtesting market-making and execution strategies",
            "Teaching price-time priority and the meaning of a crossed book",
        ],
        references: [
            "L. Harris, Trading and Exchanges: Market Microstructure for Practitioners",
            "M. O'Hara, Market Microstructure Theory",
            "R. Cont, S. Stoikov, and R. Talreja, A Stochastic Model for Order Book Dynamics, Operations Research, 2010",
        ],
        workedExample:
            "Sells of 5 at 100 and 3 at 102 rest, then a buy of 4 at 101 takes 4 from the 100 level and leaves 1 there. A sell of 2 at 99 rests, and a buy of 5 at 103 sweeps it: 2 at 99, 1 at 100, and 2 at 102. A buy of 2 at 98 rests because the best ask is 102, and a final sell of 3 at 97 hits the resting bid of 2 at 98 and leaves 1 resting at 97.",
    },
    id: "limit-order-book-matching",
    name: "Limit Order Book Matching",
    category: "computational-finance",
    complexity: { time: "O(orders * book)", space: "O(orders + trades)" },
    defaultInput: { orders: DEFAULT_ORDERS.map((order) => ({ ...order })) },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize an empty bid book and ask book",
        "for each incoming order in arrival order",
        "if it is a buy, compare its limit with the best ask",
        "while the best opposite price crosses the limit and quantity remains",
        "fill min(remaining, resting quantity) at the resting price; reduce both quantities and record the trade; if it is a sell, match against the best bid in the same way; if quantity remains, insert the order with price then time priority",
        "done: report the trades and the resting book",
    ],
};

export default module;
