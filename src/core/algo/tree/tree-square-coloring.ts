/**
 * tree-square-coloring.ts - Optimal Distance-2 Coloring of a Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The square T^2 of a tree joins every pair of vertices at distance one or two.
 * A distance-2 coloring assigns different colors to such pairs, which is
 * exactly a proper coloring of T^2.
 *
 * The square of a tree is chordal. Peeling leaves one at a time produces a
 * perfect elimination order: when a leaf is removed, its remaining neighbors
 * are all within distance two of one another, so they form a clique. Coloring
 * the reverse order greedily with the smallest available color is therefore
 * optimal for chordal graphs, not merely a heuristic.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * Delta^2) to collect distance-2 neighbor colors
 *   Space: O(n * Delta) for the adjacency lists and the coloring
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The current vertex is YELLOW (comparing).
 *   - Distance-2 neighbors that forbid a color are ORANGE (active).
 *   - Colored vertices cycle through the palette according to their color.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A path on three vertices needs 3 colors; its square is a triangle.
 *   - A star with k leaves needs k + 1 colors; its square is a clique.
 *   - A forest's square is chordal, so the greedy coloring uses the fewest
 *     colors possible.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

type Task = { parentMap?: Record<string, string | null>; ids?: string[] };

const DEFAULT_PARENTS: Record<string, string | null> = {
    A: null,
    B: "A",
    C: "A",
    D: "B",
    E: "B",
    F: "C",
    G: "C",
};

const COLOR_STATES: EntityState[] = [
    "sorted",
    "active",
    "visited",
    "path",
    "highlight",
    "pivot",
    "swapped",
    "comparing",
];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const parentMap = new Map<string, string | null>(
        Object.entries(task.parentMap ?? DEFAULT_PARENTS),
    );
    const ids = task.ids ?? [...parentMap.keys()];

    const adj = new Map<string, Set<string>>(ids.map((id) => [id, new Set<string>()]));
    for (const id of ids) {
        const parent = parentMap.get(id);
        if (parent && parent !== id && ids.includes(parent)) {
            adj.get(id)?.add(parent);
            adj.get(parent)?.add(id);
        }
    }

    const nodes = makeTreeNodes(parentMap, ids);
    const edges = makeTreeEdges(parentMap, ids);
    const byId = new Map(nodes.map((node) => [node.id, node]));

    let step = 0;
    let current = "";
    let forbidden = new Set<string>();
    const removed = new Set<string>();
    const color = new Map<string, number>();

    const snap = (
        description: string,
        line: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        for (const node of nodes) {
            const id = String(node.value);
            const assigned = color.get(id);
            node.state =
                id === current
                    ? "comparing"
                    : forbidden.has(id)
                      ? "active"
                      : assigned !== undefined
                        ? (COLOR_STATES[(assigned - 1) % COLOR_STATES.length] as EntityState)
                        : removed.has(id)
                          ? "sorted"
                          : "unvisited";
        }
        for (const edge of edges) {
            const child = String(byId.get(edge.targetId)?.value ?? "");
            const parent = String(byId.get(edge.sourceId)?.value ?? "");
            edge.state = child === current || parent === current
                ? "active"
                : color.has(child) && color.has(parent)
                  ? "path"
                  : "idle";
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber: line,
            layout: "tree",
            meta,
        };
        step += 1;
        return frame;
    };

    const coloringText = (): string =>
        ids
            .filter((id) => color.has(id))
            .map((id) => `${id}:${color.get(id)}`)
            .join(",");

    yield snap(
        `Distance-2 coloring of a ${ids.length}-vertex tree, which colors the tree's square.`,
        0,
        { vertices: ids.length, colors: 0 },
    );

    if (ids.length === 0) {
        yield snap("The empty tree needs no colors.", 8, { colors: 0, coloring: "" });
        return;
    }

    const degree = new Map<string, number>(ids.map((id) => [id, adj.get(id)?.size ?? 0]));
    const queue = ids.filter((id) => (degree.get(id) ?? 0) <= 1);
    const order: string[] = [];

    while (queue.length > 0) {
        const v = queue.shift() as string;
        if (removed.has(v)) continue;
        removed.add(v);
        order.push(v);
        current = v;
        yield snap(`Peel leaf ${v}; ${order.length} vertex(es) removed.`, 1, {
            removed: order.join(","),
            remaining: ids.length - order.length,
        });
        for (const u of adj.get(v) ?? []) {
            if (removed.has(u)) continue;
            degree.set(u, (degree.get(u) ?? 0) - 1);
            if (degree.get(u) === 1) queue.push(u);
        }
    }

    current = "";
    yield snap(
        `Removal order ${order.join(" -> ")} is a perfect elimination order of the square.`,
        2,
        { peo: order.join(",") },
    );

    yield snap(`Now color the reverse order, from the last removed to the first.`, 3, {
        order: [...order].reverse().join(","),
    });

    let firstColor = true;
    for (let i = order.length - 1; i >= 0; i -= 1) {
        const v = order[i] as string;
        const blocked = new Set<number>();
        for (const u of adj.get(v) ?? []) {
            if (color.has(u)) blocked.add(color.get(u) as number);
            for (const w of adj.get(u) ?? []) {
                if (w !== v && color.has(w)) blocked.add(color.get(w) as number);
            }
        }
        current = v;
        forbidden = new Set(
            [...blocked].flatMap((c) => ids.filter((id) => color.get(id) === c)),
        );
        if (firstColor) {
            yield snap(
                `Distance-2 neighbors of ${v} already use colors {${[...blocked].sort((a, b) => a - b).join(", ")}}.`,
                4,
                { vertex: v, forbidden: [...blocked].sort((a, b) => a - b).join(",") },
            );
        }
        let chosen = 1;
        while (blocked.has(chosen)) chosen += 1;
        color.set(v, chosen);
        yield snap(
            `Choose the smallest free color for ${v}: ${chosen}.`,
            5,
            {
                vertex: v,
                chosen,
                forbidden: [...blocked].sort((a, b) => a - b).join(","),
                colors: new Set(color.values()).size,
            },
        );
        if (firstColor) {
            firstColor = false;
            yield snap(`Assign ${v} = ${chosen} and continue with the next vertex.`, 6, {
                vertex: v,
                chosen,
                coloring: coloringText(),
            });
        }
    }

    current = "";
    forbidden = new Set();
    const used = new Set(color.values()).size;
    yield snap(
        `The square of a forest is chordal, so ${used} color(s) is optimal, not just a bound.`,
        7,
        { colors: used, coloring: coloringText() },
    );

    yield snap(`Done: ${used} color(s) suffice: ${coloringText()}.`, 8, {
        colors: used,
        coloring: coloringText(),
        vertices: ids.length,
    });
}

const module: AlgorithmModule = {
    id: "tree-square-coloring",
    name: "Tree Square Coloring (Distance-2)",
    category: "tree",
    complexity: { time: "O(n * Delta^2)", space: "O(n * Delta)" },
    defaultInput: {
        parentMap: DEFAULT_PARENTS,
        ids: ["A", "B", "C", "D", "E", "F", "G"],
    },
    visualType: "tree",
    run,
    pseudocode: [
        "read the tree and build its adjacency list",
        "repeatedly remove a leaf and record it",
        "the removal order is a perfect elimination order of the tree square",
        "process the recorded order in reverse",
        "for each vertex, collect the colors of its distance-2 neighbors",
        "choose the smallest positive color not in that set",
        "assign it and continue",
        "the square of a tree is chordal, so greedy is optimal",
        "done: report the coloring and the number of colors",
    ],
    education: {
        intuition:
            "Two vertices in the square of a tree are adjacent when they are one or two edges apart. Peeling a leaf is safe because everything still connected to it lies within distance two of everything else connected to it, so its remaining neighborhood is a clique. A chordal graph colored greedily in reverse perfect-elimination order therefore never wastes a color.",
        invariants: [
            "The removal order is a perfect elimination order of the square.",
            "When a vertex is colored, every distance-2 neighbor colored earlier is a clique member.",
            "The color assigned is the smallest positive integer not used by a distance-2 neighbor.",
        ],
        correctness:
            "For a chordal graph, the reverse of a perfect elimination order is an optimal greedy order: each vertex's earlier neighbors form a clique, so all colors below the chosen one are already present in that clique and cannot be avoided. The leaf-peeling order is a perfect elimination order because a leaf's surviving neighbors are pairwise at distance two. Hence the number of colors equals the clique number and the chromatic number of the square.",
        complexityRationale:
            "Peeling touches each edge once. For each vertex the coloring scans its neighbors and their neighbors, at most O(Delta^2) entries in a tree of maximum degree Delta, so the total is O(n * Delta^2). The adjacency lists and the color map use O(n * Delta) and O(n) space.",
        uses: [
            "Channel assignment where nearby transmitters must differ",
            "Scheduling tasks that conflict within two hops",
            "Register allocation on expression trees with short-lived temporaries",
        ],
        references: [
            "Buneman, A Characterization of Rigid Circuit Graphs, 1974",
            "Gavril, Algorithms for Minimum Coloring, Maximum Clique, and Other Problems on Chordal Graphs, 1972",
            "Kierstead, Trotter and others, on coloring the square of a tree",
        ],
        workedExample:
            "A path on three vertices has square K3, so it needs 3 colors. A star with three leaves has square K4, so it needs 4. On a path of five vertices the largest clique has 3 vertices, and leaf peeling colors it with exactly 3.",
    },
};

export default module;
