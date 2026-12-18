/**
 * brooks-theorem-coloring.ts – Constructive Brooks Coloring
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Brooks' theorem says every connected graph can be colored with Δ colors,
 * where Δ is the maximum degree, unless it is a complete graph or an odd
 * cycle, which need Δ + 1. This module builds the coloring, not just the
 * bound. It finds a vertex v with two nonadjacent neighbors u and w, orders
 * the vertices as u, w, everything else by decreasing BFS distance from v,
 * and v last. Greedy coloring in that order gives u and w the same color, and
 * every other vertex has a later neighbor, so it sees at most Δ - 1 earlier
 * colors. The complete and odd-cycle cases fall back to Δ + 1 colors.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V + E) for the ordering and greedy coloring
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being colored is YELLOW (comparing).
 *   - v, u, and w are PURPLE (pivot) while the order is being built.
 *   - Finished colors map to distinct states.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

const PALETTE: EntityState[] = ["sorted", "visited", "highlight", "comparing", "active", "pivot"];

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["B", "C", "D"],
    B: ["A", "C", "E"],
    C: ["A", "B", "F"],
    D: ["A", "E", "F"],
    E: ["B", "D", "F"],
    F: ["C", "D", "E"],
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
    const n = labels.length;
    const nodes = makeGraphNodes(labels.length > 0 ? labels : ["A"]);
    const edges = makeGraphEdges(adjacency);
    const delta = labels.reduce((max, label) => Math.max(max, adjacency[label]?.length ?? 0), 0);

    let step = 0;
    const color = new Map<string, number>();
    const snapshot = (
        description: string,
        codeLineNumber: number,
        overrides: Map<string, EntityState>,
        meta: Record<string, number | string | boolean>,
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((node) => {
            const override = overrides.get(node.label);
            if (override) return { ...node, state: override };
            const assigned = color.get(node.label);
            return {
                ...node,
                state:
                    assigned === undefined
                        ? "unvisited"
                        : (PALETTE[assigned % PALETTE.length] as EntityState),
            };
        }),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber,
        layout: "graph",
        meta,
    });

    const colorsText = () =>
        [...color.entries()]
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([label, value]) => `${label}:${value}`)
            .join(",");

    yield snapshot("Start with an uncolored graph and compute its maximum degree.", 0, new Map(), {
        delta,
        vertices: n,
    });
    step += 1;

    if (n === 0) {
        yield snapshot("Empty graph – nothing to color.", 0, new Map(), {
            delta: 0,
            vertices: 0,
            colorsUsed: 0,
        });
        return;
    }

    const connected = (() => {
        if (n === 0) return true;
        const seen = new Set<string>([labels[0] as string]);
        const queue = [labels[0] as string];
        while (queue.length > 0) {
            const u = queue.shift() as string;
            for (const v of adjacency[u] ?? []) {
                if (!seen.has(v)) {
                    seen.add(v);
                    queue.push(v);
                }
            }
        }
        return seen.size === n;
    })();
    const complete = n > 0 && labels.every((label) => (adjacency[label]?.length ?? 0) === n - 1);
    const oddCycle =
        connected &&
        n >= 3 &&
        n % 2 === 1 &&
        labels.every((label) => (adjacency[label]?.length ?? 0) === 2);
    const special = complete || oddCycle || !connected;
    yield snapshot(
        complete
            ? "The graph is complete, so Δ + 1 colors are needed."
            : oddCycle
              ? "The graph is an odd cycle, so Δ + 1 colors are needed."
              : connected
                ? "Not complete and not an odd cycle: Brooks guarantees a Δ-coloring."
                : "Disconnected input: fall back to a Δ + 1 greedy coloring.",
        1,
        new Map(),
        { delta, special, connected },
    );
    step += 1;

    if (special) {
        const order = [...labels];
        const paletteSize = delta + 1;
        for (const vertex of order) {
            const used = new Set(
                (adjacency[vertex] ?? [])
                    .map((other) => color.get(other))
                    .filter((value) => value !== undefined),
            );
            let chosen = 0;
            while (used.has(chosen)) chosen += 1;
            color.set(vertex, chosen);
            yield snapshot(
                `${vertex} takes color ${chosen} with ${paletteSize} colors available.`,
                color.size <= 2 ? 4 : 5,
                new Map([[vertex, "comparing"]]),
                { delta, colorsUsed: new Set(color.values()).size, colors: colorsText() },
            );
            step += 1;
        }
        const finalStates = new Map<string, EntityState>(
            labels.map((label) => [
                label,
                PALETTE[(color.get(label) ?? 0) % PALETTE.length] as EntityState,
            ]),
        );
        yield snapshot(
            `Coloring complete with ${new Set(color.values()).size} colors.`,
            7,
            finalStates,
            {
                delta,
                colorsUsed: new Set(color.values()).size,
                colors: colorsText(),
                mode: "special",
            },
        );
        return;
    }

    // Find v with two nonadjacent neighbors u and w.
    let v = labels[0] as string;
    let u = "";
    let w = "";
    let found = false;
    for (const vertex of labels) {
        const neighbors = [...(adjacency[vertex] ?? [])].sort();
        for (let i = 0; i < neighbors.length && !found; i += 1) {
            for (let j = i + 1; j < neighbors.length; j += 1) {
                const a = neighbors[i] as string;
                const b = neighbors[j] as string;
                if (!(adjacency[a] ?? []).includes(b)) {
                    v = vertex;
                    u = a;
                    w = b;
                    found = true;
                    break;
                }
            }
        }
        if (found) break;
    }
    yield snapshot(
        `Choose v = ${v} with nonadjacent neighbors u = ${u} and w = ${w}.`,
        2,
        new Map([
            [v, "pivot"],
            [u, "pivot"],
            [w, "pivot"],
        ]),
        { v, u, w, delta },
    );
    step += 1;

    // BFS distances from v.
    const distance = new Map<string, number>([[v, 0]]);
    const queue = [v];
    while (queue.length > 0) {
        const current = queue.shift() as string;
        for (const next of adjacency[current] ?? []) {
            if (!distance.has(next)) {
                distance.set(next, (distance.get(current) ?? 0) + 1);
                queue.push(next);
            }
        }
    }
    const rest = labels
        .filter((label) => label !== v && label !== u && label !== w)
        .sort((a, b) => (distance.get(b) ?? 0) - (distance.get(a) ?? 0) || a.localeCompare(b));
    const order = [u, w, ...rest, v];
    yield snapshot(`Coloring order: ${order.join(" -> ")}.`, 3, new Map(), {
        order: order.join(","),
        delta,
    });
    step += 1;

    // u and w share a color on purpose.
    color.set(u, 0);
    color.set(w, 0);
    yield snapshot(`${u} and ${w} are nonadjacent, so both take color 0.`, 4, new Map(), {
        colors: colorsText(),
        delta,
    });
    step += 1;

    for (const vertex of rest) {
        const used = new Set(
            (adjacency[vertex] ?? [])
                .map((other) => color.get(other))
                .filter((value) => value !== undefined),
        );
        let chosen = 0;
        while (used.has(chosen)) chosen += 1;
        color.set(vertex, chosen);
        yield snapshot(
            `${vertex} sees ${used.size} of the Δ = ${delta} colors, so color ${chosen} is free.`,
            5,
            new Map([[vertex, "comparing"]]),
            { colors: colorsText(), delta, earlierNeighbors: used.size },
        );
        step += 1;
    }

    const usedAtV = new Set(
        (adjacency[v] ?? [])
            .map((other) => color.get(other))
            .filter((value) => value !== undefined),
    );
    let chosenAtV = 0;
    while (usedAtV.has(chosenAtV)) chosenAtV += 1;
    color.set(v, chosenAtV);
    yield snapshot(
        `Finally ${v}: its neighbors use ${usedAtV.size} distinct colors because ${u} and ${w} share one.`,
        6,
        new Map([[v, "comparing"]]),
        { colors: colorsText(), delta },
    );
    step += 1;

    const used = new Set(color.values()).size;
    const finalStates = new Map<string, EntityState>(
        labels.map((label) => [
            label,
            PALETTE[(color.get(label) ?? 0) % PALETTE.length] as EntityState,
        ]),
    );
    yield snapshot(`Brooks coloring complete with ${used} colors (Δ = ${delta}).`, 7, finalStates, {
        delta,
        colorsUsed: used,
        colors: colorsText(),
        mode: "brooks",
    });
}

const module: AlgorithmModule = {
    id: "brooks-theorem-coloring",
    name: "Brooks' Theorem Coloring",
    category: "graph",
    complexity: { time: "O(V + E)", space: "O(V + E)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "compute the maximum degree Δ of the graph",
        "if the graph is complete or an odd cycle, use Δ + 1 colors",
        "otherwise find a vertex v with two nonadjacent neighbors u and w",
        "order the vertices: u, w, then the rest by decreasing BFS distance from v, then v",
        "color u and w the same, then greedily color the rest in that order",
        "each vertex sees at most Δ - 1 earlier colors, so a color is always free",
        "v sees u and w sharing a color, so it also has a free color",
        "done: return the Brooks coloring",
    ],
    education: {
        intuition:
            "A greedy coloring only fails when a vertex has all Δ colors among its earlier neighbors. Ordering vertices so everyone except v has a neighbor still to come limits them to Δ - 1 earlier neighbors. Making u and w nonadjacent but first in the order forces them to share a color, which also frees a color for v at the very end. The only graphs where this trick cannot even start are complete graphs and odd cycles, and those really do need Δ + 1 colors.",
        invariants: [
            "Every colored vertex keeps a proper color with respect to its colored neighbors.",
            "u and w always carry the same color.",
            "Every vertex colored before v has a neighbor that is colored later, except u and w.",
        ],
        correctness:
            "For a vertex x colored before v, a shortest-path parent toward v appears later in the order, so at most deg(x) - 1 ≤ Δ - 1 of its neighbors are already colored; one of the Δ colors is free. The same holds for v except that two of its neighbors, u and w, share a color, so at most Δ - 1 distinct colors appear among all of its neighbors. Greedy therefore completes with Δ colors. In the complete and odd-cycle cases Δ + 1 colors are both necessary and achieved by greedy.",
        complexityRationale:
            "Finding v scans neighbor pairs, which is O(V + E) overall with sorted adjacency, the BFS is O(V + E), and the greedy pass touches each edge once per endpoint, O(V + E). The adjacency structure and the color map use O(V + E) space.",
        uses: [
            "Register allocation with a bounded number of registers",
            "Frequency assignment and scheduling with degree-based limits",
            "Teaching the constructive proof of a classic coloring theorem",
        ],
        references: [
            "Brooks, On Colouring the Nodes of a Network, 1941",
            "Lovasz, Three Short Proofs in Graph Theory, 1975",
            "Bondy and Murty, Graph Theory with Applications, 1976",
        ],
        workedExample:
            "On a 5-cycle, Δ = 2 and the graph is an odd cycle, so greedy uses 3 colors. On a 6-cycle, v = A, u = B, w = F, and the order is B, F, D, C, E, A. B and F take color 0, D takes 0, C and E take 1, and A takes 1, giving a proper 2-coloring. On K4, every vertex has Δ = 3 neighbors, so the complete case needs 4 colors.",
    },
};

export default module;
