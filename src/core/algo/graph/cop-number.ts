/**
 * cop-number.ts - Cop Number by Game-State Attractor
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * In the cops and robber game, k cops and one robber occupy vertices of a
 * graph. The cops move first, each along an edge or staying put, then the
 * robber moves the same way. The cops win by landing on the robber. The cop
 * number c(G) is the smallest k for which the cops have a winning strategy.
 *
 * For a fixed k the module builds the full game graph. A state records the
 * sorted multiset of cop positions, the robber position, and whose turn it is.
 * Capture states are marked winning, then a backward attractor propagates
 * wins: a cops-turn state is winning when some move reaches a winning state,
 * while a robber-turn state is winning only when every robber move does. The
 * smallest k whose attractor covers every robber start for some cop placement
 * is the cop number.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(sum over k of S_k * (D^k + V)) where S_k is the state count
 *   Space: O(S_k * D^k) for the successor and predecessor lists
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - During propagation every vertex stays grey (idle).
 *   - When k cops suffice, their starting vertices are PURPLE (pivot).
 *   - The final frame reports the cop number in meta.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Trees have cop number 1, because the robber can always be cornered.
 *   - Cycles have cop number 2.
 *   - When the graph is disconnected the robber picks a component after the
 *     cops are placed, so the team must cover every component at once.
 *   - For any graph on n vertices, c(G) <= n, since n cops can occupy all
 *     vertices at once.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";
import { makeGraphNodes } from "./graph-util";

type Adjacency = Record<string, string[]>;

const DEFAULT_GRAPH: Adjacency = {
    A: ["B", "E"],
    B: ["A", "C"],
    C: ["B", "D"],
    D: ["C", "E"],
    E: ["D", "A"],
};

function undirectedNeighbors(adjacency: Adjacency, vertices: string[]): number[][] {
    const index = new Map(vertices.map((v, i) => [v, i]));
    const sets: Array<Set<number>> = Array.from(
        { length: vertices.length },
        () => new Set<number>(),
    );
    for (const [from, targets] of Object.entries(adjacency)) {
        for (const to of targets) {
            if (from === to || !index.has(from) || !index.has(to)) continue;
            const i = index.get(from) as number;
            const j = index.get(to) as number;
            sets[i]?.add(j);
            sets[j]?.add(i);
        }
    }
    return sets.map((set) => [...set].sort((a, b) => a - b));
}

/** All nondecreasing k-tuples drawn from 0..n-1. */
function multisets(n: number, k: number): number[][] {
    const out: number[][] = [];
    const current: number[] = [];
    const walk = (start: number): void => {
        if (current.length === k) {
            out.push([...current]);
            return;
        }
        for (let value = start; value < n; value += 1) {
            current.push(value);
            walk(value);
            current.pop();
        }
    };
    walk(0);
    return out;
}

