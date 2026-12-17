/**
 * cop-win-dismantling.ts – Cop-Win Recognition by Dismantling
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * In the cops-and-robber game one cop chases a robber who can see the cop and
 * moves after it. A graph is cop-win when a single cop always catches the
 * robber. The classic characterization is dismantlability: repeatedly delete
 * a vertex v whose closed neighborhood N[v] is contained in N[u] of some other
 * surviving vertex u (a dominated vertex), until one vertex remains. This
 * module performs that peeling deterministically, recording each corner and
 * the dominator that absorbed it, and reports whether the process reached a
 * single vertex.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V^3) with the straightforward neighborhood checks
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The removed corner flashes RED (swapped).
 *   - Its dominator is PURPLE (pivot).
 *   - Surviving vertices are ORANGE (visited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Every tree is cop-win.
 *   - Cycles of length at least 4 are not cop-win.
 *   - Complete graphs are cop-win.
 */

import type { AlgorithmModule, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["B", "C"],
    B: ["A", "D"],
    C: ["A"],
    D: ["B", "E"],
    E: ["D"],
};

function normalize(input: unknown): Record<string, string[]> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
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
    const adjacency: Record<string, string[]> = {};
    for (const label of labels) adjacency[label] = [...(sets.get(label) as Set<string>)].sort();
    return adjacency;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const adjacency = normalize(input);
    const labels = Object.keys(adjacency);
    const nodes = makeGraphNodes(labels.length > 0 ? labels : ["A"]);
    const edges = makeGraphEdges(adjacency);
    const byId = new Map(nodes.map((n) => [n.id, n]));
    let step = 0;

    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description,
        codeLineNumber,
        layout: "graph" as const,
        meta,
    });

    if (labels.length === 0) {
        yield snap("Empty graph – the cop wins before the game starts.", 0, { copWin: true });
        return;
    }

    const alive = new Set<string>(labels);
    const order: string[] = [];
    const dominators: string[] = [];

    yield snap("Peel a dominated vertex until one survives or nothing does.", 0, {
        vertices: labels.length,
    });
    step += 1;

    while (alive.size > 1) {
        for (const node of nodes) node.state = "unvisited";
        for (const v of alive) {
            const node = byId.get(`node-${v}`);
            if (node) node.state = "visited";
        }
        yield snap(`Alive: ${alive.size} vertices – looking for a dominated vertex.`, 1, {
            remaining: alive.size,
        });
        step += 1;
        const survivors = [...alive].sort();
        let corner: string | null = null;
        let dominator: string | null = null;
        for (const v of survivors) {
            const nv = [v, ...adjacency[v].filter((x) => alive.has(x))];
            for (const u of survivors) {
                if (u === v) continue;
                const nu = new Set([u, ...adjacency[u].filter((x) => alive.has(x))]);
                let subset = true;
                for (const x of nv) {
                    if (!nu.has(x)) {
                        subset = false;
                        break;
                    }
                }
                if (subset) {
                    corner = v;
                    dominator = u;
                    break;
                }
            }
            if (corner) break;
        }
        if (!corner || !dominator) break;
        alive.delete(corner);
        order.push(corner);
        dominators.push(dominator);

        for (const node of nodes) node.state = "unvisited";
        for (const edge of edges) edge.state = "idle";
        for (const v of alive) {
            const node = byId.get(`node-${v}`);
            if (node) node.state = "visited";
        }
        const removed = byId.get(`node-${corner}`);
        if (removed) removed.state = "swapped";
        const dom = byId.get(`node-${dominator}`);
        if (dom) dom.state = "pivot";
        yield snap(`Remove ${corner}: N[${corner}] ⊆ N[${dominator}].`, 2, {
            removed: corner,
            dominator,
            remaining: alive.size,
        });
        step += 1;
    }

    const copWin = alive.size === 1;
    yield snap(`Dismantling loop ended with ${alive.size} survivor(s).`, 3, {
        remaining: alive.size,
        order: order.join(","),
    });
    step += 1;
    for (const node of nodes) node.state = copWin ? "sorted" : "unvisited";
    yield snap(
        copWin
            ? `Cop-win: dismantled down to ${[...alive][0]} via ${order.join("→")}.`
            : `Not cop-win: ${alive.size} vertices remain with no dominated vertex.`,
        4,
        { copWin, order: order.join(","), remaining: [...alive].join(",") },
    );
}

const module: AlgorithmModule = {
    id: "cop-win-dismantling",
    name: "Cop-Win Dismantling",
    category: "graph",
    complexity: { time: "O(V^3)", space: "O(V + E)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "start with every vertex alive",
        "repeat: find a vertex v dominated by another vertex u: N[v] ⊆ N[u]",
        "delete v and remember the pair (v, u)",
        "stop when no dominated vertex exists or only one vertex survives",
        "done: cop-win exactly when one vertex remains",
    ],
    education: {
        intuition:
            "A dominated vertex gives the cop no advantage as a hiding place: anything the robber can reach from it, the robber can already reach from its dominator. The cop can therefore ignore it and play on the smaller graph. Peeling all dominated vertices is a proof that the graph is cop-win, and getting stuck is a proof that it is not.",
        invariants: [
            "Every removed vertex has its closed neighborhood inside a surviving vertex's closed neighborhood.",
            "Removing a dominated vertex never changes the cop-win status of the rest.",
            "The remaining set shrinks by exactly one per successful removal.",
        ],
        correctness:
            "The dismantling characterization says a graph is cop-win exactly when it can be reduced to a single vertex by repeated removal of dominated vertices. If the process succeeds, the recorded order is a witness; if it stalls with at least two vertices and no corner, the remaining graph is not dismantlable and the robber has an evasion strategy. Checking N[v] ⊆ N[u] directly makes each removal step verifiable.",
        complexityRationale:
            "There are at most V removals. Each removal scans O(V^2) candidate pairs and compares neighborhoods of size O(V), so the worst case is O(V^3) time. The adjacency structure and the alive set use O(V + E) space.",
        uses: [
            "Analyzing pursuit and evasion on networks",
            "Recognizing chordal and bridged graph subclasses",
            "Teaching graph homomorphism retracts and dismantling",
        ],
        references: [
            "Nowakowski and Winkler, Vertex-to-vertex pursuit in a graph (1983)",
            "Quilliot, Problèmes de jeux, de point fixe, de connectivité et de représentation sur des graphes (1978)",
            "Brightwell and Winkler, Graph homomorphisms and long-range actions (2004)",
        ],
        workedExample:
            "A path of four vertices has its endpoint dominated by its neighbor, so it peels away; the reduced path peels again until one vertex remains, proving every tree is cop-win. A 4-cycle instead has N[v] = {v, two neighbors} for every v, and no vertex's closed neighborhood fits inside another, so dismantling stalls with four vertices and a robber can keep circling.",
    },
};

export default module;
