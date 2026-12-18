/**
 * coloring-game.ts - The maker-breaker vertex coloring game.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Alice and Bob take turns coloring an uncolored vertex of a graph with one of
 * k colors. Alice wants the finished coloring to be proper; Bob wants to force
 * a monochromatic edge. A move that closes a monochromatic edge ends the game
 * immediately in Bob's favor. If every vertex ends up colored with no
 * monochromatic edge, Alice wins.
 *
 * The winner is decided by minimax over the game tree. On Alice's turn she
 * needs one move that keeps her winning; on Bob's turn he needs one move that
 * makes her lose, so Alice survives only when every Bob move is safe. The
 * state space is small because a coloring never loses information: once a
 * vertex has a color, it never changes.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O((k + 1)^V * V * k) with memoization, exponential in the vertices
 *   Space: O((k + 1)^V) for the memo table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Uncolored vertices are GRAY (unvisited).
 *   - Color 0 is GREEN (sorted), color 1 ORANGE (visited), and further colors
 *     use YELLOW (comparing) and BLUE (active).
 *   - A monochromatic edge is RED (error).
 *   - The move chosen on the principal variation is BLUE (active).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every play has at most V moves, so the game tree is finite.
 *   - Alice wins exactly when some move on her turn leads to a win.
 *   - Bob wins exactly when some move on his turn leads to an Alice loss.
 *   - With k >= maximum degree, Alice can always avoid a monochromatic edge on
 *     her own moves, but Bob can still create one on his.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

const DEFAULT_ADJACENCY: Record<string, string[]> = {
    A: ["B", "F"],
    B: ["A", "C"],
    C: ["B", "D"],
    D: ["C", "E"],
    E: ["D", "F"],
    F: ["E", "A"],
};

interface MoveRecord {
    vertex: string;
    color: number;
    aliceWins: boolean;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]>; colors?: number } | null) ?? {};
    const provided = task.graph;
    const raw = provided && Object.keys(provided).length > 0 ? provided : DEFAULT_ADJACENCY;
    const kRaw =
        typeof task.colors === "number" && Number.isFinite(task.colors)
            ? Math.floor(task.colors)
            : 2;
    const k = Math.max(1, Math.min(4, kRaw));

    const labels = [...new Set([...Object.keys(raw), ...Object.values(raw).flat()])];
    if (labels.length === 0) {
        labels.push("A");
    }
    const indexOf = new Map(labels.map((label, index) => [label, index]));
    const n = labels.length;

    const adjacency: boolean[][] = Array.from({ length: n }, () =>
        Array.from({ length: n }, () => false),
    );
    for (const [u, neighbors] of Object.entries(raw)) {
        const iu = indexOf.get(u);
        if (iu === undefined || !Array.isArray(neighbors)) {
            continue;
        }
        for (const v of neighbors) {
            const iv = indexOf.get(v);
            if (iv !== undefined) {
                adjacency[iu][iv] = true;
                adjacency[iv][iu] = true;
            }
        }
    }
    const edgePairs: Array<[number, number]> = [];
    for (let i = 0; i < n; i += 1) {
        for (let j = i + 1; j < n; j += 1) {
            if (adjacency[i][j]) {
                edgePairs.push([i, j]);
            }
        }
    }

    const symmetric: Record<string, string[]> = {};
    for (let v = 0; v < n; v += 1) {
        symmetric[labels[v] as string] = labels.filter((_, w) => adjacency[v][w]);
    }
    const nodes = makeGraphNodes(labels);
    const edges = makeGraphEdges(symmetric);

    const MAX_VERTICES = 12;
    if (n > MAX_VERTICES) {
        yield {
            stepNumber: 0,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge) => ({ ...edge })),
            description: `Input has ${n} vertices; the minimax game tree is capped at ${MAX_VERTICES}, so the winner is undecided.`,
            codeLineNumber: 0,
            layout: "graph",
            meta: { winner: "undecided", capped: true, vertices: n, colors: k },
        };
        return;
    }

    const monoEdge = (coloring: number[]): [number, number] | null => {
        for (const [u, v] of edgePairs) {
            const cu = coloring[u] ?? -1;
            const cv = coloring[v] ?? -1;
            if (cu >= 0 && cu === cv) {
                return [u, v];
            }
        }
        return null;
    };

    const memo = new Map<string, boolean>();
    let monoTerminals = 0;
    let properTerminals = 0;
    let solvedStates = 0;

    const aliceWins = (coloring: number[], turn: number): boolean => {
        if (monoEdge(coloring) !== null) {
            monoTerminals += 1;
            return false;
        }
        if (coloring.every((color) => color >= 0)) {
            properTerminals += 1;
            return true;
        }
        const key = `${coloring.join("")}|${turn}`;
        const cached = memo.get(key);
        if (cached !== undefined) {
            return cached;
        }
        solvedStates += 1;
        const moves: number[][] = [];
        for (let v = 0; v < n; v += 1) {
            if ((coloring[v] ?? -1) >= 0) {
                continue;
            }
            for (let color = 0; color < k; color += 1) {
                const next = [...coloring];
                next[v] = color;
                moves.push(next);
            }
        }
        const result =
            turn === 0
                ? moves.some((next) => aliceWins(next, 1))
                : moves.every((next) => aliceWins(next, 0));
        memo.set(key, result);
        return result;
    };

    const initial = Array.from({ length: n }, () => -1);
    const firstWins = aliceWins(initial, 0);

    // Reconstruct one principal variation with the minimax choices.
    const path: Array<{ coloring: number[]; turn: number; move: MoveRecord; stats: MoveRecord[] }> =
        [];
    let coloring = [...initial];
    let turn = 0;
    while (monoEdge(coloring) === null && coloring.some((color) => color < 0)) {
        const stats: MoveRecord[] = [];
        for (let v = 0; v < n; v += 1) {
            if ((coloring[v] ?? -1) >= 0) {
                continue;
            }
            for (let color = 0; color < k; color += 1) {
                const next = [...coloring];
                next[v] = color;
                stats.push({
                    vertex: labels[v] as string,
                    color,
                    aliceWins: aliceWins(next, 1 - turn),
                });
            }
        }
        const chosen =
            turn === 0
                ? (stats.find((move) => move.aliceWins) ?? stats[0])
                : (stats.find((move) => !move.aliceWins) ?? stats[0]);
        if (!chosen) {
            break;
        }
        const next = [...coloring];
        next[indexOf.get(chosen.vertex) as number] = chosen.color;
        path.push({ coloring: [...coloring], turn, move: chosen, stats });
        coloring = next;
        turn = 1 - turn;
    }

    let step = 0;
    const colorState = (color: number): EntityState => {
        switch (color) {
            case 0:
                return "sorted";
            case 1:
                return "visited";
            case 2:
                return "comparing";
            case 3:
                return "active";
            default:
                return "unvisited";
        }
    };

    const snap = (
        board: number[],
        description: string,
        codeLineNumber: number,
        active: string | null,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const mono = monoEdge(board);
        return {
            stepNumber: step,
            entities: nodes.map((node, index) => ({
                ...node,
                state:
                    index === (active === null ? -1 : indexOf.get(active))
                        ? "active"
                        : (board[index] ?? -1) >= 0
                          ? colorState(board[index] as number)
                          : "unvisited",
                metadata: { ...node.metadata, color: board[index] ?? -1 },
            })),
            edges: edges.map((edge) => {
                const u = indexOf.get(edge.sourceId.replace("node-", "")) ?? -1;
                const v = indexOf.get(edge.targetId.replace("node-", "")) ?? -1;
                const isMono =
                    mono !== null &&
                    ((mono[0] === u && mono[1] === v) || (mono[0] === v && mono[1] === u));
                const both = (board[u] ?? -1) >= 0 && (board[v] ?? -1) >= 0;
                return { ...edge, state: isMono ? "error" : both ? "path" : "idle" };
            }),
            description,
            codeLineNumber,
            layout: "graph",
            meta,
        };
    };

    yield snap(
        initial,
        `Read the graph (${n} vertices, ${edgePairs.length} edges) and set k = ${k} color(s).`,
        0,
        null,
        { vertices: n, edges: edgePairs.length, colors: k },
    );
    step += 1;

    yield snap(initial, "Every vertex is uncolored and Alice moves first.", 1, null, {
        turn: "Alice",
        remaining: n,
    });
    step += 1;

    for (const entry of path) {
        const winning = entry.stats.filter((move) => move.aliceWins).length;
        const next = [...entry.coloring];
        next[indexOf.get(entry.move.vertex) as number] = entry.move.color;
        if (entry.turn === 0) {
            yield snap(
                next,
                `Alice colors ${entry.move.vertex} with ${entry.move.color}; ${winning} of ${entry.stats.length} moves keep her winning.`,
                4,
                entry.move.vertex,
                { turn: "Alice", vertex: entry.move.vertex, color: entry.move.color, winning },
            );
        } else {
            yield snap(
                next,
                `Bob colors ${entry.move.vertex} with ${entry.move.color}; ${winning} of ${entry.stats.length} replies leave Alice winning.`,
                5,
                entry.move.vertex,
                { turn: "Bob", vertex: entry.move.vertex, color: entry.move.color, winning },
            );
        }
        step += 1;
    }

    const finalMono = monoEdge(coloring);
    if (finalMono !== null) {
        yield snap(
            coloring,
            `The edge ${labels[finalMono[0]]}-${labels[finalMono[1]]} is monochromatic, so Bob wins on the principal variation.`,
            2,
            null,
            { terminal: "monochromatic", edge: `${labels[finalMono[0]]}-${labels[finalMono[1]]}` },
        );
    } else {
        yield snap(
            coloring,
            "Every vertex is colored with no monochromatic edge, so Alice wins.",
            3,
            null,
            {
                terminal: "proper",
            },
        );
    }
    step += 1;

    yield snap(
        coloring,
        `Search summary: ${monoTerminals} monochromatic terminal(s) and ${properTerminals} proper terminal(s) were evaluated.`,
        2,
        null,
        { monoTerminals, properTerminals },
    );
    step += 1;

    yield snap(
        coloring,
        `Search summary: a complete proper coloring ${properTerminals > 0 ? "exists" : "does not exist"} under these moves.`,
        3,
        null,
        { properTerminals },
    );
    step += 1;

    yield snap(
        coloring,
        `Minimax result: ${firstWins ? "Alice" : "Bob"} wins the coloring game.`,
        6,
        null,
        {
            winner: firstWins ? "Alice" : "Bob",
            solvedStates,
            monoTerminals,
            properTerminals,
            principalVariation: path.map((entry) => `${entry.move.vertex}=${entry.move.color}`),
        },
    );
}

const module: AlgorithmModule = {
    id: "coloring-game",
    name: "Coloring Game",
    category: "graph",
    complexity: { time: "O((k+1)^V * V * k)", space: "O((k+1)^V)" },
    defaultInput: { graph: DEFAULT_ADJACENCY, colors: 2 },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph and the number of colors k",
        "start with every vertex uncolored and Alice to move",
        "if some edge is monochromatic, Bob has won",
        "if every vertex is colored, Alice has won",
        "Alice moves: she wins if some move leads to an Alice win",
        "Bob moves: Alice wins only if every Bob move leads to an Alice win",
        "report the minimax winner and a principal variation",
    ],
    education: {
        intuition:
            "Think of coloring as a race against a troublemaker. Alice wants to finish a proper coloring, while Bob only needs one edge whose endpoints share a color. Each move fixes one vertex forever, so the state is just the current partial coloring plus whose turn it is. Alice looks for one safe continuation; Bob looks for one continuation that traps her.",
        invariants: [
            "A colored vertex never changes color, so every play reaches a terminal state in at most V moves.",
            "Alice wins a state exactly when some Alice move is winning, or when every Bob move is losing for Bob.",
            "A monochromatic edge is absorbing: the game ends there with a Bob win.",
            "Memoized states are independent of the order in which they were reached.",
        ],
        correctness:
            "The minimax recursion is the definition of the game. At a terminal state the winner is fixed by the rules. On Alice's turn she controls the move, so she wins if any successor is winning. On Bob's turn he controls the move, so Alice wins only if every successor is winning for her. Induction on the number of uncolored vertices shows the recursion returns exactly the true outcome, and memoization only reuses an already proven value for an identical state.",
        complexityRationale:
            "A state is a partial coloring with k + 1 possibilities per vertex (one of k colors or uncolored) plus the turn, so there are O((k + 1)^V) states. Each state examines at most V * k moves, giving O((k + 1)^V * V * k) time. The memo table stores one boolean per state, and the recursion stack has depth at most V.",
        uses: [
            "Teaching adversarial search on a compact state space",
            "Analyzing online coloring and resource assignment games",
            "Modeling two-player variants of graph coloring",
            "Benchmarking minimax with memoization",
        ],
        references: [
            "H. A. Kierstead and W. T. Trotter, Planar graph coloring with an uncooperative partner, Journal of Graph Theory 18 (1994)",
            "U. Schauz, Mr. Paint and Mrs. Correct, Electronic Journal of Combinatorics 16 (2009)",
            "J. Beck, Combinatorial games: Tic-Tac-Toe Theory, Cambridge University Press, 2008",
        ],
        workedExample:
            "On a 6-cycle with k = 2, Alice colors A with 0. Bob can color B with 0, immediately creating the monochromatic edge A-B, so the principal variation ends at once. If Bob instead plays elsewhere, Alice keeps choosing opposite colors along the cycle. An even cycle has a proper 2-coloring, but Bob chooses his own colors and can always close an edge on his turn, which is why the search must examine every Bob reply.",
    },
};

export default module;
