/**
 * domination-game.ts – The Domination Game
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Two players take turns choosing vertices of a graph. A move is legal only
 * when the chosen vertex is not yet dominated, and choosing it dominates the
 * vertex together with all of its neighbors. Dominator moves first and wants
 * the game to end quickly; Staller wants it to last. The game domination
 * number is the number of moves when both play optimally. This module solves
 * the game exactly with minimax over dominated-set masks, then replays an
 * optimal line move by move.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^V · V) – one minimax value per (dominated set, player)
 *   Space: O(2^V) for the memo table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Dominated vertices are ORANGE (visited).
 *   - The vertex just played is YELLOW (comparing).
 *   - Freshly dominated vertices are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A complete graph needs one move; an edgeless graph needs V moves.
 *   - Dominator minimizes and Staller maximizes the final move count.
 */

import type { AlgorithmModule, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

type Adjacency = Record<string, string[]>;

const DEFAULT_GRAPH: Adjacency = {
    A: ["B", "C"],
    B: ["A", "D"],
    C: ["A", "D", "E"],
    D: ["B", "C", "F"],
    E: ["C", "F"],
    F: ["D", "E"],
};

const MAX_VERTICES = 20;

function normalize(input: unknown): Adjacency {
    const task = (input as { graph?: Adjacency } | null) ?? {};
    const source = task.graph ?? DEFAULT_GRAPH;
    const labels = [...new Set([...Object.keys(source), ...Object.values(source).flat()])].sort();
    const sets = new Map(labels.map((label) => [label, new Set<string>()]));
    for (const [u, neighbors] of Object.entries(source)) {
        const su = sets.get(u);
        if (!su) continue;
        for (const v of neighbors) {
            const sv = sets.get(v);
            if (!sv || v === u) continue;
            su.add(v);
            sv.add(u);
        }
    }
    const adjacency: Adjacency = {};
    for (const label of labels) adjacency[label] = [...(sets.get(label) as Set<string>)].sort();
    return adjacency;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const adjacency = normalize(input);
    const labels = Object.keys(adjacency);
    const n = labels.length;
    const nodes = makeGraphNodes(labels.length > 0 ? labels : ["A"]);
    const edges = makeGraphEdges(adjacency);
    const byId = new Map(nodes.map((node) => [node.id, node]));
    let step = 0;

    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber,
        layout: "graph",
        meta,
    });

    if (n === 0) {
        yield snap("Empty graph – the game is already over with 0 moves.", 1, {
            gameDominationNumber: 0,
        });
        return;
    }

    if (n > MAX_VERTICES) {
        yield snap(`Input has ${n} vertices; exact minimax is capped at ${MAX_VERTICES}.`, 0);
        return;
    }

    const closed = new Array<number>(n).fill(0);
    for (let v = 0; v < n; v += 1) {
        closed[v] |= 1 << v;
        for (let u = 0; u < n; u += 1) {
            if (adjacency[labels[v]].includes(labels[u])) closed[v] |= 1 << u;
        }
    }
    const full = (1 << n) - 1;

    const memo = new Map<number, number>();
    const value = (mask: number, turn: number): number => {
        if (mask === full) return 0;
        const key = mask * 2 + turn;
        const cached = memo.get(key);
        if (cached !== undefined) return cached;
        let best = turn === 0 ? Number.POSITIVE_INFINITY : Number.NEGATIVE_INFINITY;
        for (let v = 0; v < n; v += 1) {
            if ((mask >> v) & 1) continue;
            const candidate = 1 + value(mask | closed[v], 1 - turn);
            best = turn === 0 ? Math.min(best, candidate) : Math.max(best, candidate);
        }
        memo.set(key, best);
        return best;
    };

    const paint = (mask: number, chosen: number): void => {
        for (let v = 0; v < n; v += 1) {
            nodes[v].state = (mask >> v) & 1 ? "visited" : "unvisited";
        }
        if (chosen >= 0) {
            nodes[chosen].state = "comparing";
            for (let v = 0; v < n; v += 1) {
                if (v !== chosen && adjacency[labels[chosen]].includes(labels[v])) {
                    nodes[v].state = "sorted";
                }
            }
        }
    };

    paint(0, -1);
    yield snap("Domination game: Dominator moves first, Staller second.", 0, {});
    step += 1;

    let mask = 0;
    let turn = 0;
    let moves = 0;
    while (mask !== full) {
        const legal: number[] = [];
        for (let v = 0; v < n; v += 1) if (!((mask >> v) & 1)) legal.push(v);
        const scored = legal.map((v) => ({
            v,
            value: 1 + value(mask | closed[v], 1 - turn),
        }));
        let best = scored[0];
        for (const entry of scored) {
            if (turn === 0 ? entry.value < best.value : entry.value > best.value) best = entry;
        }
        const player = turn === 0 ? "Dominator" : "Staller";
        const summary = scored.map((entry) => `${labels[entry.v]}=${entry.value}`).join(", ");
        paint(mask, -1);
        yield snap(
            turn === 0
                ? `Dominator to move: ${summary} (chooses the minimum).`
                : `Staller to move: ${summary} (chooses the maximum).`,
            turn === 0 ? 2 : 3,
            { player, moves, options: summary },
        );
        step += 1;

        mask |= closed[best.v];
        moves += 1;
        paint(mask, best.v);
        for (const edge of edges) edge.state = "idle";
        for (const u of adjacency[labels[best.v]]) {
            for (const edge of edges) {
                if (
                    (edge.sourceId === `node-${labels[best.v]}` && edge.targetId === `node-${u}`) ||
                    (edge.sourceId === `node-${u}` && edge.targetId === `node-${labels[best.v]}`)
                ) {
                    edge.state = "active";
                }
            }
        }
        yield snap(
            `${player} plays ${labels[best.v]} (value ${best.value}); ${moves} move(s) so far.`,
            4,
            { player, move: labels[best.v], moves },
        );
        step += 1;
        turn = 1 - turn;

        if (mask === full) {
            yield snap(`All vertices dominated after ${moves} move(s): the game is over.`, 1, {
                moves,
            });
            step += 1;
        } else {
            paint(mask, -1);
            yield snap("Repeat from the new position with the other player.", 5, { moves });
            step += 1;
        }
    }

    for (const node of nodes) node.state = "sorted";
    yield snap(`Optimal play gives game domination number ${moves}.`, 6, {
        gameDominationNumber: moves,
    });
}

