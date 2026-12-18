/**
 * reachability-game-attractor.ts - Reachability game solved by attractor
 *
 * A directed graph is split between player 0, who wants to reach a target set
 * T, and player 1, who wants to avoid it forever. Player 0 controls the nodes
 * in P0, player 1 the nodes in P1. The winning region for player 0 is the
 * attractor of T, computed by the least fixpoint:
 *
 *   A_0 = T
 *   A_{k+1} = A_k
 *             ∪ { v in P0 : some successor of v is in A_k }
 *             ∪ { v in P1 : every successor of v is in A_k }
 *
 * Time O(V + E) per iteration, Space O(V + E).
 */
import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Input = {
    nodes?: string[];
    adjacency?: Record<string, string[]>;
    owner?: Record<string, 0 | 1>;
    target?: string[];
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const names = (
        Array.isArray(task.nodes) ? task.nodes : ["s0", "s1", "s2", "s3", "s4", "s5"]
    ).slice(0, 20);
    const known = new Set(names);
    const rawAdjacency = task.adjacency ?? {
        s0: ["s1", "s2"],
        s1: ["s3"],
        s2: ["s4"],
        s3: ["s1", "s5"],
        s4: ["s5"],
        s5: ["s5"],
    };
    const adjacency: Record<string, string[]> = {};
    for (const [source, neighbors] of Object.entries(rawAdjacency)) {
        if (!known.has(source)) continue;
        adjacency[source] = (Array.isArray(neighbors) ? neighbors : [])
            .filter((v): v is string => typeof v === "string" && known.has(v))
            .slice(0, 60);
    }
    const owner = task.owner ?? { s0: 0, s1: 1, s2: 0, s3: 1, s4: 1, s5: 0 };
    const target = (Array.isArray(task.target) ? task.target : ["s5"]).slice(0, 20);

    const nodes: VisualEntity[] = names.map((name, index) => ({
        id: `node-${name}`,
        type: "node" as const,
        label: `${name}:P${owner[name] ?? 0}`,
        value: name,
        state: "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, owner: owner[name] ?? 0 },
    }));

    const edges: VisualEdge[] = [];
    for (const [source, neighbors] of Object.entries(adjacency)) {
        for (const targetName of neighbors) {
            edges.push({
                id: `edge-${source}-${targetName}`,
                sourceId: `node-${source}`,
                targetId: `node-${targetName}`,
                label: "",
                state: "idle",
                directed: true,
            });
        }
    }

    const attractor = new Set<string>(target);
    const targetSet = new Set<string>(target);
    let step = 0;

    const frame = (
        line: number,
        description: string,
        current: string | null = null,
        iteration = 0,
    ): VisualFrame => {
        const successors = current ? (adjacency[current] ?? []) : [];
        return {
            stepNumber: step++,
            entities: nodes.map((nd) => {
                const name = String(nd.value);
                let state: EntityState = "unvisited";
                if (attractor.has(name)) state = targetSet.has(name) ? "highlight" : "sorted";
                if (successors.includes(name)) state = "active";
                if (current === name) state = "comparing";
                return { ...nd, state };
            }),
            edges: edges.map((e) => ({
                ...e,
                state: (current && e.sourceId === `node-${current}`
                    ? "comparing"
                    : attractor.has(e.sourceId.slice(5)) && attractor.has(e.targetId.slice(5))
                      ? "path"
                      : "idle") as EntityState,
            })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: { iteration, attractorSize: attractor.size, current: current ?? "" },
        };
    };

    yield frame(
        0,
        `Reachability game on ${names.length} nodes with target {${target.join(", ")}}.`,
        null,
        0,
    );

    yield frame(
        1,
        `Initialize the attractor with the target set: {${[...attractor].join(", ")}}.`,
        null,
        0,
    );

    let iteration = 0;
    for (;;) {
        iteration += 1;
        let added = false;
        for (const name of names) {
            if (attractor.has(name)) continue;
            const player = owner[name] ?? 0;
            const successors = adjacency[name] ?? [];
            const inAttractor = successors.filter((s) => attractor.has(s));
            yield frame(
                2,
                `Check ${name} (player ${player}): ${inAttractor.length}/${successors.length} successors already in the attractor.`,
                name,
                iteration,
            );
            const wins =
                player === 0
                    ? inAttractor.length > 0
                    : successors.length > 0 && inAttractor.length === successors.length;
            if (wins) {
                attractor.add(name);
                added = true;
                yield frame(
                    player === 0 ? 3 : 4,
                    player === 0
                        ? `${name} is player 0 and has a successor in the attractor, so add it.`
                        : `${name} is player 1 and all successors are in the attractor, so add it.`,
                    name,
                    iteration,
                );
            } else {
                yield frame(
                    5,
                    player === 0
                        ? `${name} stays out: no successor reaches the attractor yet.`
                        : `${name} stays out: player 1 can still escape to a node outside the attractor.`,
                    name,
                    iteration,
                );
            }
        }
        if (!added) break;
    }

    const final = frame(
        6,
        `Least fixpoint reached: player 0 can force the target from {${[...attractor].sort().join(", ")}}.`,
        null,
        iteration,
    );
    final.meta["winning"] = [...attractor].sort();
    yield final;
}

const module: AlgorithmModule = {
    id: "reachability-game-attractor",
    name: "Reachability Game (Attractor)",
    category: "dynamic-programming",
    complexity: { time: "O((V + E)·V)", space: "O(V + E)" },
    defaultInput: {
        nodes: ["s0", "s1", "s2", "s3", "s4", "s5"],
        adjacency: {
            s0: ["s1", "s2"],
            s1: ["s3"],
            s2: ["s4"],
            s3: ["s1", "s5"],
            s4: ["s5"],
            s5: ["s5"],
        },
        owner: { s0: 0, s1: 1, s2: 0, s3: 1, s4: 1, s5: 0 },
        target: ["s5"],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "set up the directed game graph, each node owned by player 0 or player 1, and the target set T",
        "initialize the attractor A <- T",
        "repeat until no node is added",
        "player-0 node: add v when at least one successor is in A",
        "player-1 node: add v when every successor is in A",
        "nodes outside A stay outside when their condition fails",
        "answer <- A, the set of nodes from which player 0 can force reaching T",
    ],
    education: {
        intuition:
            "Player 0 wants to reach a target, player 1 wants to avoid it forever, and they take turns moving a token along directed edges from the nodes each controls. Starting from the target and growing outward is the attractor construction: a player-0 node enters as soon as it has one good move, while a player-1 node enters only when every move is already good for player 0. The least set closed under these rules is exactly the winning region.",
        invariants: [
            "Every node in the attractor can force reaching the target in finitely many steps.",
            "A player-0 node is added only when one successor is already in the attractor.",
            "A player-1 node is added only when all of its successors are already in the attractor.",
            "The attractor only grows, so the iteration is monotone.",
        ],
        correctness:
            "Soundness: by induction on the iteration, every added node has a strategy that reaches the target. A player-0 node picks the successor already in the attractor; a player-1 node cannot leave it because all successors are inside. Completeness: nodes outside the final set form a trap for player 0. Player 1 can keep the token there forever, because every outside player-1 node has an outside successor and every outside player-0 node has only outside successors. Hence the complement is exactly the region where player 1 can avoid the target, and the attractor is the winning region for player 0.",
        complexityRationale:
            "Each iteration scans every node and its outgoing edges, costing O(V + E), and every iteration except the last adds at least one node, so there are at most V + 1 iterations. The total is O((V + E) * V), which is O(V(V + E)); with a queue of affected predecessors it can be tightened to O(V + E). The graph and attractor set use O(V + E) space.",
        uses: [
            "Controller synthesis for safety and reachability specifications",
            "Solving games in verification and model checking",
            "Computing winning regions in alternating graph search",
            "A core subroutine inside parity-game solvers",
        ],
        references: [
            "Thomas, 'On the Synthesis of Strategies in Infinite Games', STACS 1995",
            "Grädel, Thomas, and Wilke, Automata, Logics, and Infinite Games, Springer 2002",
            "Chatterjee and Henzinger, 'A Survey of Stochastic omega-Regular Games', 2012",
        ],
        workedExample:
            "With target {s5}, node s4 is owned by player 1 and has only successor s5, so s4 enters. Node s2 is owned by player 0 and can move to s4, so s2 enters. Node s0 can move to s2, so s0 enters. Node s3 has successors s1 and s5; s1 is outside, so player 1 can escape and s3 never enters. The final attractor is {s0, s2, s4, s5}.",
    },
};

export default module;
