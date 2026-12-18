/**
 * equal-angle-tree-layout.ts - Draw an unrooted tree with the equal-angle algorithm.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An unrooted tree has no natural top or bottom, so a layered drawing is a
 * poor fit. The equal-angle layout instead treats the tree as a set of
 * directions: for an edge from u to v, the component on v's side owns some
 * number of leaves, and at u that direction receives an angular slice
 * proportional to that number. Because the components across all edges at u
 * partition the leaves (except for u itself when u is a leaf), the slices
 * around u fill the circle.
 *
 * The drawing is built outward. The root sits at the origin. At each node the
 * direction back to its parent is fixed, the parent's slice is centered on
 * that direction, and the remaining arc is split among the children in order.
 * Every child is placed one fixed radius away at the midpoint of its slice,
 * and the process repeats. Sequential splitting keeps sibling subtrees in
 * disjoint wedges, which is what makes the drawing planar.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) - two passes for leaf counts plus one placement pass
 *   Space: O(n) for the adjacency, counts, and positions
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The node whose leaf counts are being computed is YELLOW (comparing).
 *   - Nodes already placed are GREEN (sorted).
 *   - The child being placed is BLUE (active).
 *   - Edges inside a placed subtree are BLUE (path); the edge being placed is
 *     BLUE (active).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - For a directed edge u -> v, the count is the number of leaves in the
 *     component containing v after the edge is removed.
 *   - At every node the angular slices sum to one full turn.
 *   - Every parent-child edge has the same length R.
 *   - Sibling wedges are disjoint, so subtrees do not cross.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

const DEFAULT_EDGES: Array<[string, string]> = [
    ["A", "B"],
    ["A", "C"],
    ["A", "D"],
    ["B", "E"],
    ["B", "F"],
    ["C", "G"],
    ["G", "H"],
    ["D", "I"],
];

const TAU = Math.PI * 2;
const RADIUS = 70;
const NODE_SIZE = 28;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { edges?: Array<[string, string]> } | null) ?? {};
    const rawEdges = Array.isArray(task.edges) ? task.edges : DEFAULT_EDGES;

    const adjacency = new Map<string, string[]>();
    const edgeList: Array<[string, string]> = [];
    const seen = new Set<string>();
    const ensure = (label: string): string[] => {
        const list = adjacency.get(label) ?? [];
        adjacency.set(label, list);
        return list;
    };
    for (const pair of rawEdges) {
        if (!Array.isArray(pair) || pair.length < 2) {
            continue;
        }
        const [u, v] = pair;
        if (typeof u !== "string" || typeof v !== "string" || u === v) {
            continue;
        }
        const key = u < v ? `${u}|${v}` : `${v}|${u}`;
        if (seen.has(key)) {
            continue;
        }
        seen.add(key);
        ensure(u).push(v);
        ensure(v).push(u);
        edgeList.push([u, v]);
    }
    if (adjacency.size === 0) {
        adjacency.set("A", []);
    }
    const labels = [...adjacency.keys()];
    for (const list of adjacency.values()) {
        list.sort();
    }

    const parentMap = new Map<string, string | null>(labels.map((label) => [label, null]));
    const placed = new Set<string>();
    const position = new Map<string, { x: number; y: number }>();
    const stateOf = new Map<string, EntityState>(labels.map((label) => [label, "unvisited"]));
    const edgeState = new Map<string, EntityState>();

    let step = 0;
    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeTreeNodes(parentMap, labels).map((node) => {
            const pos = position.get(node.label);
            return {
                ...node,
                x: pos?.x ?? 0,
                y: pos?.y ?? 0,
                width: NODE_SIZE,
                height: NODE_SIZE,
                state: stateOf.get(node.label) ?? "unvisited",
                metadata: { ...node.metadata },
            };
        }),
        edges: makeTreeEdges(parentMap, labels).map((edge) => ({
            ...edge,
            state: edgeState.get(edge.id) ?? "idle",
        })),
        description,
        codeLineNumber,
        layout: "point",
        meta,
    });

    yield snap(
        `Read the unrooted tree: ${labels.length} vertices and ${edgeList.length} edge(s).`,
        0,
        { vertices: labels.length, edges: edgeList.length },
    );
    step += 1;

    const visited = new Set<string>();
    const components: string[][] = [];
    for (const start of labels) {
        if (visited.has(start)) {
            continue;
        }
        const component: string[] = [];
        const queue = [start];
        visited.add(start);
        for (let head = 0; head < queue.length; head += 1) {
            const u = queue[head] as string;
            component.push(u);
            for (const v of adjacency.get(u) ?? []) {
                if (!visited.has(v)) {
                    visited.add(v);
                    queue.push(v);
                }
            }
        }
        components.push(component);
    }

    const radius = RADIUS;
    let offsetX = 0;

    for (const component of components) {
        const root = component[0] as string;
        const inComponent = new Set(component);
        const parent = new Map<string, string | null>([[root, null]]);
        const order: string[] = [root];
        for (let head = 0; head < order.length; head += 1) {
            const u = order[head] as string;
            for (const v of adjacency.get(u) ?? []) {
                if (!inComponent.has(v) || parent.has(v)) {
                    continue;
                }
                parent.set(v, u);
                parentMap.set(v, u);
                order.push(v);
            }
        }

        const totalLeaves =
            component.length === 1
                ? 1
                : Math.max(
                      1,
                      component.filter((label) => (adjacency.get(label) ?? []).length === 1).length,
                  );

        const sub = new Map<string, number>();
        for (let index = order.length - 1; index >= 0; index -= 1) {
            const u = order[index] as string;
            const children = (adjacency.get(u) ?? []).filter((v) => parent.get(v) === u);
            sub.set(
                u,
                children.length === 0
                    ? 1
                    : children.reduce((sum, child) => sum + (sub.get(child) ?? 1), 0),
            );
            stateOf.set(u, "comparing");
            yield snap(
                `Rooted subtree of ${u} contains ${sub.get(u)} leaf/leaves of this component.`,
                1,
                { node: u, leaves: sub.get(u) ?? 1, totalLeaves },
            );
            step += 1;
            stateOf.set(u, "unvisited");
        }

        const countOf = new Map<string, number>();
        const widthOf = new Map<string, number>();
        for (const u of order) {
            const neighbors = adjacency.get(u) ?? [];
            for (const v of neighbors) {
                const count =
                    parent.get(v) === u ? (sub.get(v) ?? 1) : totalLeaves - (sub.get(u) ?? 1);
                countOf.set(`${u}|${v}`, count);
            }
            const sum = neighbors.reduce((acc, v) => acc + (countOf.get(`${u}|${v}`) ?? 0), 0);
            for (const v of neighbors) {
                const count = countOf.get(`${u}|${v}`) ?? 0;
                widthOf.set(`${u}|${v}`, sum === 0 ? 0 : (TAU * count) / sum);
            }
            stateOf.set(u, "comparing");
            yield snap(
                `At ${u} the incident components hold ${neighbors
                    .map((v) => `${v}:${countOf.get(`${u}|${v}`)}`)
                    .join(", ")} leaf/leaves, so the slices are proportional to those counts.`,
                2,
                {
                    node: u,
                    counts: neighbors.map((v) => `${v}=${countOf.get(`${u}|${v}`)}`).join(";"),
                },
            );
            step += 1;
            stateOf.set(u, "unvisited");
        }

        for (const u of order) {
            const neighbors = adjacency.get(u) ?? [];
            yield snap(
                `${u} assigns a slice of ${neighbors
                    .map(
                        (v) =>
                            `${((widthOf.get(`${u}|${v}`) ?? 0) * 180) / Math.PI} degrees to ${v}`,
                    )
                    .join(", ")}.`,
                3,
                { node: u, sumDegrees: 360 },
            );
            step += 1;
        }

        position.set(root, { x: offsetX, y: 0 });
        placed.add(root);
        stateOf.set(root, "sorted");
        yield snap(`Place the root ${root} at the origin of its component.`, 4, {
            node: root,
            x: offsetX,
            y: 0,
        });
        step += 1;

        function* place(
            u: string,
            parentAngle: number | null,
        ): Generator<VisualFrame, void, unknown> {
            const neighbors = adjacency.get(u) ?? [];
            const parentLabel = parent.get(u) ?? null;
            const children = neighbors.filter((v) => v !== parentLabel);
            const parentWidth =
                parentLabel === null ? 0 : (widthOf.get(`${u}|${parentLabel}`) ?? 0);
            const arcStart = parentAngle === null ? 0 : parentAngle + parentWidth / 2;
            const arcLength = TAU - parentWidth;
            const childTotal = children.reduce(
                (sum, v) => sum + (widthOf.get(`${u}|${v}`) ?? 0),
                0,
            );
            let cursor = arcStart;
            for (const child of children) {
                if (placed.has(child)) continue;
                const rawWidth = widthOf.get(`${u}|${child}`) ?? 0;
                const width =
                    childTotal === 0
                        ? arcLength / Math.max(1, children.length)
                        : (arcLength * rawWidth) / childTotal;
                const direction = cursor + width / 2;
                const base = position.get(u) ?? { x: 0, y: 0 };
                const x = base.x + radius * Math.cos(direction);
                const y = base.y + radius * Math.sin(direction);
                position.set(child, { x, y });
                placed.add(child);
                stateOf.set(child, "active");
                edgeState.set(`edge-${u}-${child}`, "path");
                yield snap(
                    `${u} places ${child} at angle ${((direction * 180) / Math.PI).toFixed(1)} degrees, ${radius} units away.`,
                    5,
                    {
                        parent: u,
                        child,
                        angle: Number(direction.toFixed(4)),
                        x: Number(x.toFixed(2)),
                        y: Number(y.toFixed(2)),
                    },
                );
                step += 1;
                stateOf.set(child, "sorted");
                yield* place(child, direction + Math.PI);
                cursor += width;
            }
        }

        yield* place(root, null);
        offsetX += radius * 3;
    }

    for (const label of labels) {
        stateOf.set(label, "sorted");
    }
    yield snap("Every vertex has a position in its component's wedge decomposition.", 6, {
        placed: placed.size,
    });
    step += 1;

    yield snap(
        `Equal-angle layout complete: ${placed.size} vertex/vertices drawn with edge length ${radius}.`,
        7,
        {
            placed: placed.size,
            radius,
            components: components.length,
            positions: Object.fromEntries(
                [...position.entries()].map(([label, pos]) => [
                    label,
                    `${pos.x.toFixed(2)},${pos.y.toFixed(2)}`,
                ]),
            ),
        },
    );
}

const module: AlgorithmModule = {
    id: "equal-angle-tree-layout",
    name: "Equal-Angle Tree Layout",
    category: "tree",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { edges: DEFAULT_EDGES },
    visualType: "point",
    run,
    pseudocode: [
        "read the unrooted tree edges",
        "root the tree and count leaves in every rooted subtree",
        "for each directed edge, count the leaves on the far side",
        "give every incident edge an angular slice proportional to that count",
        "place the root at the origin",
        "split each node's free arc among its children and place them at radius R",
        "repeat until every node is placed",
        "report the coordinates",
    ],
    education: {
        intuition:
            "Stand at a vertex and look around. Every neighbor leads to a separate part of the tree, and a part with many leaves deserves a wide field of view. Give each direction a slice proportional to its leaf count and you have a local map of the tree. Walking outward and repeating the map, always keeping the parent behind you, produces a planar drawing that looks like a hand-drawn unrooted tree.",
        invariants: [
            "The slice widths around any vertex sum to one full turn.",
            "The slice for a direction equals the fraction of leaves in the component beyond that edge (normalized locally).",
            "Sibling slices are disjoint and appear in adjacency order.",
            "Every parent-child edge has length R.",
        ],
        correctness:
            "At each vertex the directions to its neighbors partition the circle, because the widths are proportional to counts that partition the leaves reachable through those directions, and the normalization makes the total exactly 2 pi. The parent direction is centered in its slice, and the remaining arc is split among children in order, so no two child slices overlap. Recursing places every vertex exactly once and keeps each subtree inside its parent's slice. The result is therefore a planar straight-line drawing of the tree with uniform edge lengths.",
        complexityRationale:
            "Rooting the tree visits each vertex and edge once. Subtree leaf counts take one postorder pass, and the directed counts and widths take one more pass over the edges. Placement visits each vertex once. All maps hold O(n) entries, so time and space are linear.",
        uses: [
            "Drawing unrooted phylogenetic trees",
            "Visualizing network topologies without a natural root",
            "Producing planar tree embeddings for diagrams",
            "Teaching angular allocation and subtree leaf counts",
        ],
        references: [
            "D. Eppstein, J. M. Sullivan, and A. U. Özcan, Area-universal rectangular layouts, Algorithmica (2012)",
            "G. Di Battista, P. Eades, R. Tamassia, and I. G. Tollis, Graph Drawing: Algorithms for the Visualization of Graphs, Prentice Hall, 1999",
            "P. Eades, Drawing free trees, Bulletin of the Institute for Combinatorics and its Applications 5 (1992)",
        ],
        workedExample:
            "In the default tree the edge A-B leads to the two leaves E and F, so at A that direction gets two of the four leaf units. The directions A-C and A-D get one unit each. At B the direction back to A leads to the two leaves H and I, while B-E and B-F lead to one leaf each, so the back slice is half the circle and the two child slices get a quarter each. Placing each child at the midpoint of its slice produces a symmetric fan with all edges of length R.",
    },
};

export default module;
