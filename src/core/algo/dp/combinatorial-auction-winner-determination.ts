/**
 * combinatorial-auction-winner-determination.ts - Combinatorial Auction DP
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A seller has n items and a list of bids, each bid naming a subset of the
 * items and a price. The winner-determination problem picks a set of pairwise
 * disjoint bids with maximum total price. With few items, a subset DP solves it:
 *
 *   dp[mask] = max over bids b inside mask of price(b) + dp[mask \ b]
 *
 * and also allowing an item to go unsold. The answer is dp[all items].
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^n · m) for n items and m bids
 *   Space: O(2^n) for the value and choice tables
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Items are grid cells; items in the current mask are BLUE (active).
 *   - Items of the winning bid so far are YELLOW (comparing).
 *   - Items sold in the final allocation are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every mask is reachable by leaving items unsold, so dp is always finite.
 *   - A bid only competes for a mask when all of its items lie inside it.
 *   - The choice table reconstructs one optimal allocation.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Bid {
    items: number[];
    price: number;
}

const DEFAULT_BIDS: Bid[] = [
    { items: [0, 1], price: 6 },
    { items: [1, 2], price: 7 },
    { items: [0], price: 4 },
    { items: [2, 3], price: 5 },
    { items: [3, 4], price: 8 },
    { items: [0, 2, 4], price: 10 },
    { items: [1, 3], price: 6 },
    { items: [4], price: 3 },
];

function makeItems(n: number, mask: number, winning: number): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let item = 0; item < n; item += 1) {
        const inMask = (mask & (1 << item)) !== 0;
        const inBid = (winning & (1 << item)) !== 0;
        let state: EntityState = "idle";
        if (inBid) state = "comparing";
        else if (inMask) state = "active";
        entities.push({
            id: `item-${item}`,
            type: "cell",
            label: `${item + 1}`,
            value: item,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { item, inMask, inBid },
        });
    }
    return entities;
}

function bidsMeta(bids: Bid[]): MetaValue {
    return bids.map((bid) => ({ items: bid.items, price: bid.price }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { items?: number; bids?: Bid[] } | null) ?? {};
    const n =
        Number.isInteger(task.items) && (task.items ?? 0) >= 1 && (task.items ?? 0) <= 8
            ? (task.items as number)
            : 5;
    const raw = Array.isArray(task.bids) && task.bids.length > 0 ? task.bids : DEFAULT_BIDS;
    const bids: Bid[] = raw
        .map((bid) => ({
            items: (bid.items ?? []).filter((item) => Number.isInteger(item) && item >= 0 && item < n),
            price: Math.max(0, Math.round(bid.price ?? 0)),
        }))
        .filter((bid) => bid.items.length > 0);
    const bidMask = bids.map((bid) => bid.items.reduce((mask, item) => mask | (1 << item), 0));

    const size = 1 << n;
    const dp = new Array<number>(size).fill(-1);
    dp[0] = 0;
    const pick = new Array<number>(size).fill(-1);

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeItems(n, 0, 0),
        edges: [],
        description: `${n} items and ${bids.length} bids to allocate.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { n, bids: bidsMeta(bids) },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: makeItems(n, 0, 0),
        edges: [],
        description: "The empty subset earns 0; nothing else is known yet.",
        codeLineNumber: 1,
        layout: "grid",
        meta: { n, dp0: 0 },
    };
    step += 1;

    for (let mask = 1; mask < size; mask += 1) {
        const low = mask & -mask;
        let best = dp[mask ^ low] ?? 0;
        let bestBid = -1;
        yield {
            stepNumber: step,
            entities: makeItems(n, mask, 0),
            edges: [],
            description: `Subset ${mask.toString(2).padStart(n, "0")}: consider the bids inside it.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { n, mask },
        };
        step += 1;
        yield {
            stepNumber: step,
            entities: makeItems(n, mask, 0),
            edges: [],
            description: `Leave item ${Math.log2(low) + 1} unsold: best starts at ${best}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { n, mask, best },
        };
        step += 1;

        let eligible = 0;
        for (let b = 0; b < bids.length; b += 1) {
            const bm = bidMask[b] ?? 0;
            if ((bm & mask) !== bm) continue;
            eligible += 1;
        }
        if (eligible > 0) {
            yield {
                stepNumber: step,
                entities: makeItems(n, mask, 0),
                edges: [],
                description: `${eligible} bids fit inside this subset.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: { n, mask, eligible },
            };
            step += 1;
        }
        for (let b = 0; b < bids.length; b += 1) {
            const bm = bidMask[b] ?? 0;
            if ((bm & mask) !== bm) continue;
            const bid = bids[b];
            const candidate = (bid?.price ?? 0) + (dp[mask ^ bm] ?? 0);
            if (candidate <= best) continue;
            best = candidate;
            bestBid = b;
            yield {
                stepNumber: step,
                entities: makeItems(n, mask, bm),
                edges: [],
                description: `Bid ${b + 1} (${bid?.items.map((i) => i + 1).join(", ")}) gives ${bid?.price} + ${
                    dp[mask ^ bm] ?? 0
                } = ${candidate}.`,
                codeLineNumber: 5,
                layout: "grid",
                meta: { n, mask, bid: b, candidate },
            };
            step += 1;
            yield {
                stepNumber: step,
                entities: makeItems(n, mask, bm),
                edges: [],
                description: `New best for this subset: ${best}.`,
                codeLineNumber: 6,
                layout: "grid",
                meta: { n, mask, bid: b, best },
            };
            step += 1;
        }
        dp[mask] = best;
        pick[mask] = bestBid;
        yield {
            stepNumber: step,
            entities: makeItems(n, mask, bestBid >= 0 ? (bidMask[bestBid] ?? 0) : 0),
            edges: [],
            description: `dp[${mask.toString(2).padStart(n, "0")}] = ${best}.`,
            codeLineNumber: 7,
            layout: "grid",
            meta: { n, mask, best, bid: bestBid },
        };
        step += 1;
    }

    const full = size - 1;
    let remaining = full;
    let winning = 0;
    const winners: number[] = [];
    while (remaining > 0) {
        const b = pick[remaining] ?? -1;
        if (b >= 0) {
            winners.push(b);
            winning |= bidMask[b] ?? 0;
            remaining ^= bidMask[b] ?? 0;
        } else {
            remaining ^= remaining & -remaining;
        }
    }

    yield {
        stepNumber: step,
        entities: makeItems(n, full, winning),
        edges: [],
        description: `Optimal allocation: bids ${winners.map((b) => b + 1).join(", ")} for revenue ${
            dp[full] ?? 0
        }.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: { n, answer: dp[full] ?? 0, winners },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: makeItems(n, full, winning).map((entity) => ({
            ...entity,
            state: "sorted" as EntityState,
        })),
        edges: [],
        description: `Done: the best revenue is ${dp[full] ?? 0}.`,
        codeLineNumber: 8,
        layout: "grid",
        meta: { n, answer: dp[full] ?? 0 },
    };
}

const module: AlgorithmModule = {
    id: "combinatorial-auction-winner-determination",
    name: "Combinatorial Auction Winner Determination",
    category: "dynamic-programming",
    complexity: { time: "O(2^n m)", space: "O(2^n)" },
    defaultInput: { items: 5, bids: DEFAULT_BIDS },
    visualType: "grid",
    run,
    pseudocode: [
        "set up n items and bids, each bid covering a subset at a price",
        "dp[0] <- 0; every other subset starts empty",
        "for each subset mask in increasing order",
        "best <- dp[mask without its lowest item]",
        "for each bid whose items all lie in mask",
        "candidate <- bid price + dp[mask without the bid's items]",
        "if candidate > best: best <- candidate and remember the bid",
        "dp[mask] <- best",
        "done: dp[all items] is the maximum revenue",
    ],
    education: {
        intuition:
            "Bids conflict exactly when they share an item, so a feasible allocation is a set of bids with disjoint item sets. Grouping allocations by the set of items they use makes the problem a DP over subsets: for each subset, either sell part of it to one bid and recurse on the rest, or leave an item unsold.",
        invariants: [
            "dp[mask] is the best revenue using only items inside mask.",
            "Every bid considered for mask lies entirely inside mask.",
            "pick[mask] is a bid that attains dp[mask], or -1 when an item is left unsold.",
        ],
        correctness:
            "For any optimal allocation of mask, look at its lowest item. Either that item is unsold, giving dp[mask without it], or it belongs to some bid b, and the rest of the allocation is an optimal allocation of mask without b's items. The DP tries every such bid and keeps the maximum, so by induction on the mask size it equals the optimum. Since masks only shrink, every subproblem is already solved when needed.",
        complexityRationale:
            "There are 2^n subsets and each scans all m bids, so time is O(2^n m). The value and choice tables each hold 2^n entries, so space is O(2^n).",
        uses: [
            "Spectrum and combinatorial auctions in market design",
            "Weighted set packing in scheduling and resource allocation",
            "A template for subset DP when the item count is small",
        ],
        references: [
            "Rothkopf, Pekeč, and Harstad, Computationally manageable combinatorial auctions, 1998",
            "Cramton, Shoham, and Steinberg, Combinatorial Auctions, 2006",
            "Kellerer, Pferschy, and Pisinger, Knapsack Problems, set packing",
        ],
        workedExample:
            "With five items and the default bids, buying {1,2} for 7 and {4,5} for 8 gives 15, while {1} for 4, {2,3} for 7, and {4,5} for 8 gives 19. The DP confirms 19 is optimal.",
    },
};

export default module;
