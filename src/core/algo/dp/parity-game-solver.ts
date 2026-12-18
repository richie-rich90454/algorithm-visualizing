/**
 * parity-game-solver.ts - Zielonka's Recursive Algorithm for Parity Games.
 *
 * A parity game is a directed graph whose vertices belong to one of two
 * players and carry priorities. Play follows one edge forever; player 0 wins
 * if the highest priority seen infinitely often is even, player 1 otherwise.
 * Zielonka's algorithm repeatedly takes the highest priority, attracts its
 * vertices for the owning player, solves the rest, and either keeps the
 * attractor or hands it to the opponent.
 *
 * Time O(n^d) in the worst case with d priorities, space O(n) per level.
 */
import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "../graph/graph-util";

interface Task {
    vertices?: string[];
    owners?: number[];
    priorities?: number[];
    edges?: Record<string, string[]>;
}

type RegionPair = { 0: Set<string>; 1: Set<string> };

function difference(allowed: Set<string>, removed: Set<string>): Set<string> {
    const result = new Set<string>();
    for (const v of allowed) if (!removed.has(v)) result.add(v);
    return result;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const vertices = (Array.isArray(task.vertices) ? task.vertices : ["A", "B", "C", "D"]).slice(
        0,
        12,
    );
    const owners = task.owners ?? [0, 1, 0, 1];
    const priorities = task.priorities ?? [2, 1, 0, 3];
    const adjacency = task.edges ?? { A: ["B", "C"], B: ["A"], C: ["D"], D: ["C"] };

    const owner = new Map<string, number>();
    const priority = new Map<string, number>();
    vertices.forEach((v, i) => {
        owner.set(v, (owners[i] ?? 0) % 2);
        priority.set(v, Math.max(0, Math.floor(priorities[i] ?? 0)));
    });
    const successors = new Map<string, string[]>();
    for (const v of vertices) {
        successors.set(
            v,
            (adjacency[v] ?? []).filter((u) => owner.has(u)),
        );
    }

    const baseNodes = makeGraphNodes(vertices);
    const baseEdges = makeGraphEdges(
        Object.fromEntries(vertices.map((v) => [v, successors.get(v) ?? []])),
    );

    let step = 0;
    const makeFrame = (
        description: string,
        line: number,
        region: Set<string> = new Set(),
        result: RegionPair | null = null,
        target: Set<string> = new Set(),
        maxPriority = -1,
        player = -1,
    ): VisualFrame => {
        const entities: VisualEntity[] = baseNodes.map((node) => {
            const v = String(node.metadata["label"]);
            const state: EntityState = result
                ? result[0].has(v)
                    ? "sorted"
                    : result[1].has(v)
                      ? "swapped"
                      : "idle"
                : target.has(v)
                  ? "highlight"
                  : region.has(v)
                    ? "visited"
                    : "idle";
            return {
                ...node,
                label: `${v} p${priority.get(v) ?? 0}`,
                state,
                metadata: {
                    ...node.metadata,
                    owner: owner.get(v) ?? 0,
                    priority: priority.get(v) ?? 0,
                },
            };
        });
        const edges: VisualEdge[] = baseEdges.map((edge) => {
            const from = edge.sourceId.replace("node-", "");
            const to = edge.targetId.replace("node-", "");
            return {
                ...edge,
                state: region.has(from) && region.has(to) ? "path" : "idle",
            };
        });
        return {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                maxPriority,
                player,
                region: [...region].sort(),
                target: [...target].sort(),
                winning0: result ? [...result[0]].sort() : [],
                winning1: result ? [...result[1]].sort() : [],
            },
        };
    };

    function* attractor(
        seed: Set<string>,
        player: number,
        allowed: Set<string>,
    ): Generator<VisualFrame, Set<string>, unknown> {
        const region = new Set<string>([...seed].filter((v) => allowed.has(v)));
        yield makeFrame(
            `Attractor of {${[...region].join(", ")}} for player ${player}.`,
            3,
            region,
            null,
            seed,
        );
        step += 1;
        let changed = true;
        while (changed) {
            changed = false;
            for (const v of allowed) {
                if (region.has(v)) continue;
                const outs = (successors.get(v) ?? []).filter((u) => allowed.has(u));
                const controlled = owner.get(v) === player;
                const forced = controlled
                    ? outs.some((u) => region.has(u))
                    : outs.length === 0 || outs.every((u) => region.has(u));
                if (!forced) continue;
                region.add(v);
                changed = true;
                yield makeFrame(
                    `Add ${v}: ${controlled ? "player" : "opponent"} ${owner.get(v)} vertex ${controlled ? "has an edge into" : "has every edge inside"} the attractor.`,
                    3,
                    region,
                    null,
                    seed,
                );
                step += 1;
            }
        }
        return region;
    }

    function* solve(allowed: Set<string>): Generator<VisualFrame, RegionPair, unknown> {
        if (allowed.size === 0) {
            yield makeFrame("The subgame is empty, so both winning regions are empty.", 0);
            step += 1;
            return { 0: new Set<string>(), 1: new Set<string>() };
        }
        const ordered = [...allowed];
        const maxPriority = Math.max(...ordered.map((v) => priority.get(v) ?? 0));
        yield makeFrame(
            `Subgame on {${ordered.join(", ")}}: highest priority ${maxPriority}.`,
            1,
            allowed,
            null,
            new Set(),
            maxPriority,
        );
        step += 1;

        const target = new Set(ordered.filter((v) => priority.get(v) === maxPriority));
        const player = maxPriority % 2;
        yield makeFrame(
            `U = {${[...target].join(", ")}} has priority ${maxPriority}, which belongs to player ${player}.`,
            2,
            allowed,
            null,
            target,
            maxPriority,
            player,
        );
        step += 1;

        const attractorRegion = yield* attractor(target, player, allowed);
        const rest = difference(allowed, attractorRegion);
        yield makeFrame(
            `Player ${player} attracts {${[...attractorRegion].join(", ")}}; solve the remaining {${[...rest].join(", ")}}.`,
            4,
            attractorRegion,
            null,
            target,
            maxPriority,
            player,
        );
        step += 1;

        const sub = yield* solve(rest);
        const opponent = (1 - player) as 0 | 1;
        if (sub[opponent].size === 0) {
            const result: RegionPair = { 0: new Set(sub[0]), 1: new Set(sub[1]) };
            for (const v of attractorRegion) result[player as 0 | 1].add(v);
            yield makeFrame(
                `Player ${opponent} has no region left, so player ${player} keeps the attractor.`,
                5,
                attractorRegion,
                result,
                target,
                maxPriority,
                player,
            );
            step += 1;
            return result;
        }

        const opponentRegion = yield* attractor(sub[opponent], opponent, allowed);
        const rest2 = difference(allowed, opponentRegion);
        yield makeFrame(
            `Player ${opponent} attracts {${[...opponentRegion].join(", ")}}; solve {${[...rest2].join(", ")}} again.`,
            6,
            opponentRegion,
            null,
            sub[opponent],
            maxPriority,
            opponent,
        );
        step += 1;
        const sub2 = yield* solve(rest2);
        const result: RegionPair = { 0: new Set(sub2[0]), 1: new Set(sub2[1]) };
        for (const v of opponentRegion) result[opponent].add(v);
        yield makeFrame(
            `Restore {${[...opponentRegion].join(", ")}} to player ${opponent} and return both regions.`,
            7,
            opponentRegion,
            result,
            sub[opponent],
            maxPriority,
            opponent,
        );
        step += 1;
        return result;
    }

    const solver = solve(new Set(vertices));
    let next = solver.next();
    while (!next.done) {
        yield next.value;
        next = solver.next();
    }
    const final = next.value;
    yield makeFrame(
        `Done: player 0 wins {${[...final[0]].sort().join(", ")}} and player 1 wins {${[...final[1]].sort().join(", ")}}.`,
        8,
        new Set(),
        final,
    );
}

