/**
 * max-n.ts - Max^n Search for Multi-Player Games
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Minimax assumes two players with opposite goals. Max^n generalizes it to any
 * number of players by backing up a whole payoff vector instead of a single
 * score: at a node belonging to player p, the mover picks the child whose
 * vector has the largest component for p, and that entire child vector becomes
 * the node's value. The demo is a three-player take-away game in which each
 * player on turn takes one or two coins into their own score, so the players
 * are not pairwise zero-sum and a scalar minimax value would be misleading.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(b^d) for branching factor b and depth d in the worst case
 *   Space: O(d) for the recursion stack
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Three bars show the payoff vector at the current node.
 *   - The mover's bar is highlighted; the best vector found so far is in meta.
 *   - The final frame reports the root value and the number of nodes visited.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const PLAYERS = 3;

/** Bars for a payoff vector. */
function makeBars(vector: number[], active: number, state: EntityState = "idle"): VisualEntity[] {
    return vector.map((value, index) => ({
        id: `player-${index}`,
        type: "bar" as const,
        label: `P${index}:${value}`,
        value,
        state: index === active ? (state === "idle" ? "comparing" : state) : "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { player: index },
    }));
}

/** Parse the coin count and legal takes. */
function parseInput(input: unknown): { coins: number; takes: number[] } {
    const task = (input as { coins?: number; takes?: unknown } | null) ?? {};
    const coins = Math.max(1, Math.min(9, Math.floor(Number(task.coins ?? 6)) || 6));
    const raw = Array.isArray(task.takes) ? task.takes : [1, 2];
    const takes = [
        ...new Set(
            raw
                .map((take) => Math.floor(Number(take)))
                .filter((take) => take >= 1 && take <= coins),
        ),
    ].sort((a, b) => a - b);
    return { coins, takes: takes.length > 0 ? takes : [1] };
}

/** The Max^n generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { coins, takes } = parseInput(input);
    let step = 0;
    let nodes = 0;

    const frame = (
        vector: number[],
        player: number,
        depth: number,
        remaining: number,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean | number[] | number[][]> = {},
        state: EntityState = "idle",
    ): VisualFrame => {
        const current = step;
        step += 1;
        return {
            stepNumber: current,
            entities: makeBars(vector, player, state),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: {
                depth,
                remaining,
                player,
                vector: [...vector],
                nodes,
                ...extra,
            },
        };
    };

    function* search(
        remaining: number,
        scores: number[],
        player: number,
        depth: number,
    ): Generator<VisualFrame, number[], unknown> {
        nodes += 1;
        if (remaining === 0) {
            yield frame(
                scores,
                player,
                depth,
                remaining,
                `Terminal node at depth ${depth}: scores ${scores.join(", ")}.`,
                1,
                {
                    phase: "terminal",
                },
                "sorted",
            );
            return [...scores];
        }

        yield frame(
            scores,
            player,
            depth,
            remaining,
            `Player ${player} to move with ${remaining} coin(s) left.`,
            2,
            {
                phase: "enter",
            },
        );

        let best: number[] | null = null;
        let bestTake = 0;
        const tried: number[][] = [];
        for (const take of takes) {
            if (take > remaining) continue;
            const next = [...scores];
            next[player] = (next[player] ?? 0) + take;
            const child = yield* search(remaining - take, next, (player + 1) % PLAYERS, depth + 1);
            tried.push(child);
            yield frame(
                child,
                player,
                depth,
                remaining,
                `Taking ${take} returns ${child.join(", ")} to player ${player}.`,
                3,
                {
                    phase: "child",
                    take,
                    tried: tried.map((vector) => [...vector]),
                    best: best ? [...best] : [],
                },
            );
            if (best === null || child[player]! > best[player]!) {
                best = child;
                bestTake = take;
            }
        }

        const value = best ?? [...scores];
        yield frame(
            value,
            player,
            depth,
            remaining,
            `Player ${player} keeps ${value.join(", ")} after taking ${bestTake}.`,
            4,
            {
                phase: "best",
                take: bestTake,
                best: [...value],
            },
            "active",
        );
        return value;
    }

    yield {
        stepNumber: step,
        entities: makeBars([0, 0, 0], 0),
        edges: [],
        description: `Starting Max^n over a ${PLAYERS}-player take-away game with ${coins} coins and takes ${takes.join(", ")}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: {
            depth: 0,
            remaining: coins,
            player: 0,
            vector: [0, 0, 0],
            nodes: 0,
            phase: "setup",
        },
    };
    step += 1;

    const root = yield* search(coins, [0, 0, 0], 0, 0);

    yield {
        stepNumber: step,
        entities: makeBars(root, 0, "sorted"),
        edges: [],
        description: `Done: the root value is ${root.join(", ")} after visiting ${nodes} node(s).`,
        codeLineNumber: 5,
        layout: "array",
        meta: { depth: 0, remaining: 0, player: 0, vector: [...root], nodes, phase: "done" },
    };
}

/** The Max^n module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "In a two-player zero-sum game one number per position is enough, because whatever helps me hurts you. With three or more players that stops being true: an alliance of two can beat the third, and a player may prefer one loss over another depending on how the others fare. Max^n therefore stores a full payoff vector at every node and lets each mover optimize only their own entry.",
        invariants: [
            "A terminal node's vector is the final score of every player.",
            "At a node owned by player p, the stored vector is the child vector maximizing component p.",
            "Every stored vector is realized by some legal continuation of the game.",
        ],
        correctness:
            "The recursion is well founded because every move removes at least one coin. At a terminal node the payoff is the score vector, which is correct by definition. Inductively, player p at a non-terminal node can choose any legal child, so the best achievable vector for p is the child with the largest p-th component; storing that whole child preserves the exact payoffs the other players would obtain under p's optimal choice. This is exactly the definition of a subgame-perfect equilibrium for the finite perfect-information game.",
        complexityRationale:
            "Without pruning the search visits every node of the game tree, which is exponential in the depth for a branching factor above one. The recursion holds one vector per level, so the extra space is linear in the depth.",
        uses: [
            "Analysis of three-player board games and card games",
            "Multi-agent decision making where coalitions can shift",
            "Teaching why zero-sum minimax does not generalize to many players",
        ],
        references: [
            "Luckhardt and Irani, An Algorithmic Solution of N-Person Games, AAAI 1986",
            "Sturtevant, An Analysis of UCT in Multi-Player Games, 2008",
        ],
        workedExample:
            "Suppose two players have already banked 3 and 1 coins and player 2 holds 2 with one coin left. Taking the last coin gives the vector (3, 1, 3), a tie for first. If instead player 2 could choose a move leading to (4, 2, 2), Max^n would prefer the first vector because component 2 is larger, even though player 0 does better in the second.",
    },
    id: "max-n",
    name: "Max^n Multi-Player Search",
    category: "game",
    complexity: { time: "O(b^d)", space: "O(d)" },
    defaultInput: { coins: 6, takes: [1, 2] },
    visualType: "array",
    run,
    pseudocode: [
        "start the search from the initial position with zero scores",
        "if no coins remain, return the final scores",
        "otherwise let the current player try every legal take",
        "apply a take, search the result, and remember the child vector",
        "keep the child vector that maximizes the mover's own payoff",
        "done: return the chosen vector as this node's value",
    ],
};

export default module;
