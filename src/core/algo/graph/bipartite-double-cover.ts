/**
 * bipartite-double-cover.ts - Bipartite Double Cover
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The bipartite double cover of G replaces every vertex v by two copies
 * (v,0) and (v,1), and replaces every edge {u,v} by the two edges
 * (u,0)-(v,1) and (u,1)-(v,0). The result is always bipartite, with the two
 * copies forming the color classes. It is connected exactly when G is
 * connected and non-bipartite; otherwise a component of G splits into two.
 *
 * This module builds the cover, two-colors it by breadth-first search, and
 * reports its components. For a triangle the cover is a six-cycle.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V + E) - linear in the size of the cover
 *   Space: O(V + E) for the two copies and their edges
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Copy 0 nodes are BLUE and copy 1 nodes are ORANGE.
 *   - The BFS frontier flashes YELLOW.
 *   - Tree edges are highlighted BLUE; remaining edges stay idle.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

type Adj = Record<string, string[]>;

function undirectedEdges(adjacency: Adj): Array<[string, string]> {
    const seen = new Set<string>();
    const out: Array<[string, string]> = [];
    for (const a of Object.keys(adjacency).sort()) {
        for (const b of [...(adjacency[a] ?? [])].sort()) {
            if (!adjacency[b] || a === b) continue;
            const key = a < b ? `${a}|${b}` : `${b}|${a}`;
            if (seen.has(key)) continue;
            seen.add(key);
            out.push(a < b ? [a, b] : [b, a]);
        }
    }
    return out;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Adj } | null) ?? {};
    const adjacency: Adj = task.graph ?? {
        A: ["B", "C"],
        B: ["A", "C"],
        C: ["A", "B"],
    };
    const vertices = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const pairs = undirectedEdges(adjacency);

    const labels: string[] = [];
    for (const v of vertices) {
        labels.push(`${v}0`, `${v}1`);
    }
    const nodes = makeGraphNodes(labels);
    const byId = new Map(nodes.map((node) => [node.id, node]));
    const coverEdges: VisualEdge[] = [];
    for (const [u, v] of pairs) {
        coverEdges.push({
            id: `edge-${u}0-${v}1`,
            sourceId: `node-${u}0`,
            targetId: `node-${v}1`,
            label: "",
            state: "idle",
            directed: false,
        });
        coverEdges.push({
            id: `edge-${u}1-${v}0`,
            sourceId: `node-${u}1`,
            targetId: `node-${v}0`,
            label: "",
            state: "idle",
            directed: false,
        });
    }
    const coverAdj = new Map<string, string[]>(labels.map((label) => [label, []]));
    for (const edge of coverEdges) {
        const a = edge.sourceId.slice("node-".length);
        const b = edge.targetId.slice("node-".length);
        coverAdj.get(a)?.push(b);
        coverAdj.get(b)?.push(a);
    }

    let step = 0;
    let edgeShown = 0;
    let components = 0;

    const snap = (
        description: string,
        line: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: coverEdges.slice(0, edgeShown).map((edge) => ({ ...edge })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                coverVertices: labels.length,
                coverEdges: coverEdges.length,
                components,
                ...meta,
            },
        };
        step += 1;
        return frame;
    };

    for (const node of nodes) {
        node.state = String(node.value).endsWith("0") ? "sorted" : "active";
    }
    yield snap(`Duplicate every vertex into a 0-copy and a 1-copy: ${labels.join(", ")}.`, 0);

    for (let i = 0; i < coverEdges.length; i += 1) {
        edgeShown = i + 1;
        const edge = coverEdges[i] as VisualEdge;
        edge.state = "active";
        yield snap(`Edge ${edge.id.slice(5)} joins opposite copies.`, 1);
        edge.state = "idle";
    }

    const color = new Map<string, number>();
    for (const label of labels) {
        const c = label.endsWith("0") ? 0 : 1;
        color.set(label, c);
        const node = byId.get(`node-${label}`);
        if (node) node.state = c === 0 ? "sorted" : "active";
    }
    yield snap("Color each 0-copy with color 0 and each 1-copy with color 1.", 2);

    const seen = new Set<string>();
    const componentSizes: number[] = [];
    for (const start of labels) {
        if (seen.has(start)) continue;
        const queue = [start];
        seen.add(start);
        const members: string[] = [];
        while (queue.length > 0) {
            const current = queue.shift() as string;
            members.push(current);
            const node = byId.get(`node-${current}`);
            if (node) node.state = "comparing";
            for (const neighbor of coverAdj.get(current) ?? []) {
                if (seen.has(neighbor)) continue;
                seen.add(neighbor);
                queue.push(neighbor);
                const edge = coverEdges.find(
                    (candidate) =>
                        (candidate.sourceId === `node-${current}` &&
                            candidate.targetId === `node-${neighbor}`) ||
                        (candidate.sourceId === `node-${neighbor}` &&
                            candidate.targetId === `node-${current}`),
                );
                if (edge) edge.state = "path";
            }
            yield snap(`BFS reaches ${current} in component ${components + 1}.`, 3, {
                componentSize: members.length,
            });
        }
        components += 1;
        componentSizes.push(members.length);
    }

    const bipartite = coverEdges.every((edge) => {
        const a = edge.sourceId.slice("node-".length);
        const b = edge.targetId.slice("node-".length);
        return color.get(a) !== color.get(b);
    });
    yield snap(`Every edge crosses colors 0 and 1, so the cover is bipartite: ${bipartite}.`, 4, {
        bipartite,
    });

    const originalColor = new Map<string, number>();
    let originalBipartite = true;
    for (const start of vertices) {
        if (originalColor.has(start)) continue;
        originalColor.set(start, 0);
        const queue = [start];
        while (queue.length > 0) {
            const current = queue.shift() as string;
            for (const neighbor of adjacency[current] ?? []) {
                if (!originalColor.has(neighbor)) {
                    originalColor.set(neighbor, 1 - (originalColor.get(current) ?? 0));
                    queue.push(neighbor);
                } else if (originalColor.get(neighbor) === originalColor.get(current)) {
                    originalBipartite = false;
                }
            }
        }
    }
    yield snap(
        `The cover has ${components} component(s) with sizes ${componentSizes.join(", ")}; G is ${originalBipartite ? "bipartite" : "non-bipartite"}.`,
        5,
        { originalBipartite },
    );

    yield snap(
        `Done: the bipartite double cover of G is ${bipartite ? "bipartite" : "not bipartite"} with ${components} component(s).`,
        6,
        { bipartite },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Make two copies of every vertex, one labeled 0 and one labeled 1, and send every original edge from a 0-copy to a 1-copy. Any walk in the cover alternates copies, so the cover can never contain an odd cycle. If the original graph is non-bipartite, a closed odd walk links the two copies and the cover stays in one piece.",
        invariants: [
            "Every cover edge joins a 0-copy to a 1-copy.",
            "The copy label is a valid two-coloring of the cover.",
            "Each component of the original graph contributes one or two cover components.",
        ],
        correctness:
            "Assigning each vertex its copy parity gives a proper two-coloring of the cover by construction, which proves the cover is bipartite. A path in the cover projects to a walk in the original graph whose length parity equals the change of copy. Two copies of a vertex are connected exactly when an odd closed walk exists, so a bipartite component splits in two while a non-bipartite component stays connected.",
        complexityRationale:
            "The cover has 2V vertices and 2E edges. Building it, two-coloring it, and traversing each component with BFS all take O(V + E) time, and the entity tables use O(V + E) space.",
        uses: [
            "Testing bipartiteness and odd-cycle structure",
            "Constructing bipartite covers for spectral graph theory",
            "Modeling two-state systems where every transition flips the state",
        ],
        references: [
            "Godsil and Royle, Algebraic Graph Theory, covering graphs",
            "Bondy and Murty, Graph Theory, double covers",
        ],
        workedExample:
            "For a triangle A-B-C, the cover has six vertices A0,A1,B0,B1,C0,C1 and six edges forming one six-cycle A0-B1-C0-A1-B0-C1-A0. The single component reflects that the triangle is connected and non-bipartite.",
    },
    id: "bipartite-double-cover",
    name: "Bipartite Double Cover",
    category: "graph",
    complexity: { time: "O(V + E)", space: "O(V + E)" },
    defaultInput: {
        graph: {
            A: ["B", "C"],
            B: ["A", "C"],
            C: ["A", "B"],
        },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "duplicate every vertex v into (v,0) and (v,1)",
        "for each edge {u,v} add (u,0)-(v,1) and (v,0)-(u,1)",
        "color (v,0) with color 0 and (v,1) with color 1",
        "breadth-first search each component of the cover",
        "every edge crosses the two colors, so the cover is bipartite",
        "count components: two if G is bipartite, one if G is non-bipartite and connected",
        "done: the bipartite double cover of G",
    ],
};

export default module;
