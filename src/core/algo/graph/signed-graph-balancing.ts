/**
 * signed-graph-balancing.ts - Signed Graph Balance by Switching
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A signed graph labels every edge positive or negative. Switching a vertex
 * flips the sign of all its incident edges. Harary's theorem says the graph is
 * balanced (every cycle has positive sign product) exactly when some switching
 * makes every edge positive. A breadth-first pass assigns each vertex a label
 * plus or minus so that every edge sign equals the product of its endpoint
 * labels; a contradiction means the graph is unbalanced.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V + E) for the breadth-first consistency check
 *   Space: O(V + E) for labels and the signed adjacency
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices labeled plus are BLUE (active), minus are ORANGE (visited).
 *   - Positive edges are CYAN (path), negative edges are RED (error).
 *   - A contradictory edge flashes YELLOW (comparing).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A signed graph is balanced iff every cycle has positive product.
 *   - Switching the minus-labeled vertices makes balanced graphs all positive.
 *   - Balance is unchanged by switching.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

type SignedEdge = [string, string, number];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { edges?: SignedEdge[] } | null) ?? {};
    const signed: SignedEdge[] = task.edges ?? [
        ["A", "B", -1],
        ["B", "C", -1],
        ["C", "D", -1],
        ["D", "E", -1],
        ["E", "A", 1],
        ["A", "C", 1],
        ["B", "D", 1],
    ];
    const vertices = [...new Set(signed.flatMap(([a, b]) => [a, b]))].sort();
    const nodes = makeGraphNodes(vertices);
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const adjacency = new Map<string, Array<{ to: string; sign: number; id: string }>>(
        vertices.map((v) => [v, []]),
    );
    const visual: VisualEdge[] = [];
    signed.forEach(([a, b, sign], i) => {
        const s = sign < 0 ? -1 : 1;
        const id = `edge-${a}-${b}-${i}`;
        adjacency.get(a)?.push({ to: b, sign: s, id });
        if (a !== b) adjacency.get(b)?.push({ to: a, sign: s, id });
        visual.push({
            id,
            sourceId: `node-${a}`,
            targetId: `node-${b}`,
            label: s < 0 ? "-" : "+",
            state: s < 0 ? "error" : "path",
            directed: false,
        });
    });

    let step = 0;
    const snap = (
        description: string,
        line: number,
        label: Map<string, number>,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        for (const node of nodes) {
            const value = label.get(String(node.value));
            node.state = value === undefined ? "unvisited" : value < 0 ? "visited" : "active";
        }
        return {
            stepNumber: step,
            entities: nodes.map((n) => ({ ...n })),
            edges: visual.map((e) => ({ ...e })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                balanced: true,
                switched: [...label.entries()]
                    .filter(([, value]) => value < 0)
                    .map(([v]) => v)
                    .sort()
                    .join(","),
                ...meta,
            },
        };
    };

    if (vertices.length === 0) {
        yield snap("Empty signed graph - it is balanced by definition.", 0, new Map());
        return;
    }

    const label = new Map<string, number>();
    let components = 0;
    let conflict = "";
    const stepFrame = snap(
        `Signed graph on ${vertices.length} vertices and ${signed.length} edges.`,
        0,
        label,
        { components: 0 },
    );
    yield stepFrame;
    step += 1;

    for (const root of vertices) {
        if (label.has(root)) continue;
        components += 1;
        label.set(root, 1);
        const queue = [root];
        yield snap(`Start component ${components} at ${root} with label plus.`, 1, label, {
            components,
            root,
        });
        step += 1;
        while (queue.length > 0 && conflict === "") {
            const u = queue.shift() as string;
            for (const { to, sign, id } of adjacency.get(u) ?? []) {
                const expected = sign * (label.get(u) as number);
                if (!label.has(to)) {
                    label.set(to, expected);
                    queue.push(to);
                    yield snap(
                        `Edge ${id}: label(${to}) = ${sign < 0 ? "-" : "+"} * label(${u}) = ${expected < 0 ? "-" : "+"}.`,
                        2,
                        label,
                        { edge: id, components },
                    );
                    step += 1;
                } else if (label.get(to) !== expected) {
                    conflict = id;
                    for (const node of nodes) node.state = "unvisited";
                    const a = byId.get(`node-${u}`);
                    const b = byId.get(`node-${to}`);
                    if (a) a.state = "comparing";
                    if (b) b.state = "comparing";
                    yield snap(
                        `Conflict on edge ${id}: ${to} already has label ${(label.get(to) ?? 0) < 0 ? "-" : "+"} but needs ${expected < 0 ? "-" : "+"}.`,
                        3,
                        label,
                        { edge: id, components, conflict: id, balanced: false },
                    );
                    step += 1;
                    break;
                }
            }
        }
        if (conflict !== "") break;
    }

    if (conflict === "") {
        yield snap("No contradiction: every edge constraint is consistent.", 3, label, {
            components,
            conflict: "",
        });
        step += 1;
    }

    const balanced = conflict === "";
    const switched = [...label.entries()]
        .filter(([, value]) => value < 0)
        .map(([v]) => v)
        .sort();
    yield snap(
        balanced
            ? `No contradiction: switch the minus vertices {${switched.join(", ")}} to make every edge positive.`
            : "A contradiction was found, so no switching can make every edge positive.",
        4,
        label,
        { balanced, switchSet: switched.join(","), components, conflict },
    );
    step += 1;

    let negativeAfterSwitch = 0;
    for (const [a, b, sign] of signed) {
        const product = (label.get(a) ?? 1) * (label.get(b) ?? 1);
        if ((sign < 0 ? -1 : 1) !== product) negativeAfterSwitch += 1;
    }
    yield snap(
        `After switching, ${negativeAfterSwitch} edge(s) remain negative; balanced requires zero.`,
        5,
        label,
        { balanced, negativeAfterSwitch, components },
    );
    step += 1;

    for (const node of nodes) node.state = balanced ? "sorted" : "unvisited";
    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: visual.map((e) => ({
            ...e,
            state: balanced ? ("path" as EntityState) : e.state,
        })),
        description: balanced
            ? `Balanced: switching {${switched.join(", ")}} makes all edges positive.`
            : `Unbalanced: edge ${conflict} contradicts the vertex labels.`,
        codeLineNumber: 6,
        layout: "graph",
        meta: {
            balanced,
            switchSet: switched.join(","),
            negativeAfterSwitch,
            components,
            conflict,
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Flipping all edges at a vertex changes no cycle's sign product, so a graph is balanced exactly when some set of flips makes every edge positive. Assign each vertex a label so that an edge's sign is the product of its endpoint labels; a breadth-first pass either finds such labels or hits a contradiction.",
        invariants: [
            "Every assigned label satisfies all edges processed so far.",
            "Switching a vertex multiplies all incident edge signs by its label.",
            "A contradiction means two paths to a vertex disagree on its label.",
        ],
        correctness:
            "If the labels are consistent, switching every minus vertex turns each edge sign into the product of labels, which is positive, so every cycle, being a closed product, is positive. If two labels conflict, the two paths form a closed walk whose sign product is negative, so some cycle is negative and no switching can remove it because switching preserves cycle products. Thus the check decides balance exactly.",
        complexityRationale:
            "Each vertex is queued once and each signed edge is examined from both endpoints, so the breadth-first pass is O(V + E). Labels and adjacency use O(V + E) space.",
        uses: [
            "Detecting inconsistent friend-or-enemy relations in social networks",
            "Checking feasibility of two-coloring constraints",
            "Analyzing spin-glass ground states on small graphs",
        ],
        references: [
            "Harary, On the Notion of Balance of a Signed Graph, 1953",
            "Zaslavsky, Signed Graphs, 1982",
        ],
        workedExample:
            "A triangle with two negative edges and one positive edge has positive cycle product. Labeling one vertex plus forces the opposite endpoints of negative edges to be minus, and the positive edge joins two plus vertices consistently, so switching the minus vertices makes all three edges positive.",
    },
    id: "signed-graph-balancing",
    name: "Signed Graph Balancing",
    category: "graph",
    complexity: { time: "O(V + E)", space: "O(V + E)" },
    defaultInput: {
        edges: [
            ["A", "B", -1],
            ["B", "C", -1],
            ["C", "D", -1],
            ["D", "E", -1],
            ["E", "A", 1],
            ["A", "C", 1],
            ["B", "D", 1],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "root each component and set its label to plus",
        "walk the component with breadth-first search",
        "for an edge of sign sigma, require label(v) = sigma times label(u)",
        "if a vertex is reached twice with different labels, the graph is unbalanced",
        "otherwise record the switching set of vertices labeled minus",
        "after switching, every edge is positive exactly when balanced",
        "report balance, the switching set, and any conflicting edge",
    ],
};

export default module;
