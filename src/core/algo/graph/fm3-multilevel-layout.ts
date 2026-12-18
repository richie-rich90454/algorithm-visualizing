/**
 * fm3-multilevel-layout.ts – FM3 Multilevel Force Layout
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * FM3 (Fast Multipole Multilevel Method, Hachul and Junger) draws a graph by
 * shrinking it first. Each level is coarsened by choosing a maximal
 * independent set of "solar" vertices and merging every other vertex into an
 * adjacent solar vertex, with edge weights accumulating the merged edges. The
 * smallest level is laid out with a few force iterations, then each finer
 * level is recovered by placing children at their parent's position and
 * refining with more force iterations. Coarsening exposes the global shape
 * early, so the refinement on the finest level only has to fix local detail.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations · V^2) at the finest level, less on coarser levels
 *   Space: O(V + E) per level
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Solar vertices are PURPLE (pivot); merged vertices are ORANGE (visited).
 *   - Positions are the computed coordinates; the point layout keeps them.
 *   - The finest refined drawing is GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Point {
    x: number;
    y: number;
}

interface Level {
    labels: string[];
    edges: Array<[string, string, number]>;
    /** Fine level i maps each vertex into a vertex of level i + 1. */
    mapping: Map<string, string> | null;
}

const AREA = 360000;

function gridGraph(size: number): Record<string, string[]> {
    const graph: Record<string, string[]> = {};
    const id = (row: number, col: number) => `${row * size + col + 1}`;
    for (let row = 0; row < size; row += 1) {
        for (let col = 0; col < size; col += 1) {
            const neighbors: string[] = [];
            if (row > 0) neighbors.push(id(row - 1, col));
            if (row + 1 < size) neighbors.push(id(row + 1, col));
            if (col > 0) neighbors.push(id(row, col - 1));
            if (col + 1 < size) neighbors.push(id(row, col + 1));
            graph[id(row, col)] = neighbors;
        }
    }
    return graph;
}

const DEFAULT_GRAPH = gridGraph(4);

function undirectedEdges(adjacency: Record<string, string[]>): Array<[string, string]> {
    const seen = new Set<string>();
    const out: Array<[string, string]> = [];
    for (const [u, neighbors] of Object.entries(adjacency)) {
        for (const v of neighbors) {
            const key = [u, v].sort().join("|");
            if (!seen.has(key) && u !== v) {
                seen.add(key);
                out.push([u, v]);
            }
        }
    }
    return out;
}

function circlePositions(labels: string[], k: number): Map<string, Point> {
    const pos = new Map<string, Point>();
    labels.forEach((label, index) => {
        const angle = (2 * Math.PI * index) / Math.max(1, labels.length);
        pos.set(label, { x: k * 0.35 * Math.cos(angle), y: k * 0.35 * Math.sin(angle) });
    });
    return pos;
}

