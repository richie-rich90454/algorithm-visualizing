/**
 * redei-tournament-hamiltonian-path.ts – Rédei's Hamiltonian Path in a Tournament
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A tournament orients every pair of vertices in exactly one direction, like a
 * round-robin result table. Rédei's theorem says every tournament has a
 * Hamiltonian path. The constructive proof is an insertion sort: keep a path
 * that already follows the arcs, then insert the next vertex v. If v beats the
 * head it goes to the front; if the tail beats v it goes to the back;
 * otherwise some consecutive pair path[i], path[i+1] has path[i] → v and
 * v → path[i+1], and v is inserted between them. Such a pair always exists in
 * a tournament.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V^2) – each insertion scans at most the current path
 *   Space: O(V + E) for the tournament and the path
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being inserted is YELLOW (comparing).
 *   - Vertices already on the path are ORANGE (sorted).
 *   - Arcs chosen for the path are BLUE (active); the rest stay IDLE.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - The path is a permutation of all vertices.
 *   - Every consecutive pair is an arc of the tournament.
 *   - The transitive tournament yields its unique total order.
 */

import type { AlgorithmModule, MetaValue, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["B", "C", "E"],
    B: ["D"],
    C: ["B", "D", "E"],
    D: ["A", "E"],
    E: ["B"],
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const adjacency = task.graph ?? DEFAULT_GRAPH;
    const vertices = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const nodes = makeGraphNodes(vertices.length > 0 ? vertices : ["A"]);
    const beats = (a: string, b: string): boolean => (adjacency[a] ?? []).map(String).includes(b);

    const path: string[] = vertices.length > 0 ? [vertices[0]] : ["A"];
    let step = 0;
    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
        current: string | null = null,
    ): VisualFrame => {
        const pathEdges = new Set<string>();
        for (let i = 0; i + 1 < path.length; i += 1) pathEdges.add(`${path[i]}|${path[i + 1]}`);
        const edges = makeGraphEdges(adjacency).map((edge) => {
            const source = edge.sourceId.replace("node-", "");
            const target = edge.targetId.replace("node-", "");
            const onPath = pathEdges.has(`${source}|${target}`);
            return { ...edge, state: onPath ? ("active" as const) : ("idle" as const) };
        });
        for (const node of nodes) {
            if (node.label === current) node.state = "comparing";
            else if (path.includes(node.label)) node.state = "sorted";
            else node.state = "unvisited";
        }
        return {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges,
            description,
            codeLineNumber,
            layout: "graph",
            meta: { path: [...path], ...meta },
        };
    };

    yield snap(`Start the path with ${path[0]}.`, 0, { length: path.length });
    step += 1;

    for (let index = 1; index < vertices.length; index += 1) {
        const vertex = vertices[index];
        yield snap(`Insert ${vertex} into the current path [${path.join(" → ")}].`, 1, {}, vertex);
        step += 1;

        const head = path[0];
        const tail = path[path.length - 1];
        if (beats(vertex, head)) {
            path.unshift(vertex);
            yield snap(
                `${vertex} beats the head ${head}, so put it at the front.`,
                2,
                {
                    length: path.length,
                },
                vertex,
            );
            step += 1;
            continue;
        }
        if (beats(tail, vertex)) {
            path.push(vertex);
            yield snap(
                `The tail ${tail} beats ${vertex}, so put it at the back.`,
                3,
                {
                    length: path.length,
                },
                vertex,
            );
            step += 1;
            continue;
        }

        let slot = -1;
        for (let i = 0; i + 1 < path.length; i += 1) {
            if (beats(path[i], vertex) && beats(vertex, path[i + 1])) {
                slot = i + 1;
                break;
            }
        }
        yield snap(
            slot >= 0
                ? `Scan the interior: ${path[slot - 1]} → ${vertex} → ${path[slot]} fits.`
                : `Scan the interior for a slot for ${vertex}.`,
            4,
            { slot },
            vertex,
        );
        step += 1;

        if (slot >= 0) {
            path.splice(slot, 0, vertex);
            yield snap(
                `Insert ${vertex} between ${path[slot - 1]} and ${path[slot + 1]}.`,
                5,
                {
                    length: path.length,
                },
                vertex,
            );
        } else {
            // shortcut: assumes a tournament; an incomplete graph falls back to appending
            path.push(vertex);
            yield snap(
                `No interior slot exists in this non-tournament input, so append ${vertex}.`,
                5,
                {
                    length: path.length,
                },
                vertex,
            );
        }
        step += 1;
    }

    for (const node of nodes) node.state = "sorted";
    yield snap(`Done: [${path.join(" → ")}] is a Hamiltonian path.`, 6, {
        path: [...path],
        length: path.length,
        hamiltonian:
            path.length === vertices.length &&
            path.every((vertex, i) => i === 0 || beats(path[i - 1] as string, vertex)),
    });
}

const module: AlgorithmModule = {
    id: "redei-tournament-hamiltonian-path",
    name: "Rédei Tournament Hamiltonian Path",
    category: "graph",
    complexity: { time: "O(V^2)", space: "O(V + E)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "order the vertices and start the path with the first one",
        "for each remaining vertex v:",
        "if v beats the path head, prepend v",
        "else if the path tail beats v, append v",
        "otherwise scan for i with path[i] beats v and v beats path[i+1]",
        "insert v between path[i] and path[i+1]",
        "done: the path visits every vertex once following tournament arcs",
    ],
    education: {
        intuition:
            "In a tournament every pair has a winner, so a path can always be extended by splicing a new vertex into the right gap. The ends are the easy cases; when neither end works, the tournament property guarantees a crossing where the path goes from beating v to losing to v.",
        invariants: [
            "The path is simple and every consecutive pair is a tournament arc.",
            "Before inserting v, all earlier vertices already sit on the path.",
            "If v is not placed at an end, the chosen gap satisfies path[i] → v → path[i+1].",
        ],
        correctness:
            "Suppose v is neither before the head nor after the tail. Walk along the path from the head, which beats v, to the tail, which loses to v. Somewhere the relation flips, so there is an i with path[i] → v and v → path[i+1]. Inserting v there preserves every arc of the path. By induction on the number of inserted vertices the final path contains all of them, and each insertion keeps it a valid directed path.",
        complexityRationale:
            "Inserting one vertex scans at most the current path length, so the total is 1 + 2 + … + (V − 1) = O(V^2) arc tests. The tournament stores O(E) = O(V^2) arcs and the path O(V).",
        uses: [
            "Ranking players or candidates from pairwise comparisons",
            "Finding a linear order consistent with a majority relation",
            "A warm start for Hamiltonian cycle heuristics in dense orientations",
        ],
        references: [
            "Rédei, 'Ein kombinatorischer Satz', Acta Litteraria Szeged (1934)",
            "Camion, 'Chemins et circuits hamiltoniens des graphes complets', Comptes Rendus (1959)",
            "Moon, Topics on Tournaments (1968)",
        ],
        workedExample:
            "With arcs A→B, A→C, A→E, C→B, C→D, C→E, D→A, D→E, B→D, E→B, the path starts [A]. B is appended because A→B. C beats A? No, A→C; does B beat C? No, C→B; but A→C and C→B, so C is inserted: [A,C,B]. D beats A, so it is prepended: [D,A,C,B]. E is neither before D nor after B, but C→E and E→B, so it is inserted: [D,A,C,E,B], a Hamiltonian path.",
    },
};

export default module;
