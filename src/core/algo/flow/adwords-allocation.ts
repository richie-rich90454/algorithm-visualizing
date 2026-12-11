/**
 * adwords-allocation.ts - AdWords Budgeted Allocation (MSVV)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * In the AdWords problem search queries arrive one at a time and each bidder
 * offers a bid for the query, but a bidder can spend no more than a budget.
 * Assigning every query to the highest bid exhausts a rich bidder too early.
 * The Mehta-Saberi-Vazirani-Vazirani (MSVV) rule multiplies each bid by a
 * balance factor 1 - exp(spend / budget - 1), which falls toward zero as a
 * bidder's budget is consumed. Cheap-to-serve bidders stay attractive longer,
 * giving the online algorithm its 1 - 1/e competitive guarantee.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(Q * B) for Q queries and B bidders
 *   Space: O(Q * B) for the bid table plus O(B) for budgets
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Queries and bidders form a bipartite graph.
 *   - The arriving query is YELLOW (active); eligible bids are ORANGE.
 *   - The winning bid edge is GREEN (sorted), assigned queries CYAN (path).
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Query {
    id?: string;
    bids: Record<string, number>;
}

interface Task {
    bidders?: string[];
    budgets?: number[];
    queries?: Query[];
}

const DEFAULT_BIDDERS = ["x", "y"];
const DEFAULT_BUDGETS = [6, 6];
const DEFAULT_QUERIES: Query[] = [
    { id: "q1", bids: { x: 4, y: 2 } },
    { id: "q2", bids: { x: 4, y: 5 } },
    { id: "q3", bids: { x: 5 } },
    { id: "q4", bids: { y: 3 } },
];

function balance(spend: number, budget: number): number {
    if (budget <= 0) return 0;
    return 1 - Math.exp(spend / budget - 1);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const bidders = Array.isArray(task.bidders) && task.bidders.length > 0 ? task.bidders : DEFAULT_BIDDERS;
    const budgets = bidders.map((_, i) => {
        const raw = task.budgets?.[i] ?? DEFAULT_BUDGETS[i] ?? 10;
        return Math.max(0, Number.isFinite(raw) ? raw : 0);
    });
    const queries = Array.isArray(task.queries) && task.queries.length > 0 ? task.queries : DEFAULT_QUERIES;

    const spend = new Array<number>(bidders.length).fill(0);
    const remaining = budgets.slice();
    const assignments: Array<[string, string]> = [];
    const queryIds = queries.map((query, i) => query.id ?? `q${i + 1}`);
    const assignedQueries = new Set<string>();
    const edgeState = new Map<string, EntityState>();
    const queryState = new Map<string, EntityState>();
    const bidderState = new Map<string, EntityState>();
    let current = "";
    let eligible: string[] = [];
    let chosen = "";
    let revenue = 0;
    let step = 0;

    const edgeId = (query: string, bidder: string): string => `${query}-${bidder}`;

    const frame = (description: string, codeLineNumber: number): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (const bidder of bidders) {
            const index = bidders.indexOf(bidder);
            entities.push({
                id: `bidder-${bidder}`,
                type: "node" as const,
                label: `${bidder} ${spend[index]}/${budgets[index]}`,
                value: spend[index] as number,
                state: bidderState.get(bidder) ?? "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    label: bidder,
                    budget: budgets[index] as number,
                    spend: spend[index] as number,
                    remaining: remaining[index] as number,
                },
            });
        }
        for (const query of queryIds) {
            entities.push({
                id: `query-${query}`,
                type: "node" as const,
                label: query,
                value: query,
                state: queryState.get(query) ?? "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { label: query, assigned: assignedQueries.has(query) },
            });
        }
        const edges: VisualEdge[] = [];
        queries.forEach((query, qi) => {
            const id = queryIds[qi] as string;
            for (const bidder of bidders) {
                const bid = Number(query.bids?.[bidder] ?? 0);
                if (!Number.isFinite(bid) || bid <= 0) continue;
                edges.push({
                    id: `edge-${edgeId(id, bidder)}`,
                    sourceId: `query-${id}`,
                    targetId: `bidder-${bidder}`,
                    label: String(bid),
                    state: edgeState.get(edgeId(id, bidder)) ?? "idle",
                    directed: true,
                });
            }
        });
        const stepNumber = step;
        step += 1;
        return {
            stepNumber,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                revenue,
                assignments: assignments.map(([q, b]) => `${q}:${b}`),
                remaining: remaining.slice(),
                bidders: bidders.length,
                queries: queries.length,
            },
        };
    };

    yield frame(
        `AdWords with ${queries.length} queries and ${bidders.length} bidders; budgets ${bidders.map((b, i) => `${b}=${budgets[i]}`).join(", ")}.`,
        0,
    );

    for (let qi = 0; qi < queries.length; qi += 1) {
        const query = queries[qi] as Query;
        const id = queryIds[qi] as string;
        current = id;
        for (const key of queryState.keys()) queryState.set(key, "unvisited");
        for (const key of bidderState.keys()) bidderState.set(key, "unvisited");
        queryState.set(id, "active");
        yield frame(`Query ${id} arrives online; it must be served now or dropped.`, 1);

        eligible = bidders.filter((bidder) => {
            const bid = Number(query.bids?.[bidder] ?? 0);
            const index = bidders.indexOf(bidder);
            return Number.isFinite(bid) && bid > 0 && (remaining[index] as number) >= bid;
        });
        for (const bidder of eligible) {
            bidderState.set(bidder, "comparing");
            edgeState.set(edgeId(id, bidder), "comparing");
        }
        yield frame(
            eligible.length > 0
                ? `Eligible bidders for ${id}: ${eligible.map((b) => `${b} bids ${query.bids[b]}`).join(", ")}.`
                : `No bidder can afford ${id}; every bid exceeds a remaining budget.`,
            2,
        );

        const scores = eligible.map((bidder) => {
            const index = bidders.indexOf(bidder);
            const bid = Number(query.bids?.[bidder] ?? 0);
            const factor = balance(spend[index] as number, budgets[index] as number);
            return { bidder, bid, factor, score: bid * factor };
        });
        yield frame(
            scores.length > 0
                ? `Balances: ${scores.map((s) => `${s.bidder} ${s.factor.toFixed(3)} → ${s.score.toFixed(3)}`).join(", ")}.`
                : "Balances are undefined because no bidder is eligible.",
            3,
        );

        chosen = "";
        if (scores.length > 0) {
            const best = scores.reduce((a, b) =>
                b.score > a.score + 1e-12 ? b : a,
            );
            chosen = best.bidder;
            bidderState.set(chosen, "active");
            edgeState.set(edgeId(id, chosen), "sorted");
            yield frame(
                `Choose ${chosen}: bid ${best.bid} times balance ${best.factor.toFixed(3)} is the largest score ${best.score.toFixed(3)}.`,
                4,
            );

            const index = bidders.indexOf(chosen);
            const bid = Number(query.bids?.[chosen] ?? 0);
            spend[index] = (spend[index] as number) + bid;
            remaining[index] = Math.max(0, (remaining[index] as number) - bid);
            assignments.push([id, chosen]);
            assignedQueries.add(id);
            queryState.set(id, "path");
            bidderState.set(chosen, "sorted");
            revenue += bid;
            yield frame(
                `Assign ${id} to ${chosen} for ${bid}; it has spent ${spend[index]} of ${budgets[index]}.`,
                5,
            );
        } else {
            queryState.set(id, "visited");
            yield frame(`Skip ${id}; no eligible bidder remains.`, 6);
        }
    }

    yield frame(
        `Done: revenue ${revenue} from ${assignments.length} assignment(s): ${assignments.map(([q, b]) => `${q}:${b}`).join(", ") || "none"}.`,
        7,
    );
}

const module: AlgorithmModule = {
    id: "adwords-allocation",
    name: "AdWords Allocation (MSVV)",
    category: "flow",
    complexity: { time: "O(Q * B)", space: "O(Q * B)" },
    defaultInput: { bidders: DEFAULT_BIDDERS, budgets: DEFAULT_BUDGETS, queries: DEFAULT_QUERIES },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize remaining budgets and total revenue to zero",
        "for each query arriving online",
        "collect bidders that bid on it and still have budget",
        "compute each balance 1 − exp(spend/budget − 1)",
        "choose the bidder with the largest bid times balance",
        "assign the query and subtract its bid from the budget",
        "skip the query when no eligible bidder remains",
        "done: report total revenue and remaining budgets",
    ],
    education: {
        intuition:
            "Serving every query to the highest bidder looks greedy but wastes budgets early. The MSVV rule discounts a bid by how much of the bidder's budget is already spent: a bidder at half budget is still attractive, while one near the limit is heavily discounted. The exponential discount is exactly what the competitive analysis needs, and it keeps the online revenue within a 1 - 1/e factor of the best offline assignment.",
        invariants: [
            "Every bidder's spend never exceeds its budget.",
            "Each query is assigned to at most one bidder.",
            "The balance factor decreases monotonically as spend grows.",
        ],
        correctness:
            "An assignment is feasible by construction because a bidder is eligible only when the remaining budget covers the bid. The competitive guarantee comes from the potential function based on the exponential balances: each assignment increases revenue by the bid while decreasing the potential by at most the same amount scaled by the competitive factor, so the final revenue is at least 1 - 1/e of the offline optimum. The algorithm never revisits a decision, so the scan is a genuine online algorithm.",
        complexityRationale:
            "Each query examines every bidder once to test eligibility, compute a balance, and pick the maximum, for O(Q * B) time. Storing the bid table and per-bidder state uses O(Q * B) and O(B) space respectively.",
        uses: [
            "Online advertising with budgeted bidders",
            "Real-time resource allocation under capacity limits",
            "Online matching with weighted requests",
        ],
        references: [
            "A. Mehta, A. Saberi, U. Vazirani, and V. Vazirani, AdWords and Generalized Online Matching, 2005",
            "N. Buchbinder, K. Jain, and J. Naor, Online Primal-Dual Algorithms for Maximizing Ad-Auctions Revenue, 2007",
        ],
        workedExample:
            "Two bidders each start with budget 6. The first query gets a bid of 4 from x and 2 from y, and both balances are equal, so x wins and spends 4. On the next query y bids 5 while x's bid of 4 exceeds x's remaining 2, so y wins and spends 5. Later queries cannot be afforded and are skipped, leaving revenue 9.",
    },
};

export default module;
