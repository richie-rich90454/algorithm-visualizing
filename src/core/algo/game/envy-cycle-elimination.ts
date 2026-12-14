/**
 * envy-cycle-elimination.ts - Envy-Cycle Elimination for Indivisible Goods
 *
 * Allocate items one at a time while keeping envy acyclic. Each player values
 * a bundle as the sum of her utilities for its items. If some player is envied
 * by nobody, hand her the next item. If every player is envied, the envy graph
 * contains a cycle; rotate bundles along it so each player receives the bundle
 * she envied. Every rotation strictly raises the total value players assign to
 * their own bundles, so rotations terminate. The result is envy-free up to one
 * item (EF1): each player values her bundle at least as much as any other
 * bundle minus that bundle's most valuable item.
 *
 * Time O(items * players^2 + rotations * players^2); space O(players * items).
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface AllocationInput {
    players?: string[];
    items?: string[];
    utilities?: number[][];
}

const DEFAULT_UTILITIES = [
    [1, 5, 0, 2],
    [0, 1, 5, 2],
    [5, 0, 1, 2],
];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as AllocationInput | null) ?? {};
    const raw =
        Array.isArray(task.utilities) && task.utilities.length > 0
            ? task.utilities
            : DEFAULT_UTILITIES;
    const n = Math.min(6, raw.length);
    const m = Math.min(
        8,
        Math.max(1, ...raw.slice(0, n).map((row) => (Array.isArray(row) ? row.length : 0))),
    );
    const players =
        Array.isArray(task.players) && task.players.length >= n
            ? task.players.slice(0, n).map((name) => String(name))
            : Array.from({ length: n }, (_, index) => `P${index}`);
    const items =
        Array.isArray(task.items) && task.items.length >= m
            ? task.items.slice(0, m).map((name) => String(name))
            : Array.from({ length: m }, (_, index) => `i${index}`);
    const utilities: number[][] = Array.from({ length: n }, (_, player) =>
        Array.from({ length: m }, (_, item) => {
            const value = Number(raw[player]?.[item]);
            return Number.isFinite(value) && value >= 0 ? value : 0;
        }),
    );

    const bundles: number[][] = Array.from({ length: n }, () => []);
    const valueOf = (player: number, bundle: number[]): number =>
        bundle.reduce((sum, item) => sum + (utilities[player]?.[item] ?? 0), 0);
    const ownValue = (player: number): number => valueOf(player, bundles[player] ?? []);

    const enviers = (): number[][] => {
        const graph: number[][] = Array.from({ length: n }, () => []);
        for (let player = 0; player < n; player += 1) {
            const mine = ownValue(player);
            for (let other = 0; other < n; other += 1) {
                if (other !== player && valueOf(player, bundles[other] ?? []) > mine)
                    graph[player]?.push(other);
            }
        }
        return graph;
    };

    const findCycle = (graph: number[][]): number[] => {
        const state = new Array<number>(n).fill(0);
        const stack: number[] = [];
        let found: number[] = [];
        const visit = (node: number): boolean => {
            state[node] = 1;
            stack.push(node);
            for (const next of graph[node] ?? []) {
                if (state[next] === 1) {
                    const at = stack.indexOf(next);
                    if (at >= 0) found = stack.slice(at);
                    return true;
                }
                if (state[next] === 0 && visit(next)) return true;
            }
            stack.pop();
            state[node] = 2;
            return false;
        };
        for (let start = 0; start < n; start += 1) {
            if (state[start] === 0 && visit(start)) break;
        }
        return found;
    };

    const cells = (assigned: number, highlight: number, final: boolean): VisualEntity[] => {
        const entities: VisualEntity[] = [];
        const graph = enviers();
        const envied = new Set<number>();
        for (const list of graph) for (const target of list) envied.add(target);
        for (let player = 0; player < n; player += 1) {
            for (let item = 0; item < m; item += 1) {
                const holder = bundles.findIndex((bundle) => bundle.includes(item));
                const mine = holder === player;
                entities.push({
                    id: `cell-${player}-${item}`,
                    type: "cell" as const,
                    label: String(utilities[player]?.[item] ?? 0),
                    value: utilities[player]?.[item] ?? 0,
                    state: (mine ? "sorted" : holder >= 0 ? "visited" : "idle") as EntityState,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: {
                        row: player,
                        col: item,
                        player,
                        item,
                        holder,
                        utility: utilities[player]?.[item] ?? 0,
                    },
                });
            }
            entities.push({
                id: `cell-${player}-${m}`,
                type: "cell" as const,
                label: `[${(bundles[player] ?? []).join(",")}] v=${ownValue(player)}`,
                value: ownValue(player),
                state: (player === highlight
                    ? "comparing"
                    : envied.has(player)
                      ? "error"
                      : final
                        ? "sorted"
                        : "unvisited") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    row: player,
                    col: m,
                    player,
                    bundleValue: ownValue(player),
                    envied: envied.has(player),
                },
            });
        }
        entities.push({
            id: `cell-${n}-${m}`,
            type: "cell" as const,
            label: `assigned ${assigned}/${m}`,
            value: assigned,
            state: (assigned === m ? "sorted" : "unvisited") as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: n, col: m, assigned, total: m },
        });
        return entities;
    };

    const meta = (item: number, rotations: number, extra: Record<string, MetaValue> = {}) => ({
        players: n,
        items: m,
        nextItem: item,
        rotations,
        bundles: bundles.map((bundle) => [...bundle]),
        values: bundles.map((_, player) => ownValue(player)),
        ...extra,
    });

    let step = 0;
    yield {
        stepNumber: step,
        entities: cells(0, -1, false),
        edges: [],
        description: `${n} players and ${m} indivisible items, each with additive utilities.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: meta(0, 0),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: cells(0, -1, false),
        edges: [],
        description: "Every bundle starts empty, so nobody envies anybody yet.",
        codeLineNumber: 1,
        layout: "grid",
        meta: meta(0, 0),
    };
    step += 1;

    let rotations = 0;
    for (let item = 0; item < m; item += 1) {
        let graph = enviers();
        let envied = new Set<number>();
        for (const list of graph) for (const target of list) envied.add(target);

        yield {
            stepNumber: step,
            entities: cells(item, -1, false),
            edges: [],
            description: `Before assigning ${items[item]}: envied players are ${[...envied].sort((a, b) => a - b).join(", ") || "none"}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: meta(item, rotations, { envied: [...envied] }),
        };
        step += 1;

        let cycle = findCycle(graph);
        while (cycle.length > 0 && envied.size === n) {
            const snapshot = cycle.map((player) => [...(bundles[player] ?? [])]);
            cycle.forEach((player, index) => {
                const donor = cycle[(index + 1) % cycle.length] ?? player;
                bundles[player] = [...(snapshot[donor] ?? [])];
            });
            rotations += 1;
            graph = enviers();
            envied = new Set<number>();
            for (const list of graph) for (const target of list) envied.add(target);
            yield {
                stepNumber: step,
                entities: cells(item, -1, false),
                edges: [],
                description: `Rotating bundles along the envy cycle ${cycle.join(" -> ")}; rotation ${rotations} raises every member's own value.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: meta(item, rotations, { cycle: [...cycle], envied: [...envied] }),
            };
            step += 1;
            cycle = findCycle(graph);
        }

        let recipient = 0;
        while (recipient < n && envied.has(recipient)) recipient += 1;
        if (recipient >= n) recipient = 0;
        bundles[recipient] = [...(bundles[recipient] ?? []), item];
        yield {
            stepNumber: step,
            entities: cells(item + 1, recipient, false),
            edges: [],
            description: `${players[recipient]} is envied by nobody and receives ${items[item]}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: meta(item + 1, rotations, { recipient }),
        };
        step += 1;

        if (item + 1 < m) {
            yield {
                stepNumber: step,
                entities: cells(item + 1, -1, false),
                edges: [],
                description: `${m - item - 1} items remain; recomputing the envy graph.`,
                codeLineNumber: 5,
                layout: "grid",
                meta: meta(item + 1, rotations),
            };
            step += 1;
        }
    }

    const violations: string[] = [];
    for (let player = 0; player < n; player += 1) {
        for (let other = 0; other < n; other += 1) {
            if (other === player) continue;
            const otherBundle = bundles[other] ?? [];
            const bestItem = otherBundle.reduce(
                (best, item) => Math.max(best, utilities[player]?.[item] ?? 0),
                0,
            );
            if (ownValue(player) + 1e-9 < valueOf(player, otherBundle) - bestItem) {
                violations.push(`${player} vs ${other}`);
            }
        }
    }

    yield {
        stepNumber: step,
        entities: cells(m, -1, true),
        edges: [],
        description:
            violations.length === 0
                ? `Allocation complete: every player's bundle is envy-free up to one item (${bundles.map((bundle) => `[${bundle.join(",")}]`).join(" ")}).`
                : `Allocation complete, but EF1 fails for ${violations.join(", ")}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: meta(m, rotations, { ef1: violations.length === 0, violations }),
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Hand out items one by one, but only to someone nobody envies. If everybody is envied, the envy must run in a loop: A wants B's bundle, B wants C's, C wants A's. Give each player in the loop the bundle they wanted; each is happier, and the loop disappears. Then continue handing out items. The final allocation is envy-free except that someone might prefer another bundle after dropping its single best item.",
        invariants: [
            "Every assigned item belongs to exactly one bundle.",
            "A rotation never changes the multiset of bundles, only who holds each one.",
            "A rotation strictly increases the sum over players of their own-bundle value.",
            "The item is always given to a player with in-degree zero in the envy graph.",
        ],
        correctness:
            "When a rotation is performed, each member of the cycle receives a bundle she strictly preferred to her own, so the total own-bundle value strictly increases. Values are bounded, so only finitely many rotations can occur, and eventually some player is unenvied and can receive the item. Each item is assigned once. The final EF1 property follows from the standard argument: a player who is unenvied when receiving an item can only lose at most that item against any other bundle, and rotations preserve the invariant that envy can be charged to at most one item.",
        complexityRationale:
            "There are m assignment rounds, and each envy-graph rebuild compares every ordered pair of players over their bundles, O(players^2 * items) in the worst case. Rotations are bounded by the total value sum, and each also costs O(players^2 * items), giving the stated bound. The utility matrix and the bundles use O(players * items) space.",
        uses: [
            "Splitting an estate or shared assets among heirs",
            "Allocating courses, offices, or equipment where preferences differ",
            "Fair recommendation of bundles when payments are not allowed",
        ],
        references: [
            "Lipton, Markakis, Mossel, and Saberi, On Approximately Fair Allocations of Indivisible Goods (2004)",
            "Budish, The Combinatorial Assignment Problem (2011)",
            "Amanatidis, Aziz, Birmpas, Filos-Ratsikas, Li, Moulin, Sun, Trehan, and Zick, Fair Division of Indivisible Goods: Recent Progress and Open Questions (2023)",
        ],
        workedExample:
            "Three players with utilities A: (1, 5, 0), B: (0, 1, 5), C: (5, 0, 1) over items x, y, z. Giving x to A, y to B, and z to C leaves each player valuing her own bundle at 1 while envying the next player's bundle at 5. The cycle A to B to C to A rotates the bundles, so each now holds the bundle she envied, worth 5. A fourth item is then handed to any unenvied player.",
    },
    id: "envy-cycle-elimination",
    name: "Envy-Cycle Elimination",
    category: "game",
    complexity: { time: "O(items * players^2 * items)", space: "O(players * items)" },
    defaultInput: {
        players: ["P0", "P1", "P2"],
        items: ["a", "b", "c", "d"],
        utilities: DEFAULT_UTILITIES,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read player utilities and the item order",
        "start with every bundle empty",
        "for each item build the envy graph among players",
        "if every player is envied, rotate bundles along a cycle",
        "give the item to a player nobody envies",
        "repeat until every item is assigned",
        "done: report bundles and verify envy-freeness up to one item",
    ],
};

export default module;