const module: AlgorithmModule = {
    id: "domination-game",
    name: "Domination Game",
    category: "graph",
    complexity: { time: "O(2^V · V)", space: "O(2^V)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "value(S, player): S is the set of dominated vertices",
        "if S covers every vertex, the game is over",
        "Dominator moves: 1 + min over legal moves of value",
        "Staller moves: 1 + max over legal moves of value",
        "play the optimal move, dominating it and its neighbors",
        "repeat from the new position",
        "done: the game domination number is the move count",
    ],
    education: {
        intuition:
            "Dominating a graph normally asks for the smallest dominating set at once. The domination game spreads that choice over two adversarial players: every move must dominate something new, and the players disagree about how many moves the process should take. Because the dominated set is all the state that matters, minimax over subsets solves the game exactly.",
        invariants: [
            "The dominated set only grows, and every move adds the chooser plus all its neighbors.",
            "A vertex is playable exactly when it is not dominated yet.",
            "The value of a position counts optimal moves remaining, including the current one.",
        ],
        correctness:
            "The minimax recurrence is the definition of optimal play: a terminal position has value 0, Dominator picks the move minimizing one plus the continuation value, and Staller picks the move maximizing it. Every legal move dominates at least the chosen vertex, so the game always reaches the terminal set, and the recursion terminates. Memoizing on (dominated set, player) returns each position's exact value, so the replayed line attains the game domination number.",
        complexityRationale:
            "There are 2^V dominated sets and 2 choices of player, and each state scans at most V legal moves, giving O(2^V · V) time. The memo table holds one number per state, O(2^V) space, and bit masks make each domination update O(1).",
        uses: [
            "Modeling adversarial placement of guards or sensors",
            "Teaching minimax on a small, fully observable game",
            "Bounding the price of sequential versus centralized domination",
        ],
        references: [
            "Bresar, Klavzar, and Rall, Domination game and an imagination strategy (2010)",
            "Kinnersley, West, and Zamfirescu, Game domination number (2013)",
            "Bujtas, The domination game: a survey (2023)",
        ],
        workedExample:
            "On a 4-cycle, Dominator plays A and dominates A, B, D. Staller must play C, dominating everything, for 2 moves. If Dominator instead played a worse vertex the count could only grow, and minimax confirms 2 is optimal.",
    },
};

export default module;