function refine(
    pos: Map<string, Point>,
    labels: string[],
    edges: Array<[string, string, number]>,
    iterations: number,
    k: number,
): void {
    for (let iter = 0; iter < iterations; iter += 1) {
        const disp = new Map<string, Point>(labels.map((label) => [label, { x: 0, y: 0 }]));
        for (let i = 0; i < labels.length; i += 1) {
            for (let j = i + 1; j < labels.length; j += 1) {
                const a = labels[i] as string;
                const b = labels[j] as string;
                const pa = pos.get(a) as Point;
                const pb = pos.get(b) as Point;
                let dx = pa.x - pb.x;
                let dy = pa.y - pb.y;
                let dist = Math.hypot(dx, dy);
                if (dist < 0.01) {
                    dx = 0.01;
                    dy = 0.01;
                    dist = Math.hypot(dx, dy);
                }
                const force = (k * k) / dist;
                const da = disp.get(a) as Point;
                const db = disp.get(b) as Point;
                da.x += (dx / dist) * force;
                da.y += (dy / dist) * force;
                db.x -= (dx / dist) * force;
                db.y -= (dy / dist) * force;
            }
        }
        for (const [u, v, weight] of edges) {
            const pu = pos.get(u) as Point;
            const pv = pos.get(v) as Point;
            const dx = pu.x - pv.x;
            const dy = pu.y - pv.y;
            const dist = Math.max(0.01, Math.hypot(dx, dy));
            const force = (weight * dist * dist) / k;
            const du = disp.get(u) as Point;
            const dv = disp.get(v) as Point;
            du.x -= (dx / dist) * force;
            du.y -= (dy / dist) * force;
            dv.x += (dx / dist) * force;
            dv.y += (dy / dist) * force;
        }
        const temperature = k * (1 - iter / Math.max(1, iterations)) * 0.2;
        for (const label of labels) {
            const p = pos.get(label) as Point;
            const d = disp.get(label) as Point;
            const length = Math.hypot(d.x, d.y);
            if (length > 0) {
                const limit = Math.min(length, temperature) / length;
                p.x += d.x * limit;
                p.y += d.y * limit;
            }
        }
    }
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const adjacency = task.graph ?? DEFAULT_GRAPH;
    const baseLabels = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const basePairs = undirectedEdges(adjacency);

    const levels: Level[] = [
        {
            labels: baseLabels,
            edges: basePairs.map(([u, v]) => [u, v, 1] as [string, string, number]),
            mapping: null,
        },
    ];

    let step = 0;
    const positions: Array<Map<string, Point>> = [];

    const buildFrame = (
        levelIndex: number,
        description: string,
        codeLineNumber: number,
        states: Map<string, EntityState>,
        meta: Record<string, number | string | boolean | string[]>,
    ): VisualFrame => {
        const level = levels[levelIndex] as Level;
        const pos =
            positions[levelIndex] ??
            circlePositions(level.labels, Math.sqrt(AREA / Math.max(1, level.labels.length)));
        const nodes: VisualEntity[] = level.labels.map((label) => {
            const p = pos.get(label) ?? { x: 0, y: 0 };
            return {
                id: `node-${label}`,
                type: "node",
                label,
                value: label,
                state: states.get(label) ?? "visited",
                x: p.x,
                y: p.y,
                width: 0,
                height: 0,
                metadata: { label },
            };
        });
        const edges: VisualEdge[] = level.edges.map(([u, v, weight], index) => ({
            id: `edge-${index}-${u}-${v}`,
            sourceId: `node-${u}`,
            targetId: `node-${v}`,
            label: weight > 1 ? `${weight}` : "",
            state: "idle",
            directed: false,
        }));
        return {
            stepNumber: step,
            entities: nodes,
            edges,
            description,
            codeLineNumber,
            layout: "point",
            meta,
        };
    };

    // Coarsening phase.
    positions[0] = circlePositions(
        levels[0]!.labels,
        Math.sqrt(AREA / Math.max(1, levels[0]!.labels.length)),
    );
    yield buildFrame(
        0,
        `Finest level: ${levels[0]!.labels.length} vertices, ${levels[0]!.edges.length} edges.`,
        0,
        new Map(),
        {
            level: 0,
            vertices: levels[0]!.labels.length,
            edges: levels[0]!.edges.length,
        },
    );
    step += 1;

    let guard = 0;
    while ((levels[levels.length - 1] as Level).labels.length > 3 && guard < 8) {
        guard += 1;
        const fine = levels[levels.length - 1] as Level;
        const neighbors = new Map<string, Set<string>>(
            fine.labels.map((label) => [label, new Set<string>()]),
        );
        for (const [u, v] of fine.edges) {
            neighbors.get(u)?.add(v);
            neighbors.get(v)?.add(u);
        }
        const solar = new Set<string>();
        for (const label of fine.labels) {
            const adjacentToSolar = [...(neighbors.get(label) ?? [])].some((other) =>
                solar.has(other),
            );
            if (!adjacentToSolar) solar.add(label);
        }
        const mapping = new Map<string, string>();
        for (const label of fine.labels) {
            if (solar.has(label)) {
                mapping.set(label, label);
                continue;
            }
            const target = [...(neighbors.get(label) ?? [])]
                .sort()
                .find((other) => solar.has(other));
            mapping.set(label, target ?? label);
        }
        const coarseLabels = [...new Set(mapping.values())].sort();
        if (coarseLabels.length >= fine.labels.length) break;
        const coarseEdges = new Map<string, [string, string, number]>();
        for (const [u, v, weight] of fine.edges) {
            const cu = mapping.get(u) as string;
            const cv = mapping.get(v) as string;
            if (cu === cv) continue;
            const key = [cu, cv].sort().join("|");
            const existing = coarseEdges.get(key);
            if (existing) existing[2] += weight;
            else coarseEdges.set(key, [cu, cv, weight]);
        }
        fine.mapping = mapping;
        levels.push({
            labels: coarseLabels,
            edges: [...coarseEdges.values()].sort((a, b) =>
                `${a[0]}|${a[1]}`.localeCompare(`${b[0]}|${b[1]}`),
            ),
            mapping: null,
        });
        const index = levels.length - 1;
        positions[index] = circlePositions(
            coarseLabels,
            Math.sqrt(AREA / Math.max(1, coarseLabels.length)),
        );

        const states = new Map<string, EntityState>();
        for (const label of fine.labels) states.set(label, solar.has(label) ? "pivot" : "visited");
        yield buildFrame(
            index,
            `Coarsen level ${index - 1} to ${index}: ${coarseLabels.length} solar vertices absorb their neighbors.`,
            2,
            states,
            {
                level: index,
                vertices: coarseLabels.length,
                edges: levels[index]!.edges.length,
                mapping: [...mapping.entries()]
                    .map(([fineLabel, coarseLabel]) => `${fineLabel}>${coarseLabel}`)
                    .join(";"),
                solar: [...solar].join(","),
            },
        );
        step += 1;
        yield buildFrame(
            index,
            `Level ${index} has ${coarseLabels.length} vertices; continue while more than three remain.`,
            1,
            new Map(),
            {
                level: index,
                vertices: coarseLabels.length,
                edges: levels[index]!.edges.length,
            },
        );
        step += 1;
    }

    // Layout the coarsest level.
    const coarsest = levels.length - 1;
    const coarseLabels = (levels[coarsest] as Level).labels;
    const coarseK = Math.sqrt(AREA / Math.max(1, coarseLabels.length));
    if (!positions[coarsest]) positions[coarsest] = circlePositions(coarseLabels, coarseK);
    refine(
        positions[coarsest] as Map<string, Point>,
        coarseLabels,
        (levels[coarsest] as Level).edges,
        30,
        coarseK,
    );
    yield buildFrame(
        coarsest,
        `Lay out the coarsest level (${coarseLabels.length} vertices) with 30 force iterations.`,
        3,
        new Map(),
        {
            level: coarsest,
            vertices: coarseLabels.length,
            edges: (levels[coarsest] as Level).edges.length,
        },
    );
    step += 1;

    // Uncoarsening and refinement.
    for (let index = coarsest - 1; index >= 0; index -= 1) {
        const fine = levels[index] as Level;
        const parent = positions[index + 1] as Map<string, Point>;
        const k = Math.sqrt(AREA / Math.max(1, fine.labels.length));
        const groups = new Map<string, string[]>();
        for (const label of fine.labels) {
            const target = (fine.mapping as Map<string, string>).get(label) as string;
            const list = groups.get(target);
            if (list) list.push(label);
            else groups.set(target, [label]);
        }
        const pos = new Map<string, Point>();
        for (const [target, children] of groups) {
            const p = parent.get(target) ?? { x: 0, y: 0 };
            children.sort();
            children.forEach((child, childIndex) => {
                if (children.length === 1) {
                    pos.set(child, { x: p.x, y: p.y });
                    return;
                }
                const angle = (2 * Math.PI * childIndex) / children.length;
                const radius = k * 0.05;
                pos.set(child, {
                    x: p.x + radius * Math.cos(angle),
                    y: p.y + radius * Math.sin(angle),
                });
            });
        }
        positions[index] = pos;
        yield buildFrame(
            index,
            `Prolong level ${index + 1} into ${fine.labels.length} vertices at their parent positions.`,
            4,
            new Map(),
            {
                level: index,
                vertices: fine.labels.length,
                edges: fine.edges.length,
            },
        );
        step += 1;

        refine(pos, fine.labels, fine.edges, 10, k);
        yield buildFrame(index, `Refine level ${index} with 10 force iterations.`, 5, new Map(), {
            level: index,
            vertices: fine.labels.length,
            edges: fine.edges.length,
        });
        step += 1;
    }

    const finalPos = positions[0] as Map<string, Point>;
    const finalStates = new Map<string, EntityState>(
        levels[0]!.labels.map((label) => [label, "sorted" as EntityState]),
    );
    yield buildFrame(
        0,
        `Final drawing of ${levels[0]!.labels.length} vertices after ${levels.length - 1} coarsening levels.`,
        6,
        finalStates,
        {
            level: 0,
            levels: levels.length,
            vertices: levels[0]!.labels.length,
            edges: levels[0]!.edges.length,
            positions: levels[0]!.labels.map((label) => {
                const p = finalPos.get(label) as Point;
                return `${label}:${p.x.toFixed(2)},${p.y.toFixed(2)}`;
            }),
        },
    );
}

