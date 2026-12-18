/**
 * graph-prisoners-dilemma.ts – Spatial Iterated Prisoner's Dilemma
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Every vertex of a graph plays the prisoner's dilemma against each neighbor
 * and collects its payoff. After a round, each vertex compares its score with
 * its neighbors and copies the strategy of the best-scoring one (itself when
 * it is already the best). Cooperators can survive in clusters even though a
 * lone cooperator is always exploited, which is the spatial reciprocity
 * phenomenon studied by Nowak and May.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(rounds * (V + E))
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices that will switch strategy are YELLOW (comparing).
 *   - Cooperators are GREEN (sorted); defectors are RED (error).
 *   - The edge to the copied neighbor is BLUE (active).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The payoff of a vertex is the sum over its incident edges only.
 *   - Updates are synchronous: all scores are computed before any copy.
 *   - With T > R > P > S a lone defector always beats a lone cooperator.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Strategy = "C" | "D";

type PdInput = {
    graph?: Record<string, string[]>;
    strategies?: Record<string, Strategy>;
    rounds?: number;
    temptation?: number;
    reward?: number;
    punishment?: number;
    sucker?: number;
};

/**
 * The spatial prisoner's dilemma generator.
 *
 * @param input `{ graph, strategies, rounds, temptation, reward, punishment,
 *        sucker }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as PdInput | null) ?? {};
    const graph = task.graph ?? {
        A: ["B", "H"],
        B: ["A", "C"],
        C: ["B", "D"],
        D: ["C", "E"],
        E: ["D", "F"],
        F: ["E", "G"],
        G: ["F", "H"],
        H: ["G", "A"],
    };
    const ids = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
    const source = task.strategies ?? {
        A: "C",
        B: "C",
        C: "D",
        D: "D",
        E: "C",
        F: "C",
        G: "D",
        H: "D",
    };
    const strategy: Record<string, Strategy> = {};
    for (const id of ids) strategy[id] = source[id] === "D" ? "D" : "C";
    const rounds = Math.max(0, Math.min(100, Math.floor(task.rounds ?? 8)));
    const temptation = task.temptation ?? 5;
    const reward = task.reward ?? 3;
    const punishment = task.punishment ?? 1;
    const sucker = task.sucker ?? 0;

    // Undirected adjacency, deduplicated and deterministic.
    const neighbors = new Map<string, string[]>();
    for (const id of ids) neighbors.set(id, []);
    const pairs: Array<[string, string]> = [];
    const seen = new Set<string>();
    for (const u of ids) {
        for (const raw of [...(graph[u] ?? [])].sort()) {
            const v = String(raw);
            if (!neighbors.has(v) || u === v) continue;
            const key = [u, v].sort().join("|");
            if (seen.has(key)) continue;
            seen.add(key);
            pairs.push(key.split("|") as [string, string]);
            neighbors.get(u)?.push(v);
            neighbors.get(v)?.push(u);
        }
    }

    const payoff = (a: Strategy, b: Strategy): number => {
        if (a === "C") return b === "C" ? reward : sucker;
        return b === "C" ? temptation : punishment;
    };

    const nodes: VisualEntity[] = ids.map((id) => ({
        id: `node-${id}`,
        type: "node" as const,
        label: strategy[id] as string,
        value: id,
        state: strategy[id] === "C" ? "sorted" : "error",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { strategy: strategy[id] as string, score: 0 },
    }));
    const nodeById = new Map(nodes.map((node) => [node.id, node]));
    const edges: VisualEdge[] = pairs.map(([u, v]) => ({
        id: `edge-${u}-${v}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: "",
        state: "idle",
        directed: false,
    }));

    let step = 0;
    const emit = (message: string, line: number, meta: VisualFrame["meta"]): VisualFrame => ({
        stepNumber: step++,
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
        description: message,
        codeLineNumber: line,
        layout: "graph",
        meta,
    });

    const cooperation = (): number =>
        ids.length === 0 ? 0 : ids.filter((id) => strategy[id] === "C").length / ids.length;
    const scores: Record<string, number> = {};
    const scoreSnapshot = (): Record<string, number> => ({ ...scores });

    yield emit(`Seed ${ids.length} vertices with cooperate (C) or defect (D).`, 0, {
        strategies: Object.fromEntries(ids.map((id) => [id, strategy[id]])),
        cooperation: cooperation(),
    });

    for (let round = 1; round <= rounds; round += 1) {
        for (const id of ids) scores[id] = 0;
        for (const [u, v] of pairs) {
            scores[u] = (scores[u] ?? 0) + payoff(strategy[u] as Strategy, strategy[v] as Strategy);
            scores[v] = (scores[v] ?? 0) + payoff(strategy[v] as Strategy, strategy[u] as Strategy);
        }
        let meanScore = 0;
        for (const id of ids) {
            meanScore += scores[id] ?? 0;
            const node = nodeById.get(`node-${id}`);
            if (node) {
                node.metadata = { ...node.metadata, score: scores[id] ?? 0 };
                node.label = `${strategy[id]}${scores[id] ?? 0}`;
            }
        }
        meanScore = ids.length === 0 ? 0 : meanScore / ids.length;
        yield emit(`Round ${round}: every vertex collected its payoffs.`, 1, {
            round,
            scores: scoreSnapshot(),
            meanScore,
            cooperation: cooperation(),
        });

        const best: Record<string, string> = {};
        for (const id of ids) {
            let bestId = id;
            for (const neighbor of neighbors.get(id) ?? []) {
                const candidate = scores[neighbor] ?? 0;
                const incumbent = scores[bestId] ?? 0;
                if (candidate > incumbent || (candidate === incumbent && neighbor < bestId)) {
                    bestId = neighbor;
                }
            }
            best[id] = bestId;
        }
        for (const node of nodes) node.state = "idle";
        for (const id of ids) {
            const target = best[id] as string;
            if (target !== id && (scores[target] ?? 0) > (scores[id] ?? 0)) {
                const node = nodeById.get(`node-${id}`);
                if (node) node.state = "comparing";
                const edge = edges.find(
                    (candidate) =>
                        (candidate.sourceId === `node-${id}` &&
                            candidate.targetId === `node-${target}`) ||
                        (candidate.sourceId === `node-${target}` &&
                            candidate.targetId === `node-${id}`),
                );
                if (edge) edge.state = "active";
            }
        }
        yield emit(`Each vertex looks at its highest-scoring neighbor.`, 2, {
            round,
            best: Object.fromEntries(ids.map((id) => [id, best[id] as string])),
            scores: scoreSnapshot(),
        });

        let switches = 0;
        const snapshot = { ...strategy };
        for (const id of ids) {
            const target = best[id] as string;
            if (target !== id && (scores[target] ?? 0) > (scores[id] ?? 0)) {
                strategy[id] = snapshot[target] as Strategy;
                switches += 1;
                const node = nodeById.get(`node-${id}`);
                if (node) {
                    node.state = "swapped";
                    node.label = strategy[id] as string;
                    node.metadata = { ...node.metadata, strategy: strategy[id] as string };
                }
            } else {
                const node = nodeById.get(`node-${id}`);
                if (node) node.state = strategy[id] === "C" ? "sorted" : "error";
            }
        }
        yield emit(`${switches} vertex/vertices copied a better strategy.`, 3, {
            round,
            switches,
            cooperation: cooperation(),
            meanScore,
        });

        yield emit(`Round ${round} finished; continue for the remaining rounds.`, 4, {
            round,
            cooperation: cooperation(),
        });
    }

    // Recompute the payoff of the final configuration for the summary.
    for (const id of ids) scores[id] = 0;
    for (const [u, v] of pairs) {
        scores[u] = (scores[u] ?? 0) + payoff(strategy[u] as Strategy, strategy[v] as Strategy);
        scores[v] = (scores[v] ?? 0) + payoff(strategy[v] as Strategy, strategy[u] as Strategy);
    }
    let finalMean = 0;
    for (const id of ids) finalMean += scores[id] ?? 0;
    finalMean = ids.length === 0 ? 0 : finalMean / ids.length;

    yield emit(
        `Done after ${rounds} round(s): cooperation rate ${(cooperation() * 100).toFixed(1)}%.`,
        5,
        {
            cooperation: cooperation(),
            meanScore: finalMean,
            strategies: Object.fromEntries(ids.map((id) => [id, strategy[id]])),
            scores: scoreSnapshot(),
        },
    );
}

/** The spatial prisoner's dilemma module, registered with the engine. */
const module: AlgorithmModule = {
    id: "graph-prisoners-dilemma",
    name: "Spatial Prisoner's Dilemma",
    category: "graph",
    complexity: { time: "O(rounds * (V + E))", space: "O(V + E)" },
    defaultInput: {
        graph: {
            A: ["B", "H"],
            B: ["A", "C"],
            C: ["B", "D"],
            D: ["C", "E"],
            E: ["D", "F"],
            F: ["E", "G"],
            G: ["F", "H"],
            H: ["G", "A"],
        },
        strategies: { A: "C", B: "C", C: "D", D: "D", E: "C", F: "C", G: "D", H: "D" },
        rounds: 8,
        temptation: 5,
        reward: 3,
        punishment: 1,
        sucker: 0,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "seed each vertex with cooperate or defect",
        "each vertex sums payoffs against all neighbors",
        "each vertex finds its highest-scoring neighbor",
        "copy that neighbor's strategy when it scored higher",
        "repeat for the chosen number of rounds",
        "done: report cooperation rate and mean payoff",
    ],
    education: {
        intuition:
            "A cooperator surrounded by cooperators thrives, while a cooperator next to defectors is exploited. Letting vertices imitate their richest neighbor turns the graph into a patchwork where cooperative clusters can defend themselves, even though defection wins locally.",
        invariants: [
            "Scores are computed from the strategies at the start of the round, before any copy.",
            "A vertex changes strategy only when a neighbor strictly outscored it.",
            "The payoff of each edge is counted once for each endpoint.",
        ],
        correctness:
            "The frame sequence performs exactly one synchronous payoff pass followed by one synchronous imitation pass per round. Since the score array is snapshotted before any strategy changes, the update order cannot affect the result, and the final meta reports the same strategies the loop holds.",
        complexityRationale:
            "Each round touches every edge twice for payoffs and every edge again for the best-neighbor scan, so a round is O(V + E). Repeating for the round budget gives O(rounds * (V + E)); the graph and per-vertex arrays use O(V + E) space.",
        uses: [
            "Modeling the evolution of cooperation on networks",
            "Studying spatial reciprocity in game theory",
            "Teaching payoff matrices and synchronous updates",
        ],
        references: [
            "Axelrod, R. and Hamilton, W. D. (1981). The evolution of cooperation. Science 211, 1390-1396.",
            "Nowak, M. A. and May, R. M. (1992). Evolutionary games and spatial chaos. Nature 359, 826-829.",
            "Nowak, M. A. (2006). Evolutionary Dynamics. Harvard University Press.",
        ],
        workedExample:
            "Two neighbors, a cooperator C and a defector D, with T=5, R=3, P=1, S=0: the cooperator gets 0 from this edge and the defector gets 5. The defector out-scores the cooperator, so the cooperator copies D unless other cooperative neighbors lift its total above the defector's.",
    },
};

export default module;
