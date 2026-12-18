/**
 * game-chromatic-number.ts - Game Chromatic Number
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The coloring game is played on a graph with a fixed palette of k colors.
 * Alice and Bob alternate turns, and on a turn a player must pick an uncolored
 * vertex and give it a color that no already-colored neighbor uses. Alice wants
 * the whole graph colored; Bob wants the game to get stuck with vertices left.
 * The game chromatic number is the smallest k for which Alice has a winning
 * strategy.
 *
 * For each k the game is a finite two-player game with perfect information, so
 * a minimax search decides the winner: Alice needs one winning move, while Bob
 * needs one reply that defeats every Alice move. States are memoized after
 * canonicalizing color names, because renaming colors never changes the outcome.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k^V · V²) states times moves in the worst case
 *   Space: O(k^V · V) for the memo table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each round tries one palette size k.
 *   - During the winning line the freshly colored vertex is YELLOW (comparing)
 *     and earlier vertices are GREEN (sorted).
 *   - Bob's chosen vertices carry a BLUE (active) edge context; meta records
 *     the full color assignment.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

const DEFAULT_EDGES: Array<[string, string]> = [
    ["A", "B"],
    ["B", "C"],
    ["C", "D"],
    ["D", "E"],
    ["E", "A"],
];

function readEdges(raw: unknown): Array<[string, string]> {
    const task = (raw as { edges?: unknown } | null) ?? {};
    if (!Array.isArray(task.edges)) return DEFAULT_EDGES;
    const edges: Array<[string, string]> = [];
    for (const item of task.edges) {
        if (
            Array.isArray(item) &&
            typeof item[0] === "string" &&
            typeof item[1] === "string" &&
            item[0] !== item[1]
        ) {
            edges.push([item[0], item[1]]);
        }
    }
    return edges.length > 0 ? edges : DEFAULT_EDGES;
}

interface GameState {
    colors: number[];
    turn: number;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const pairs = readEdges(input);
    const labels = [...new Set(pairs.flatMap(([a, b]) => [a, b]))].sort();
    const n = labels.length;
    const index = new Map(labels.map((label, i) => [label, i]));
    const neighbors: number[][] = labels.map(() => []);
    const adjacencyList: Record<string, string[]> = {};
    for (const label of labels) adjacencyList[label] = [];
    for (const [a, b] of pairs) {
        const i = index.get(a) ?? 0;
        const j = index.get(b) ?? 0;
        if (i === j || neighbors[i]?.includes(j)) continue;
        neighbors[i]?.push(j);
        neighbors[j]?.push(i);
        adjacencyList[a]?.push(b);
        adjacencyList[b]?.push(a);
    }
    for (const label of labels) adjacencyList[label]?.sort();

    const nodes = makeGraphNodes(labels);
    const edges = makeGraphEdges(adjacencyList);
    for (const edge of edges) edge.directed = false;

    let step = 0;
    const snapshot = (
        colors: number[],
        active: number,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean | number[] | string[]> = {},
    ): VisualFrame => {
        const entities = nodes.map((node, i) => {
            const color = colors[i] ?? 0;
            const state: EntityState =
                i === active ? "comparing" : color > 0 ? "sorted" : "unvisited";
            return {
                ...node,
                label: color > 0 ? `${labels[i]}:${color}` : `${labels[i]}:–`,
                state,
            };
        });
        const visualEdges = edges.map((edge) => {
            const source = edge.sourceId.replace("node-", "");
            const target = edge.targetId.replace("node-", "");
            const colored =
                (colors[index.get(source) ?? 0] ?? 0) > 0 &&
                (colors[index.get(target) ?? 0] ?? 0) > 0;
            return { ...edge, state: (colored ? "path" : "idle") as EntityState };
        });
        return {
            stepNumber: step,
            entities,
            edges: visualEdges,
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                labels: [...labels],
                colors: [...colors],
                ...extra,
            },
        };
    };

    /** Canonical key: color names are renamed in order of first appearance. */
    const keyOf = (state: GameState): string => {
        const remap = new Map<number, number>();
        let next = 1;
        const canonical = state.colors.map((color) => {
            if (color === 0) return 0;
            if (!remap.has(color)) remap.set(color, next++);
            return remap.get(color) ?? 0;
        });
        return `${canonical.join(",")}|${state.turn}`;
    };

    const legalMoves = (colors: number[], k: number): Array<[number, number]> => {
        const moves: Array<[number, number]> = [];
        for (let v = 0; v < n; v += 1) {
            if ((colors[v] ?? 0) > 0) continue;
            for (let color = 1; color <= k; color += 1) {
                const clash = (neighbors[v] ?? []).some((w) => colors[w] === color);
                if (!clash) moves.push([v, color]);
            }
        }
        return moves;
    };

    /** True when Alice can force a complete coloring with k colors. */
    const aliceWins = (
        colors: number[],
        turn: number,
        k: number,
        memo: Map<string, boolean>,
    ): boolean => {
        if (colors.every((color) => color > 0)) return true;
        const state: GameState = { colors, turn };
        const key = keyOf(state);
        const cached = memo.get(key);
        if (cached !== undefined) return cached;
        const moves = legalMoves(colors, k);
        if (moves.length === 0) {
            const result = false;
            memo.set(key, result);
            return result;
        }
        let result: boolean;
        if (turn === 0) {
            result = false;
            for (const [v, color] of moves) {
                const next = [...colors];
                next[v] = color;
                if (aliceWins(next, 1, k, memo)) {
                    result = true;
                    break;
                }
            }
        } else {
            result = true;
            for (const [v, color] of moves) {
                const next = [...colors];
                next[v] = color;
                if (!aliceWins(next, 0, k, memo)) {
                    result = false;
                    break;
                }
            }
        }
        memo.set(key, result);
        return result;
    };

    const start = new Array<number>(n).fill(0);
    const initial = snapshot(
        start,
        -1,
        "Game chromatic number: the fewest colors Alice can force a full coloring with.",
        0,
    );
    yield initial;
    step += 1;

    const MAX_VERTICES = 10;
    if (n > MAX_VERTICES) {
        yield snapshot(
            start,
            -1,
            `Input has ${n} vertices; the exact minimax is capped at ${MAX_VERTICES}, so the game chromatic number is undecided.`,
            0,
            { capped: true, gameChromaticNumber: "undecided" },
        );
        return;
    }

    const maxColors = Math.max(1, n);
    let winningK = maxColors;
    for (let k = 1; k <= maxColors; k += 1) {
        const attempt = snapshot(start, -1, `Try a palette of k = ${k} color(s).`, 0, { k });
        yield attempt;
        step += 1;

        const memo = new Map<string, boolean>();
        const wins = aliceWins(start, 0, k, memo);
        const evaluation = snapshot(
            start,
            -1,
            `Minimax over ${memo.size} memoized states: Alice ${wins ? "has" : "does not have"} a winning strategy with k = ${k}.`,
            5,
            { k, aliceWins: wins, states: memo.size },
        );
        yield evaluation;
        step += 1;

        if (wins) {
            const keep = snapshot(start, -1, `Keep k = ${k} as the game chromatic number.`, 6, {
                k,
                keep: true,
            });
            yield keep;
            step += 1;
            winningK = k;
            break;
        }
        const increase = snapshot(start, -1, `k = ${k} is too small, increase the palette.`, 6, {
            k,
            keep: false,
        });
        yield increase;
        step += 1;
    }

    const replayIntro = snapshot(start, -1, "Replay Alice's winning line, alternating turns.", 3, {
        k: winningK,
    });
    yield replayIntro;
    step += 1;

    const colors = new Array<number>(n).fill(0);
    const memo = new Map<string, boolean>();
    let turn = 0;
    const moveLog: string[] = [];
    for (;;) {
        if (colors.every((color) => color > 0)) break;
        const moves = legalMoves(colors, winningK);
        if (moves.length === 0) break;
        let chosen: [number, number] | null = null;
        for (const [v, color] of moves) {
            const next = [...colors];
            next[v] = color;
            const wins = aliceWins(next, 1 - turn, winningK, memo);
            if (turn === 0 ? wins : true) {
                chosen = [v, color];
                if (turn === 0) break;
            }
        }
        if (chosen === null) {
            chosen = moves[0] ?? null;
        }
        if (chosen === null) break;
        const [v, color] = chosen;
        colors[v] = color;
        const actor = turn === 0 ? "Alice" : "Bob";
        moveLog.push(`${actor} colors ${labels[v]} with ${color}`);
        const moveFrame = snapshot(
            colors,
            v,
            `${actor} colors ${labels[v]} with color ${color}.`,
            turn === 0 ? 1 : 2,
            { k: winningK, turn: actor, move: moveLog.length },
        );
        yield moveFrame;
        step += 1;
        turn = 1 - turn;
    }

    const finished = colors.every((color) => color > 0);
    const terminal = snapshot(
        colors,
        -1,
        finished
            ? `All vertices are colored with ${winningK} colors, so Alice wins.`
            : "A player is stuck with uncolored vertices, so Alice loses.",
        4,
        { k: winningK, finished },
    );
    yield terminal;
    step += 1;

    const finalFrame = snapshot(colors, -1, `Game chromatic number: ${winningK}.`, 7, {
        gameChromaticNumber: winningK,
        moveLog,
    });
    yield finalFrame;
}