const module: AlgorithmModule = {
    id: "fm3-multilevel-layout",
    name: "FM3 Multilevel Layout",
    category: "graph",
    complexity: { time: "O(iterations · V^2)", space: "O(V + E)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "point",
    run,
    pseudocode: [
        "build the finest level from the input graph",
        "while a level has more than three vertices:",
        "  take a maximal independent set of solar vertices and merge the rest into neighbors",
        "lay out the coarsest level with a few force iterations",
        "for each finer level: place children at their parent's position",
        "  refine the positions with a few force iterations",
        "done: return the refined coordinates of the finest level",
    ],
    education: {
        intuition:
            "A force layout on a huge graph gets trapped in local detail before it sees the overall shape. FM3 first merges vertices into clusters, keeping only a maximal independent set, so the smallest graph is tiny and cheap to lay out well. Then it expands one level at a time: each cluster's children start where the cluster was, and a short refinement fixes the local arrangement without destroying the global shape.",
        invariants: [
            "Every vertex of a finer level maps to exactly one vertex of the next coarser level.",
            "Solar vertices map to themselves and every other vertex maps to an adjacent solar vertex.",
            "Edge weights on a coarse level sum the weights of the fine edges they represent.",
        ],
        correctness:
            "The maximal independent set is dominating, so every non-solar vertex has a solar neighbor to merge into; this makes each coarsening step well defined and the mapping a partition. Refinement only lowers the local force energy around the inherited positions, and because each prolongation starts from a good global layout, the multilevel result is a local minimum of the same force model as a flat layout, reached with far fewer expensive finest-level iterations.",
        complexityRationale:
            "Coarsening halves the vertex count in practice, so there are O(log V) levels. Refinement on a level with n vertices costs O(iterations · n^2), and the sum over levels is dominated by the finest level. Storing all levels, mappings, and positions takes O(V + E) per level, that is O((V + E) log V) overall, or O(V + E) for the current level.",
        uses: [
            "Drawing large social and biological networks",
            "Visualizing software call graphs and module dependencies",
            "Producing initial embeddings for spectral or constrained layouts",
        ],
        references: [
            "Hachul and Junger, Drawing Large Graphs with a Potential-Field-Based Multilevel Algorithm, 2004",
            "Walshaw, A Multilevel Algorithm for Force-Directed Graph Drawing, 2003",
            "Fruchterman and Reingold, Graph Drawing by Force-Directed Placement, 1991",
        ],
        workedExample:
            "A 4 by 4 grid has 16 vertices. The first coarsening picks about 8 solar vertices and merges the other 8 into them, the next level has about 4, then 2, which is laid out as a single edge. Expanding back, each pair of children is placed around its parent and refined, and the final drawing spreads the grid while keeping neighboring cells close.",
    },
};

export default module;
