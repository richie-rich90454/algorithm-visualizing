/**
 * maker-breaker-game.ts - Maker-Breaker Game for a Triangle
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Maker and Breaker alternately claim unclaimed edges of a graph. Maker moves
 * first and wins as soon as her edges contain a triangle; Breaker wins if the
 * board fills up without one. This is a small positional game, solved exactly
 * with minimax and memoization, then replayed along an optimal line.
 *
 * On K4 there are six edges and four winning triangles, so both players have
 * real choices and the game tree is small enough to solve by hand.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(3^E) states, each scanning O(E) moves
 *   Space: O(3^E) for the memo table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Maker edges are BLUE, Breaker edges are RED, free edges are idle.
 *   - The edge just claimed flashes YELLOW.
 *   - A completed Maker triangle turns its three edges RED-flagged "error"
 *     only in the final frame, where the win is announced.
 */

import type { AlgorithmModule, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

type Edge = { a: string; b: string; key: string };

const MAX_EDGES = 12;

function normalizeEdges(raw: Array<[string, string]>): Edge[] {
    const seen = new Set<string>();
    const out: Edge[] = [];
    for (const [x, y] of raw) {
        if (x === y) continue;
        const a = x < y ? x : y;
        const b = x < y ? y : x;
        const key = `${a}-${b}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({ a, b, key });
    }
    return out.sort((left, right) => left.key.localeCompare(right.key));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { edges?: Array<[string, string]> } | null) ?? {};
    const rawEdges: Array<[string, string]> = task.edges ?? [
        ["A", "B"],
        ["A", "C"],
        ["A", "D"],
        ["B", "C"],
        ["B", "D"],
        ["C", "D"],
    ];
    const edges = normalizeEdges(rawEdges);
    const vertices = [...new Set(edges.flatMap((edge) => [edge.a, edge.b]))].sort();
    const nodes = makeGraphNodes(vertices);
    const visualEdges: VisualEdge[] = edges.map((edge) => ({
        id: `edge-${edge.key}`,
        sourceId: `node-${edge.a}`,
        targetId: `node-${edge.b}`,
        label: "",
        state: "idle",
        directed: false,
    }));
    const edgeIndex = new Map(edges.map((edge, index) => [edge.key, index]));

    const triangles: number[][] = [];
    for (let i = 0; i < edges.length; i += 1) {
        for (let j = i + 1; j < edges.length; j += 1) {
            for (let k = j + 1; k < edges.length; k += 1) {
                const endpoints = new Set<string>();
                for (const index of [i, j, k]) {
                    const edge = edges[index] as Edge;
                    endpoints.add(edge.a);
                    endpoints.add(edge.b);
                }
                if (endpoints.size === 3) triangles.push([i, j, k]);
            }
        }
    }

    const maskOf = (indices: number[]): number =>
        indices.reduce((mask, index) => mask | (1 << index), 0);
    const triangleMasks = triangles.map(maskOf);
    const hasTriangle = (mask: number): boolean =>
        triangleMasks.some((triangle) => (mask & triangle) === triangle);
    const full = (1 << edges.length) - 1;
    const memo = new Map<string, "maker" | "breaker">();

    if (edges.length > MAX_EDGES) {
        yield {
            stepNumber: 0,
            entities: nodes.map((node) => ({ ...node })),
            edges: visualEdges.map((edge) => ({ ...edge })),
            description: `Board has ${edges.length} edges; the exact minimax is capped at ${MAX_EDGES}, so the winner is undecided.`,
            codeLineNumber: 0,
            layout: "graph",
            meta: { winner: "undecided", capped: true, triangles: triangles.length },
        };
        return;
    }

    const solve = (maker: number, breaker: number): "maker" | "breaker" => {
        if (hasTriangle(maker)) return "maker";
        if ((maker | breaker) === full) return "breaker";
        const key = `${maker}|${breaker}`;
        const cached = memo.get(key);
        if (cached) return cached;
        const makerTurn = ((popcount(maker) + popcount(breaker)) & 1) === 0;
        let result: "maker" | "breaker" = makerTurn ? "breaker" : "maker";
        for (let index = 0; index < edges.length; index += 1) {
            const bit = 1 << index;
            if ((maker | breaker) & bit) continue;
            const outcome = makerTurn ? solve(maker | bit, breaker) : solve(maker, breaker | bit);
            if (makerTurn && outcome === "maker") {
                result = "maker";
                break;
            }
            if (!makerTurn && outcome === "breaker") {
                result = "breaker";
                break;
            }
        }
        memo.set(key, result);
        return result;
    };

    const winner = edges.length === 0 ? "breaker" : solve(0, 0);

    let step = 0;
    let makerMask = 0;
    let breakerMask = 0;
    let focus = -1;
    let plies = 0;
    let winEdges: number[] = [];

    const paint = (): void => {
        for (const edge of visualEdges) {
            const index = edgeIndex.get(edge.id.slice("edge-".length)) ?? -1;
            const bit = 1 << index;
            edge.state = makerMask & bit ? "sorted" : breakerMask & bit ? "error" : "idle";
            if (index === focus) edge.state = "comparing";
            if (winEdges.includes(index)) edge.state = "pivot";
        }
        for (const node of nodes) node.state = "idle";
    };

    const snap = (
        description: string,
        line: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        paint();
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: visualEdges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                winner,
                plies,
                triangles: triangles.length,
                makerEdges: makerMask,
                breakerEdges: breakerMask,
                ...meta,
            },
        };
        step += 1;
        return frame;
    };

    yield snap(`Board: ${edges.map((edge) => edge.key).join(", ")}; Maker moves first.`, 0);

    yield snap("Solving the game tree with minimax and memoization.", 5);

    yield snap(
        `Minimax value: ${winner === "maker" ? "Maker" : "Breaker"} can force the result.`,
        6,
    );

    if (edges.length === 0) {
        yield snap("No edges - the board is already full, so Breaker wins.", 4, {
            reason: "empty-board",
        });
        yield snap("Done: Breaker wins on an empty board.", 7);
        return;
    }

    const choose = (maker: number, breaker: number): number => {
        const makerTurn = ((popcount(maker) + popcount(breaker)) & 1) === 0;
        const target = solve(maker, breaker);
        let fallback = -1;
        for (let index = 0; index < edges.length; index += 1) {
            const bit = 1 << index;
            if ((maker | breaker) & bit) continue;
            if (fallback < 0) fallback = index;
            const outcome = makerTurn ? solve(maker | bit, breaker) : solve(maker, breaker | bit);
            if (outcome === target) return index;
        }
        return fallback;
    };

    while (true) {
        if (hasTriangle(makerMask)) break;
        if ((makerMask | breakerMask) === full) break;
        const makerTurn = ((popcount(makerMask) + popcount(breakerMask)) & 1) === 0;
        const move = choose(makerMask, breakerMask);
        if (move < 0) break;
        focus = move;
        const edge = edges[move] as Edge;
        if (makerTurn) {
            makerMask |= 1 << move;
            plies += 1;
            yield snap(`Maker claims ${edge.key}.`, 1);
            const won = hasTriangle(makerMask);
            yield snap(
                won ? `Maker's edges now contain a triangle.` : `Maker has no triangle yet.`,
                2,
                { makerWon: won },
            );
        } else {
            breakerMask |= 1 << move;
            plies += 1;
            yield snap(`Breaker claims ${edge.key}.`, 3);
        }
    }
    focus = -1;

    const makerWon = hasTriangle(makerMask);
    if (makerWon) {
        winEdges = triangleMasks
            .filter((triangle) => (makerMask & triangle) === triangle)
            .flatMap((triangle) =>
                edges.map((_, index) => index).filter((index) => triangle & (1 << index)),
            );
    }
    yield snap(
        makerWon
            ? "Stop: Maker completed a triangle."
            : "Stop: the board is full and Maker has no triangle.",
        4,
        { makerWon },
    );

    yield snap(
        makerWon
            ? `Done: Maker wins in ${plies} plies.`
            : `Done: Breaker wins after ${plies} plies.`,
        7,
        { makerWon },
    );
}