const module: AlgorithmModule = {
    id: "game-chromatic-number",
    name: "Game Chromatic Number",
    category: "graph",
    complexity: { time: "O(k^V · V²)", space: "O(k^V · V)" },
    defaultInput: { edges: DEFAULT_EDGES },
    visualType: "graph",
    run,
    pseudocode: [
        "for k = 1, 2, ... try to color the graph with k colors",
        "Alice moves first and picks an uncolored vertex and color",
        "Bob replies with any legal vertex and color",
        "players alternate until no legal move remains",
        "Alice wins the round if every vertex became colored",
        "evaluate the round by minimax: Alice maximizes, Bob minimizes",
        "if Alice has a winning strategy keep k, else increase k",
        "return k as the game chromatic number",
    ],
    education: {
        intuition:
            "Ordinary graph coloring asks whether some coloring exists. The coloring game asks whether Alice can build one against an adversary who colors badly on purpose. A larger palette only helps Alice, so the smallest palette she can force is a well-defined number, and it is always at least the chromatic number and at most a small constant more for many graph families.",
        invariants: [
            "Every partial coloring in the search is proper: no edge joins two vertices of the same color.",
            "Alice and Bob alternate, so the turn is determined by the parity of the number of colored vertices.",
            "Renaming colors does not change any legal move or outcome, so canonical states may be merged.",
        ],
        correctness:
            "The game tree is finite and acyclic because each move colors one more vertex. The minimax recursion returns true exactly when Alice can force a full coloring: at an Alice node it suffices that one move leads to a win, and at a Bob node every reply must lead to a win. If a player has no legal move while vertices remain, that player loses, which the terminal test encodes. Increasing k only enlarges the move set at every state, so Alice's winning ability is monotone and the first winning k is the game chromatic number.",
        complexityRationale:
            "There are at most (k + 1)^V color assignments and two turns, so the memo table has O(k^V) entries. Each entry scans O(V²) vertex-color pairs, giving O(k^V·V²) time. The memo table and the color arrays use O(k^V·V) space.",
        uses: [
            "Analyzing online coloring and resource allocation under adversarial requests",
            "Teaching minimax search on a small combinatorial game",
            "Benchmarking heuristics for game coloring on trees and planar graphs",
        ],
        references: [
            "Bodlaender, On the Complexity of Some Coloring Games, 1991",
            "Kierstead and Trotter, Planar Graph Coloring with an Uncooperative Partner, 1994",
        ],
        workedExample:
            "For the 5-cycle with one color Alice cannot color a second vertex. With two colors, Bob can always respond to block the last vertex. With three colors Alice can force a complete coloring, so the game chromatic number of C5 is 3, while its ordinary chromatic number is also 3.",
    },
};

export default module;