const module: AlgorithmModule = {
    id: "parity-game-solver",
    name: "Parity Game Solver (Zielonka)",
    category: "dynamic-programming",
    complexity: { time: "O(n^d)", space: "O(n)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D"],
        owners: [0, 1, 0, 1],
        priorities: [2, 1, 0, 3],
        edges: { A: ["B", "C"], B: ["A"], C: ["D"], D: ["C"] },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "if the subgame is empty, return two empty winning regions",
        "take the highest priority in the subgame",
        "let U be its vertices and p the player who owns that priority",
        "compute the attractor A of U for player p",
        "solve the subgame with A removed",
        "if the opponent has no region there, add A to player p and return",
        "otherwise attract the opponent's region, remove it, and solve again",
        "restore the removed region to its player and return",
        "done: report both winning regions",
    ],
    education: {
        intuition:
            "The highest priority on the board dominates any play that visits it infinitely often. Player p can try to force play into those vertices forever, which is exactly what an attractor captures: p vertices with an escape edge into the set and opponent vertices with no escape. If the opponent still wins somewhere outside, that region is pulled in for the opponent and the remaining game is solved again. Each step strictly shrinks the board, so the recursion terminates.",
        invariants: [
            "An attractor is closed under the opponent's choices: every opponent vertex in it has all successors in it.",
            "Every returned winning region is a subset of the allowed subgame.",
            "The two returned regions are disjoint and cover the allowed subgame.",
        ],
        correctness:
            "Zielonka's algorithm relies on the fact that a player who can attract the maximum-priority vertices can force infinitely many visits to them. If the opponent has no winning region in the remainder, the attractor together with player p's remainder is a winning region, because p can stay in the attractor or fall into a winning remainder. Otherwise the opponent's attractor is removed and the argument recurses on a strictly smaller subgame. Induction on the number of vertices proves the returned partition is exactly the winning partition.",
        complexityRationale:
            "Each recursive level removes at least one vertex, and attractor computations take O(n + m) per call. The worst case is exponential in the number of priorities, often quoted as O(n^d), while memory is linear in the current subgame plus the recursion stack.",
        uses: [
            "Model checking mu-calculus and modal fixed-point logics",
            "Synthesis of reactive controllers from temporal specifications",
            "Solving infinite-duration games and verifying parity conditions",
        ],
        references: [
            "Zielonka, Infinite Games on Finitely Coloured Graphs, Theoretical Computer Science, 1998",
            "Emerson and Jutla, Tree Automata, Mu-Calculus and Determinacy, FOCS 1991",
            "Gradel, Thomas, and Wilke, Automata, Logics, and Infinite Games",
        ],
        workedExample:
            "With priorities 2, 1, 0, 3 on A, B, C, D and the cycle A-B plus C-D, the maximum priority 3 belongs to player 1 at D. Player 1 attracts C and D, while player 0 wins A and B by staying on the even-priority cycle. The final partition is {A, B} for player 0 and {C, D} for player 1.",
    },
};

export default module;
