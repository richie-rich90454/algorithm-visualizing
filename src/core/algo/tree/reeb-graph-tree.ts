/**
 * reeb-graph-tree.ts - Reeb Graph (Contour Tree) of a Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given a tree and a scalar value on every vertex, the Reeb graph records how
 * the connected components of the level sets evolve as the value sweeps from
 * low to high. Components are born at minima, merge or split at saddles, and
 * die at maxima. For a tree domain the Reeb graph is again a tree, often called
 * the contour tree.
 *
 * The construction is direct. A vertex is critical when it is a local minimum,
 * a local maximum, or has at least two higher or two lower neighbors. From
 * every critical vertex, follow each incident branch monotonically through
 * regular vertices until another critical vertex is reached; that segment is
 * one Reeb edge. Equal values are ordered by vertex index so the sweep is a
 * strict total order and the walk is always unambiguous.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) worst case for the repeated walks, O(n) with path sharing
 *   Space: O(n) for adjacency, values, and the Reeb edges
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Critical vertices are PURPLE (highlight).
 *   - The start of the current walk is YELLOW (comparing).
 *   - The walked path is CYAN (path) and its endpoint is BLUE (active).
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

interface Task {
    parentMap?: unknown;
    ids?: unknown;
    values?: unknown;
}

const DEFAULT_IDS = ["A", "B", "C", "D", "E", "F", "G"];
const DEFAULT_PARENT: Record<string, string | null> = {
    A: null,
    B: "A",
    C: "A",
    D: "B",
    E: "B",
    F: "C",
    G: "C",
};
const DEFAULT_VALUES: Record<string, number> = {
    A: 3,
    B: 1,
    C: 5,
    D: 0,
    E: 2,
    F: 4,
    G: 6,
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const rawParent =
        task.parentMap && typeof task.parentMap === "object"
            ? (task.parentMap as Record<string, string | null>)
            : DEFAULT_PARENT;
    const parentMap = new Map<string, string | null>(
        Object.entries(rawParent).filter(
            ([child, parent]) => typeof child === "string" && (parent === null || typeof parent === "string"),
        ),
    );
    const rawIds = Array.isArray(task.ids)
        ? task.ids.filter((id): id is string => typeof id === "string")
        : DEFAULT_IDS;
    const ids = [...new Set(rawIds)];
    for (const [child, parent] of parentMap) {
        if (!ids.includes(child)) ids.push(child);
        if (parent !== null && !ids.includes(parent)) ids.push(parent);
    }
    const rawValues =
        task.values && typeof task.values === "object"
            ? (task.values as Record<string, number>)
            : DEFAULT_VALUES;
    const value = new Map<string, number>(
        ids.map((id, i) => [id, typeof rawValues[id] === "number" ? (rawValues[id] as number) : i]),
    );
    const rank = new Map<string, number>(ids.map((id, i) => [id, i]));
    const less = (a: string, b: string): boolean => {
        const va = value.get(a) as number;
        const vb = value.get(b) as number;
        return va < vb || (va === vb && (rank.get(a) as number) < (rank.get(b) as number));
    };

    const neighbors = new Map<string, string[]>(ids.map((id) => [id, []]));
    for (const id of ids) {
        const parent = parentMap.get(id) ?? null;
        if (parent !== null && neighbors.has(parent)) {
            neighbors.get(id)?.push(parent);
            neighbors.get(parent)?.push(id);
        }
    }
    for (const list of neighbors.values()) list.sort();

    const critical = new Set<string>();
    const kind = new Map<string, string>();
    for (const id of ids) {
        let down = 0;
        let up = 0;
        for (const w of neighbors.get(id) ?? []) {
            if (less(w, id)) down += 1;
            else up += 1;
        }
        if (down === 0 || up === 0 || down >= 2 || up >= 2) {
            critical.add(id);
            kind.set(
                id,
                down === 0 && up === 0
                    ? "isolated"
                    : down === 0
                      ? "minimum"
                      : up === 0
                        ? "maximum"
                        : "saddle",
            );
        } else {
            kind.set(id, "regular");
        }
    }

    const nodes = makeTreeNodes(parentMap, ids);
    const edges = makeTreeEdges(parentMap, ids);

    const reebEdges = new Map<string, { a: string; b: string; lo: number; hi: number }>();
    const frames: VisualFrame[] = [];
    let step = 0;
    let frameBudget = 170;

    const snap = (
        path: string[],
        start: string | null,
        end: string | null,
        line: number,
        description: string,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame | null => {
        if (frameBudget <= 0) {
            return null;
        }
        frameBudget -= 1;
        const pathSet = new Set(path);
        return {
            stepNumber: step++,
            entities: nodes.map((node) => {
                const id = String(node.metadata["label"]);
                let state: EntityState = "unvisited";
                if (critical.has(id)) state = "highlight";
                if (pathSet.has(id)) state = "path";
                if (id === start) state = "comparing";
                if (id === end) state = "active";
                return { ...node, state };
            }),
            edges: edges.map((edge) => {
                const a = edge.sourceId.replace("node-", "");
                const b = edge.targetId.replace("node-", "");
                const onPath = pathSet.has(a) && pathSet.has(b);
                return { ...edge, state: onPath ? "path" : "idle" };
            }),
            description,
            codeLineNumber: line,
            layout: "tree",
            meta: {
                critical: [...critical],
                path,
                start: start ?? "",
                end: end ?? "",
                reebEdges: reebEdges.size,
                ...extra,
            },
        };
    };
    const push = (frame: VisualFrame | null): void => {
        if (frame) frames.push(frame);
    };

    push(
        snap(
            [],
            null,
            null,
            0,
            `Read a tree on ${ids.length} vertex/vertices with a scalar value on each.`,
            { vertices: ids.length },
        ),
    );
    push(
        snap(
            [],
            null,
            null,
            1,
            `Classified ${critical.size} critical vertex/vertices: ${[...critical].map((id) => `${id}(${kind.get(id)})`).join(", ")}.`,
            { criticalCount: critical.size },
        ),
    );

    const allEqual = ids.every((id) => (value.get(id) as number) === (value.get(ids[0]) as number));

    if (allEqual && ids.length > 0) {
        const root = ids[0] as string;
        push(snap([root], root, root, 3, "Every value is equal, so the walk stays on one contour."));
        push(snap([root], root, root, 4, "The contour never splits; the endpoint is the same vertex."));
        push(snap([root], root, root, 5, "Record a single degenerate Reeb node."));
        reebEdges.set(`${root}|${root}`, { a: root, b: root, lo: value.get(root) as number, hi: value.get(root) as number });
    } else {
        for (const start of ids) {
            if (!critical.has(start)) {
                continue;
            }
            push(
                snap(
                    [start],
                    start,
                    null,
                    2,
                    `Trace every incident branch of critical vertex ${start} (${kind.get(start)}).`,
                ),
            );
            for (const first of neighbors.get(start) ?? []) {
                let prev = start;
                let current = first;
                const path = [start, current];
                while (!critical.has(current)) {
                    const goingUp = less(prev, current);
                    const next = (neighbors.get(current) ?? []).find(
                        (w) => w !== prev && (goingUp ? less(current, w) : less(w, current)),
                    );
                    if (!next) {
                        break;
                    }
                    prev = current;
                    current = next;
                    path.push(current);
                }
                push(
                    snap(
                        path,
                        start,
                        current,
                        3,
                        `Walk ${path.length - 1} edge(s) monotonically from ${start} to ${current}.`,
                        { length: path.length - 1 },
                    ),
                );
                push(
                    snap(
                        path,
                        start,
                        current,
                        4,
                        `Stop at ${current}: it is ${critical.has(current) ? `critical (${kind.get(current)})` : "the end of the branch"}.`,
                    ),
                );
                const key = start < current ? `${start}|${current}` : `${current}|${start}`;
                const isNew = !reebEdges.has(key);
                if (isNew) {
                    const lo = Math.min(value.get(start) as number, value.get(current) as number);
                    const hi = Math.max(value.get(start) as number, value.get(current) as number);
                    reebEdges.set(key, { a: start, b: current, lo, hi });
                }
                push(
                    snap(
                        path,
                        start,
                        current,
                        5,
                        isNew
                            ? `Record Reeb edge ${start} - ${current}.`
                            : `Reeb edge ${start} - ${current} was already recorded from the other side.`,
                        { newEdge: isNew },
                    ),
                );
            }
        }
    }

    const reebEdgeStrings = [...reebEdges.values()].map((edge) => `${edge.a}-${edge.b}`);
    frames.push({
        stepNumber: step++,
        entities: nodes.map((node) => {
            const id = String(node.metadata["label"]);
            return {
                ...node,
                state: (critical.has(id) ? "sorted" : "unvisited") as EntityState,
            };
        }),
        edges: edges.map((edge) => ({ ...edge, state: "idle" as EntityState })),
        description: `Done: the Reeb graph has ${critical.size} node(s) and ${reebEdges.size} edge(s).`,
        codeLineNumber: 6,
        layout: "tree",
        meta: {
            reebNodes: [...critical],
            reebEdges: reebEdgeStrings,
        },
    });

    for (const frame of frames) {
        yield frame;
    }
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Imagine flooding a tree with water and watching the shorelines at each height. A shoreline can appear at a valley, two shorelines can join at a pass, and one can vanish at a peak. The Reeb graph is the family tree of those shorelines: its nodes are the interesting heights and its edges are the stretches where a shoreline persists.",
        invariants: [
            "Every Reeb edge joins two critical vertices and spans their value range.",
            "Over any regular value, the number of level-set components equals the number of input edges that cross that value.",
            "For a tree domain the Reeb graph is connected and has one fewer edge than nodes.",
        ],
        correctness:
            "A vertex is regular exactly when it has one lower and one higher neighbor, so a monotone walk through it has a unique continuation. Starting from a critical vertex and following each branch therefore decomposes the tree into maximal monotone segments whose endpoints are critical. Each segment is one connected contour family, so it becomes one Reeb edge. Conversely every level-set component lies inside one such segment, so no edge is missed. Equal values are broken by vertex index, which is a consistent perturbation of the function and keeps the decomposition well defined.",
        complexityRationale:
            "Classification scans each edge twice, O(n). Each branch walk may traverse a long path, and a path-shaped tree can be walked from many starts, giving O(n^2) in the worst case; memoizing shared suffixes would reduce it to O(n). The Reeb edge table has at most n - 1 entries for a tree.",
        uses: [
            "Topological data analysis of scalar fields on trees and networks",
            "Terrain analysis: tracking ridges, valleys, and passes",
            "Simplifying molecular and image structures by persistence",
            "Teaching contour trees, the tree case of the Reeb graph",
        ],
        references: [
            "G. Reeb, Sur les points singuliers d'une forme de Pfaff completement integrable, 1946",
            "H. Carr, J. Snoeyink, and U. Axen, Computing contour trees in all dimensions, 2000",
            "S. Biasotti et al., Reeb graphs for shape analysis and applications, 2008",
        ],
        workedExample:
            "On the path A(0)-B(2)-C(1)-D(3), A is a minimum, B and C have two lower or two higher neighbors, and D is a maximum. Walking from each critical vertex gives the Reeb path A-B-C-D, whose edges span (0,2), (1,2), and (1,3), matching the three level-set components seen between 1 and 2.",
    },
    id: "reeb-graph-tree",
    name: "Reeb Graph of a Tree",
    category: "tree",
    complexity: { time: "O(n^2)", space: "O(n)" },
    defaultInput: { parentMap: DEFAULT_PARENT, ids: DEFAULT_IDS, values: DEFAULT_VALUES },
    visualType: "tree",
    run,
    pseudocode: [
        "read the tree and a scalar value for every vertex",
        "classify each vertex as minimum, maximum, saddle, or regular",
        "for each critical vertex, take each incident branch",
        "walk monotonically through regular vertices",
        "stop at the next critical vertex",
        "record the Reeb edge between the two critical vertices",
        "done: the Reeb graph records how level sets merge and split",
    ],
};

export default module;