function copMoveTuples(tuple: number[], closed: number[][]): number[][] {
    let accumulator: number[][] = [[]];
    for (const position of tuple) {
        const next: number[][] = [];
        for (const prefix of accumulator) {
            for (const target of closed[position] ?? [position]) next.push([...prefix, target]);
        }
        accumulator = next;
    }
    const seen = new Set<string>();
    const unique: number[][] = [];
    for (const move of accumulator) {
        const sorted = [...move].sort((a, b) => a - b);
        const key = sorted.join(",");
        if (seen.has(key)) continue;
        seen.add(key);
        unique.push(sorted);
    }
    return unique;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Adjacency } | null) ?? {};
    const adjacency: Adjacency = task.graph ?? DEFAULT_GRAPH;
    const vertices = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const labels = vertices.length > 0 ? vertices : ["A"];
    const MAX_VERTICES = 8;
    const n = labels.length;
    const active = labels;
    const nodes: VisualEntity[] = makeGraphNodes(active);
    const neighborList = undirectedNeighbors(adjacency, active);
    const closed = neighborList.map((list, v) => [v, ...list].sort((a, b) => a - b));
    const edges: VisualEdge[] = [];
    const edgeSeen = new Set<string>();
    for (let v = 0; v < n; v += 1) {
        for (const u of neighborList[v] ?? []) {
            if (u <= v) continue;
            const id = `edge-${active[v]}-${active[u]}`;
            if (edgeSeen.has(id)) continue;
            edgeSeen.add(id);
            edges.push({
                id,
                sourceId: `node-${active[v]}`,
                targetId: `node-${active[u]}`,
                label: "",
                state: "idle",
                directed: false,
            });
        }
    }

    let step = 0;
    let copNumber = 0;
    const states: EntityState[] = active.map(() => "idle");

    const snap = (
        description: string,
        line: number,
        meta: Record<string, MetaValue>,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: nodes.map((node, i) => ({ ...node, state: states[i] ?? "idle" })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta: { copNumber, ...meta },
    });

    if (n > MAX_VERTICES) {
        yield snap(
            `Input has ${n} vertices; the exact game-graph attractor is capped at ${MAX_VERTICES}, so the cop number is undecided.`,
            0,
            { copNumber: null, capped: true, vertices: n },
        );
        return;
    }

    for (let k = 1; k <= n && copNumber === 0; k += 1) {
        yield snap(`Try ${k} cop(s).`, 0, { k, phase: "start" });

        const tuples = multisets(n, k);
        const tupleIndex = new Map<string, number>();
        tuples.forEach((tuple, i) => tupleIndex.set(tuple.join(","), i));
        const tupleCount = tuples.length;
        const stateCount = tupleCount * n * 2;
        const stateIndex = (ti: number, robber: number, turn: number): number =>
            (ti * n + robber) * 2 + turn;
        const tupleOf = (state: number): number => Math.floor(state / (n * 2));
        const turnOf = (state: number): number => state % 2;

        yield snap(
            `${tupleCount} cop placement(s), ${n} robber positions, two turns: ${stateCount} states in the game graph.`,
            1,
            { k, states: stateCount, placements: tupleCount },
        );

        const successors: number[][] = Array.from({ length: stateCount }, () => []);
        const predecessors: number[][] = Array.from({ length: stateCount }, () => []);
        const copMoves = tuples.map((tuple) => copMoveTuples(tuple, closed));

        for (let ti = 0; ti < tupleCount; ti += 1) {
            const moves = copMoves[ti] ?? [];
            const moveIndices = moves.map((move) => tupleIndex.get(move.join(",")) as number);
            for (let robber = 0; robber < n; robber += 1) {
                for (let turn = 0; turn < 2; turn += 1) {
                    const state = stateIndex(ti, robber, turn);
                    if (turn === 0) {
                        for (const moveIndex of moveIndices) {
                            successors[state]?.push(stateIndex(moveIndex, robber, 1));
                        }
                    } else {
                        for (const next of closed[robber] ?? [robber]) {
                            successors[state]?.push(stateIndex(ti, next, 0));
                        }
                    }
                }
            }
        }
        for (let state = 0; state < stateCount; state += 1) {
            for (const next of successors[state] ?? []) predecessors[next]?.push(state);
        }

        const winning: boolean[] = new Array<boolean>(stateCount).fill(false);
        const remaining: number[] = new Array<number>(stateCount).fill(0);
        for (let state = 0; state < stateCount; state += 1) {
            if (turnOf(state) === 1) remaining[state] = (successors[state] ?? []).length;
        }
        let queue: number[] = [];
        for (let ti = 0; ti < tupleCount; ti += 1) {
            for (const position of tuples[ti] ?? []) {
                for (let turn = 0; turn < 2; turn += 1) {
                    const state = stateIndex(ti, position, turn);
                    if (!winning[state]) {
                        winning[state] = true;
                        queue.push(state);
                    }
                }
            }
        }
        const captureStates = queue.length;
        yield snap(
            `Mark ${captureStates} capture states (a cop already shares the robber's vertex) as winning.`,
            2,
            {
                k,
                states: stateCount,
                captureStates,
                winning: captureStates,
            },
        );

        let winningCount = captureStates;
        let round = 0;
        const history: Array<{
            round: number;
            copWins: number;
            robberWins: number;
            winning: number;
        }> = [];
        while (queue.length > 0) {
            round += 1;
            const wave = queue;
            queue = [];
            let copWins = 0;
            let robberWins = 0;
            for (const state of wave) {
                for (const previous of predecessors[state] ?? []) {
                    if (winning[previous]) continue;
                    if (turnOf(previous) === 0) {
                        winning[previous] = true;
                        queue.push(previous);
                        copWins += 1;
                    } else {
                        remaining[previous] = (remaining[previous] ?? 0) - 1;
                        if ((remaining[previous] ?? 0) <= 0) {
                            winning[previous] = true;
                            queue.push(previous);
                            robberWins += 1;
                        }
                    }
                }
            }
            winningCount += copWins + robberWins;
            history.push({ round, copWins, robberWins, winning: winningCount });
        }

        let witness: number[] | null = null;
        for (let ti = 0; ti < tupleCount && !witness; ti += 1) {
            let covers = true;
            for (let robber = 0; robber < n; robber += 1) {
                if (!winning[stateIndex(ti, robber, 0)]) {
                    covers = false;
                    break;
                }
            }
            if (covers) witness = tuples[ti] ?? null;
        }

        for (const entry of history) {
            yield snap(`Round ${entry.round} of backward propagation.`, 3, {
                k,
                round: entry.round,
                winning: entry.winning - entry.copWins - entry.robberWins,
            });
            yield snap(
                `${entry.copWins} cops-turn state(s) now winning: some cop move reaches a win.`,
                4,
                {
                    k,
                    round: entry.round,
                    copWins: entry.copWins,
                    winning: entry.winning - entry.robberWins,
                },
            );
            yield snap(
                `${entry.robberWins} robber-turn state(s) now winning: every robber move reaches a win.`,
                5,
                { k, round: entry.round, robberWins: entry.robberWins, winning: entry.winning },
            );
        }

        if (witness) {
            copNumber = k;
            for (let v = 0; v < n; v += 1) states[v] = witness.includes(v) ? "pivot" : "idle";
            yield snap(
                `With ${k} cop(s) placed on {${witness.map((v) => active[v]).join(", ")}} every robber start is losing; the cop number is ${k}.`,
                7,
                { k, placement: witness.map((v) => active[v]).join(","), copNumber: k },
            );
        } else {
            yield snap(`No placement with ${k} cop(s) covers every robber start; increase k.`, 6, {
                k,
                rounds: round,
                winning: winningCount,
                states: stateCount,
            });
        }
    }

    if (copNumber === 0) {
        copNumber = n;
        yield snap(`${n} cop(s) can occupy every vertex, so the cop number is ${n}.`, 7, {
            placement: active.join(","),
            copNumber: n,
        });
    }
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A cop chases a robber who can see every cop. For one cop to win, the graph must be dismantlable: there must always be a vertex whose neighborhood sits inside another vertex's neighborhood, so the cop can shadow it and never lose ground. More cops buy more room, and the smallest winning team size is the cop number.",
        invariants: [
            "The winning set is grown only by sound rules: an existential rule for the cops and a universal rule for the robber.",
            "Every state in the winning set has a strategy that reaches capture.",
            "A state outside the winning set lets the robber avoid capture forever.",
        ],
        correctness:
            "The attractor computes the least set of states containing every capture state and closed under the two rules. This is exactly the set of states from which the cops can force capture: soundness is by induction on the propagation order, and completeness holds because any state with a winning strategy has a strategy tree whose leaves are captures, which the attractor discovers bottom-up. Checking all robber starts for a fixed cop placement therefore decides whether k cops win, and trying k in increasing order returns the cop number.",
        complexityRationale:
            "For a fixed k there are at most C(n+k-1, k) * n * 2 states. Each cops-turn state has at most (max degree + 1)^k successors and each robber-turn state at most n + 1. The attractor visits every state and edge once, so the work per k is proportional to the game graph size, and the sum over k gives the stated bound. The successor and predecessor lists dominate the space.",
        uses: [
            "Pursuit-evasion analysis of road and communication networks",
            "Measuring how hard a graph is to search with moving searchers",
            "Structural graph theory and treewidth-inspired search parameters",
        ],
        references: [
            "Aigner and Fromme, A Game of Cops and Robbers, 1984",
            "Bonato and Nowakowski, The Game of Cops and Robbers on Graphs, 2011",
            "Seymour and Thomas, Graph Searching and a Min-Max Theorem for Tree-Width, 1993",
        ],
        workedExample:
            "On a path one cop wins: it walks toward the robber, who has nowhere to pass it. On a 5-cycle one cop cannot win, because the robber keeps opposite the cop, but two cops squeeze it from both sides, so the cop number is 2. On a star one cop wins by walking to the center, after which the robber is trapped on a leaf.",
    },
    id: "cop-number",
    name: "Cop Number",
    category: "graph",
    complexity: { time: "O(sum_k S_k * (D^k + V))", space: "O(S_k * D^k)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "for k <- 1, 2, ...",
        "  build states (cop positions, robber position, turn)",
        "  mark every capture state as winning",
        "  repeat until no new states are reached",
        "    on a cops' turn, mark a state winning if some cop move reaches a win",
        "    on a robber's turn, mark a state winning if every robber move reaches a win",
        "  until no new state is marked",
        "  if some cop placement wins against every robber start, return k",
    ],
};

export default module;
