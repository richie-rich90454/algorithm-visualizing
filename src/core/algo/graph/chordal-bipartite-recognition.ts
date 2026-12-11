/**
 * chordal-bipartite-recognition.ts - Chordal Bipartite Recognition
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A bipartite graph is chordal bipartite when every cycle of length six or
 * more has a chord. The class has a perfect elimination scheme for edges: an
 * edge (u, v) is bisimplicial when the neighbors of u and the neighbors of v
 * are pairwise cross-adjacent, so their union induces a complete bipartite
 * graph. Removing bisimplicial edges one at a time empties exactly the chordal
 * bipartite graphs. If an edge remains but no edge is bisimplicial, an induced
 * cycle of length six or more survives and the answer is no.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E^2 * V) for the repeated edge scan and neighborhood test
 *   Space: O(V + E) for adjacency sets and the alive-edge set
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The bisimplicial edge under test is YELLOW (comparing).
 *   - Vertices left without edges are GREEN (sorted); a blocked graph is RED
 *     (error).
 *   - meta reports the remaining edges, the eliminated count, and the verdict.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

type Adj = Record<string, string[]>;

const edgeKey = (a: string, b: string): string => (a < b ? `${a}|${b}` : `${b}|${a}`);

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Adj } | null) ?? {};
    const raw: Adj = task.graph ?? {
        A: ["X", "Y"],
        B: ["X", "Z"],
        C: ["Y", "Z", "W"],
        D: ["W"],
        X: ["A", "B"],
        Y: ["A", "C"],
        Z: ["B", "C"],
        W: ["C", "D"],
    };

    const labels = [
        ...new Set([
            ...Object.keys(raw),
            ...Object.values(raw)
                .flat()
                .map((value) => String(value)),
        ]),
    ].sort();

    const neighbors = new Map<string, Set<string>>();
    for (const label of labels) {
        neighbors.set(label, new Set());
    }
    const alive = new Set<string>();
    for (const [from, targets] of Object.entries(raw)) {
        for (const target of targets) {
            const to = String(target);
            if (from === to || !neighbors.has(to)) {
                continue;
            }
            neighbors.get(from)?.add(to);
            neighbors.get(to)?.add(from);
            alive.add(edgeKey(from, to));
        }
    }

    // Two-color the graph; a chordal bipartite graph must be bipartite.
    const color = new Map<string, number>();
    let bipartite = true;
    for (const start of labels) {
        if (color.has(start)) {
            continue;
        }
        color.set(start, 0);
        const queue = [start];
        while (queue.length > 0) {
            const vertex = queue.shift() as string;
            for (const next of neighbors.get(vertex) ?? []) {
                if (!color.has(next)) {
                    color.set(next, 1 - (color.get(vertex) as number));
                    queue.push(next);
                } else if (color.get(next) === color.get(vertex)) {
                    bipartite = false;
                }
            }
        }
    }

    const nodes = makeGraphNodes(labels);
    let step = 0;
    let eliminated = 0;

    const frame = (
        description: string,
        line: number,
        active: string | null,
        blocked: boolean,
        done: boolean,
    ): VisualFrame => {
        const aliveAdj = new Map<string, Set<string>>();
        for (const label of labels) {
            aliveAdj.set(label, new Set());
        }
        for (const key of alive) {
            const [a, b] = key.split("|") as [string, string];
            aliveAdj.get(a)?.add(b);
            aliveAdj.get(b)?.add(a);
        }
        const activePair = active ? (active.split("|") as [string, string]) : null;
        const entities = nodes.map((node) => {
            const label = String(node.value);
            const isolated = (aliveAdj.get(label)?.size ?? 0) === 0;
            let state: EntityState = "unvisited";
            if (activePair && (activePair[0] === label || activePair[1] === label)) {
                state = "comparing";
            } else if (done && !blocked) {
                state = "sorted";
            } else if (blocked && !isolated) {
                state = "error";
            } else if (isolated) {
                state = "visited";
            }
            return { ...node, state };
        });
        const edges = [...alive].sort().map((key) => {
            const [a, b] = key.split("|") as [string, string];
            return {
                id: `edge-${a}-${b}`,
                sourceId: `node-${a}`,
                targetId: `node-${b}`,
                label: "",
                state: (active === key ? "active" : "idle") as EntityState,
                directed: false,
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
                bipartite,
                chordalBipartite: done && alive.size === 0,
                remainingEdges: alive.size,
                eliminated,
                blocked,
            },
        };
    };

    yield frame(
        `Two-color the ${labels.length}-vertex graph and prepare edge elimination.`,
        0,
        null,
        false,
        false,
    );
    step += 1;

    if (!bipartite) {
        yield frame(
            "An odd cycle appears, so the graph is not bipartite and the answer is no.",
            5,
            null,
            true,
            true,
        );
        return;
    }

    let round = 0;
    let stopped = false;
    while (alive.size > 0 && !stopped) {
        round += 1;
        yield frame(`Round ${round}: ${alive.size} edge(s) still alive.`, 1, null, false, false);
        step += 1;

        let chosen: string | null = null;
        for (const key of [...alive].sort()) {
            const [u, v] = key.split("|") as [string, string];
            const nearU = [...(neighbors.get(u) ?? [])].filter((x) => x !== v);
            const nearV = [...(neighbors.get(v) ?? [])].filter((x) => x !== u);
            // Only cross pairs matter: the graph is bipartite, so each side is
            // an independent set.
            let bisimplicial = true;
            for (const x of nearU) {
                for (const y of nearV) {
                    if (!neighbors.get(x)?.has(y)) {
                        bisimplicial = false;
                        break;
                    }
                }
                if (!bisimplicial) {
                    break;
                }
            }
            if (bisimplicial) {
                chosen = key;
                break;
            }
        }

        yield frame(
            chosen
                ? `Edge ${chosen.replace("|", "-")} has a complete bipartite neighborhood union.`
                : "No edge has a complete bipartite neighborhood union.",
            2,
            chosen,
            false,
            false,
        );
        step += 1;

        if (chosen) {
            const [u, v] = chosen.split("|") as [string, string];
            alive.delete(chosen);
            neighbors.get(u)?.delete(v);
            neighbors.get(v)?.delete(u);
            eliminated += 1;
            yield frame(
                `Remove bisimplicial edge ${u}-${v}; ${alive.size} edge(s) remain.`,
                3,
                null,
                false,
                false,
            );
            step += 1;
        } else {
            stopped = true;
        }

        yield frame(
            stopped
                ? "No bisimplicial edge remains, so an induced cycle of length six or more survives."
                : "A bisimplicial edge was removed; continue the elimination.",
            4,
            null,
            stopped,
            false,
        );
        step += 1;
    }

    yield frame(
        alive.size === 0
            ? `Every edge was eliminated, so the graph is chordal bipartite after ${eliminated} removal(s).`
            : `Elimination stopped with ${alive.size} edge(s) left, so the graph is not chordal bipartite.`,
        5,
        null,
        alive.size > 0,
        true,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Chordal bipartite graphs are the bipartite analogue of chordal graphs: no induced cycle of length six or more. A bisimplicial edge is one whose two endpoint neighborhoods mesh perfectly into a complete bipartite graph. Peeling such edges away is safe because they can never sit on a long induced cycle. If the process gets stuck while edges remain, a long induced cycle is left behind.",
        invariants: [
            "The graph stays bipartite throughout, so each endpoint neighborhood is an independent set.",
            "Removing a bisimplicial edge never destroys an induced cycle of length six or more.",
            "Every eliminated edge had a complete bipartite neighborhood union at the moment it was removed.",
        ],
        correctness:
            "An edge is on an induced cycle of length six or more only if its two endpoint neighborhoods fail to be cross-complete somewhere along that cycle. Thus a bisimplicial edge cannot lie on such a cycle, and deleting it preserves the answer. Conversely, when no bisimplicial edge remains and an edge is left, a shortest induced cycle through that edge has length at least six, which is exactly the obstruction. The elimination therefore accepts precisely the chordal bipartite graphs.",
        complexityRationale:
            "Each round scans at most E edges and tests a neighborhood union of at most V vertices, costing O(E * V). At most E rounds run because one edge disappears per successful round, for O(E^2 * V) time. Adjacency sets and the alive-edge set use O(V + E) space.",
        uses: [
            "Recognizing matrices with the consecutive ones property in special cases",
            "Decomposing sparse bipartite data before exact inference",
            "Teaching the bipartite analogue of chordal graph elimination",
        ],
        references: [
            "Golumbic and Goss, Perfect elimination and chordal bipartite graphs, 1978",
            "Brandstadt, Le, and Spinrad, Graph Classes: A Survey, 1999",
        ],
        workedExample:
            "A six-cycle has no bisimplicial edge: for any edge the two far vertices are not adjacent, so elimination blocks immediately and the graph is not chordal bipartite. Adding a pendant edge creates bisimplicial edges at the leaf, which peel away, but the six-cycle core still blocks. A complete bipartite graph eliminates completely because every edge is bisimplicial.",
    },
    id: "chordal-bipartite-recognition",
    name: "Chordal Bipartite Recognition",
    category: "graph",
    complexity: { time: "O(E^2 * V)", space: "O(V + E)" },
    defaultInput: {
        graph: {
            A: ["X", "Y"],
            B: ["X", "Z"],
            C: ["Y", "Z", "W"],
            D: ["W"],
            X: ["A", "B"],
            Y: ["A", "C"],
            Z: ["B", "C"],
            W: ["C", "D"],
        },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "build the undirected adjacency and two-color the graph",
        "while at least one edge remains, repeat",
        "test each edge: are all cross-neighbors of its ends adjacent?",
        "remove one bisimplicial edge, if one exists",
        "stop when no bisimplicial edge remains",
        "done: chordal bipartite exactly when no edge remains",
    ],
};

export default module;