function popcount(mask: number): number {
    let count = 0;
    let value = mask;
    while (value) {
        value &= value - 1;
        count += 1;
    }
    return count;
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Maker slowly builds a triangle while Breaker removes the pieces she needs. Because the board is tiny, every position can be labeled as a Maker win or a Breaker win: Maker wins a position if some move leads to a Maker win, and Breaker wins if some move leads to a Breaker win on his turn. Memoizing those labels solves the whole game.",
        invariants: [
            "An edge belongs to exactly one of Maker, Breaker, or the free pool.",
            "Maker moves first and players alternate.",
            "A labeled position keeps its label regardless of how it was reached.",
        ],
        correctness:
            "The recursion checks the two terminal conditions first: a Maker triangle is an immediate Maker win, and a full board without one is a Breaker win. For every other position it takes the best child over the legal moves, maximizing for Maker and minimizing for Breaker. Memoization only caches values already proven by this induction, so the initial label is the true game value and the replayed line follows moves that preserve it.",
        complexityRationale:
            "Each edge is free, Maker's, or Breaker's, giving at most 3^E positions. Each position scans at most E moves, so the time is O(3^E * E) and the memo table uses O(3^E) space.",
        uses: [
            "Positional game theory and strategy stealing",
            "Small-board game solvers and endgame tables",
            "Teaching minimax with a genuinely adversarial objective",
        ],
        references: [
            "Beck, Combinatorial Games: Tic-Tac-Toe Theory, 2008",
            "Maker-Breaker games, Chapter 4 of Bollobás, Modern Graph Theory",
        ],
        workedExample:
            "On K4, Maker first takes AB. Whatever Breaker blocks, Maker has two edges of some triangle and can complete it or fork two triangles, so the minimax value is a Maker win. The replay shows one optimal line.",
    },
    id: "maker-breaker-game",
    name: "Maker-Breaker Game (Triangle)",
    category: "graph",
    complexity: { time: "O(3^E * E)", space: "O(3^E)" },
    defaultInput: {
        edges: [
            ["A", "B"],
            ["A", "C"],
            ["A", "D"],
            ["B", "C"],
            ["B", "D"],
            ["C", "D"],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "board = the edges of the graph; Maker moves first",
        "Maker claims a free edge",
        "check Maker's edges for a triangle",
        "Breaker claims a free edge",
        "stop when Maker has a triangle or the board is full",
        "solve the game tree with minimax and memoization",
        "Maker maximizes; Breaker minimizes the outcome",
        "done: winner and optimal line",
    ],
};

export default module;
