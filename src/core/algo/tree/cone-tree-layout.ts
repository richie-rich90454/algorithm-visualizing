/**
 * cone-tree-layout.ts - Cone Tree Layout
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A cone tree draws a hierarchy in three dimensions: every node is the apex of
 * a cone, and its children sit on the rim of the cone's base circle, spread
 * over the angular sector the node owns. Each child then becomes the apex of
 * its own cone, one level lower. The sectors are divided in proportion to the
 * number of leaves below each child, so crowded subtrees get more room. The
 * three-dimensional points are flattened to the screen with an oblique
 * projection that adds a fraction of the depth to the vertical coordinate,
 * which is what makes the drawing read as a cone rather than a flat fan.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) - one post-order pass and one breadth-first pass
 *   Space: O(n) for positions, sectors, and leaf counts
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The node being processed is YELLOW (comparing).
 *   - Placed nodes are GREEN (sorted).
 *   - Edges of the active node are BLUE (active).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every edge has the same 3D length, sqrt(RING^2 + DROP^2).
 *   - Child sectors partition the parent sector exactly.
 *   - Depth increases by one along every edge.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualFrame } from "@/types";

interface ConeInput {
    parentMap?: Record<string, string | null>;
    ids?: string[];
}

const DEFAULT_PARENT: Record<string, string | null> = {
    B: "A",
    C: "A",
    D: "B",
    E: "B",
    F: "C",
    G: "C",
};
const DEFAULT_IDS = ["A", "B", "C", "D", "E", "F", "G"];
const RING = 70;
const DROP = 50;
const TILT = 0.4;
const TAU = Math.PI * 2;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ConeInput | null) ?? {};
    const parentMap = new Map<string, string | null>(
        Object.entries(task.parentMap ?? DEFAULT_PARENT),
    );
    const ids = [...new Set(task.ids ?? DEFAULT_IDS)];
    for (const [child, parent] of parentMap) {
        if (!ids.includes(child)) {
            ids.push(child);
        }
        if (parent !== null && !ids.includes(parent)) {
            ids.push(parent);
        }
    }

    const children = new Map<string, string[]>(ids.map((id) => [id, []]));
    for (const id of ids) {
        const parent = parentMap.get(id) ?? null;
        if (parent !== null && children.has(parent)) {
            children.get(parent)?.push(id);
        }
    }
    const root =
        ids.find((id) => {
            const parent = parentMap.get(id) ?? null;
            return parent === null || !ids.includes(parent);
        }) ?? ids[0];

    const inside = new Set<string>();
    const leafCount = new Map<string, number>();
    const sector = new Map<string, [number, number]>();
    const angleOf = new Map<string, number>();
    const pos = new Map<string, { x: number; y: number; z: number; depth: number }>();
    const placed = new Set<string>();

    let step = 0;
    const emit = (
        description: string,
        codeLineNumber: number,
        active: string | null,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities = ids.map((id) => {
            const p = pos.get(id);
            let state: EntityState = placed.has(id) ? "sorted" : "unvisited";
            if (id === active) {
                state = "comparing";
            } else if (inside.has(id) && !placed.has(id)) {
                state = "highlight";
            }
            return {
                id: `node-${id}`,
                type: "node" as const,
                label: id,
                value: id,
                state,
                x: p ? p.x : 0,
                y: p ? p.y + p.z * TILT : 0,
                width: 0,
                height: 0,
                metadata: {
                    parentId:
                        (parentMap.get(id) ?? null) === null ? "root" : `node-${parentMap.get(id)}`,
                    depth: p?.depth ?? 0,
                    leafCount: leafCount.get(id) ?? 0,
                    angle: angleOf.get(id) ?? 0,
                    x3: p?.x ?? 0,
                    y3: p?.y ?? 0,
                    z3: p?.z ?? 0,
                },
            };
        });
        const edges: VisualEdge[] = [];
        for (const id of ids) {
            const parent = parentMap.get(id);
            if (parent) {
                edges.push({
                    id: `edge-${parent}-${id}`,
                    sourceId: `node-${parent}`,
                    targetId: `node-${id}`,
                    label: "",
                    state: active === parent || active === id ? "active" : "idle",
                    directed: false,
                });
            }
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "point",
            meta: { vertices: ids.length, placed: placed.size, ...meta },
        };
        step += 1;
        return frame;
    };

    yield emit(`Read ${ids.length} nodes of the hierarchy.`, 0, root, { root });

    const post: string[] = [];
    const seen = new Set<string>();
    const visit = (u: string): void => {
        if (seen.has(u)) {
            return;
        }
        seen.add(u);
        for (const child of children.get(u) ?? []) {
            visit(child);
        }
        post.push(u);
    };
    visit(root);
    for (const id of ids) {
        visit(id);
    }

    for (const u of post) {
        const kids = children.get(u) ?? [];
        const count =
            kids.length === 0
                ? 1
                : kids.reduce((sum, child) => sum + (leafCount.get(child) ?? 1), 0);
        leafCount.set(u, count);
        yield emit(`Subtree of ${u} contains ${count} leaf/leaves.`, 1, u, {
            vertex: u,
            leafCount: count,
        });
    }

    sector.set(root, [0, TAU]);
    angleOf.set(root, 0);
    pos.set(root, { x: 0, y: 0, z: 0, depth: 0 });
    placed.add(root);
    yield emit(
        `Place the root ${root} at the origin and give it the full circle [0, 2pi).`,
        2,
        root,
        {
            vertex: root,
            spanStart: 0,
            spanEnd: TAU,
        },
    );

    const queue: string[] = [root];
    for (let head = 0; head < queue.length; head += 1) {
        const u = queue[head] as string;
        const [start, end] = sector.get(u) ?? [0, TAU];
        const kids = children.get(u) ?? [];
        const total = kids.reduce((sum, child) => sum + (leafCount.get(child) ?? 1), 0);
        const base = pos.get(u) ?? { x: 0, y: 0, z: 0, depth: 0 };
        let cursor = start;
        yield emit(
            kids.length === 0
                ? `${u} is a leaf; its sector stays whole.`
                : `Split the sector of ${u} among ${kids.length} child/children by leaf count.`,
            2,
            u,
            { vertex: u, spanStart: start, spanEnd: end, children: kids.length },
        );
        for (const child of kids) {
            if (placed.has(child)) {
                // Cyclic or shared parent links would otherwise loop forever.
                continue;
            }
            const share = total > 0 ? ((end - start) * (leafCount.get(child) ?? 1)) / total : 0;
            const angle = cursor + share / 2;
            sector.set(child, [cursor, cursor + share]);
            angleOf.set(child, angle);
            inside.add(child);
            cursor += share;

            const x = base.x + RING * Math.cos(angle);
            const z = base.z + RING * Math.sin(angle);
            const y = base.y + DROP;
            yield emit(
                `Place ${child} on the cone rim around ${u} at angle ${angle.toFixed(3)}: x ${x.toFixed(2)}, z ${z.toFixed(2)}.`,
                3,
                child,
                {
                    vertex: child,
                    parent: u,
                    angle,
                    x: Number(x.toFixed(3)),
                    z: Number(z.toFixed(3)),
                },
            );
            yield emit(
                `Drop one level: depth ${base.depth + 1}, so y = ${y.toFixed(2)}.`,
                4,
                child,
                { vertex: child, depth: base.depth + 1, y3: y },
            );
            pos.set(child, { x, y, z, depth: base.depth + 1 });
            placed.add(child);
            queue.push(child);
            const screenY = y + z * TILT;
            yield emit(
                `Project obliquely: screen x ${x.toFixed(2)}, screen y ${screenY.toFixed(2)}.`,
                5,
                child,
                {
                    vertex: child,
                    screenX: Number(x.toFixed(3)),
                    screenY: Number(screenY.toFixed(3)),
                },
            );
        }
        inside.delete(u);
        yield emit(`Recurse into the ${kids.length} child/children of ${u}.`, 2, u, {
            vertex: u,
            children: kids.length,
        });
    }

    yield emit(`Done: a cone drawing of ${ids.length} node(s).`, 6, null);
}

const module: AlgorithmModule = {
    id: "cone-tree-layout",
    name: "Cone Tree Layout",
    category: "tree",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { parentMap: DEFAULT_PARENT, ids: DEFAULT_IDS },
    visualType: "point",
    run,
    pseudocode: [
        "start with the root at the origin and the full circle",
        "compute the leaf count of every subtree",
        "split a node's sector among its children by leaf count and recurse",
        "place each child on a circle of radius R below the parent",
        "add the depth offset to the vertical coordinate",
        "project the 3D point onto the screen",
        "done: a cone drawing of the tree",
    ],
    education: {
        intuition:
            "Imagine looking down on a stack of cones. The root sits at the top, its children are spread around the rim of its base, and each child carries its own smaller cone below that rim. Dividing the rim by leaf count gives big subtrees big arcs, so nothing is squeezed. The oblique projection keeps the horizontal spread while adding part of the depth to the vertical axis, which is what makes the result look three-dimensional on a flat canvas.",
        invariants: [
            "The sectors of sibling subtrees are disjoint and cover the parent sector.",
            "Every child is one drop below and one ring away from its parent.",
            "A node's depth equals the number of edges on the path from the root.",
        ],
        correctness:
            "By induction on depth, the root receives the full circle. For a node with sector S and children with leaf counts c_i, the child sectors are sub-intervals of S proportional to c_i / sum(c), so they partition S without overlap. Each child is placed at the midpoint of its interval at the fixed ring radius and fixed drop, so its coordinates are well-defined, and the induction continues on its subtree. Every node is reached once because the queue starts at the root and enqueues each child exactly once.",
        complexityRationale:
            "The post-order pass touches each node once to sum leaf counts, and the breadth-first pass touches each node and each edge once. The maps for sectors, angles, and positions hold O(n) entries, so both time and space are linear.",
        uses: [
            "Showing deep file systems or taxonomies in a compact 3D form",
            "Teaching depth cues and oblique projection in information visualization",
            "Laying out call graphs or package hierarchies on limited screens",
        ],
        references: [
            "G. G. Robertson, J. D. Mackinlay, and S. K. Card, Cone Trees: animated 3D visualizations of hierarchical information, CHI 1991",
            "G. Di Battista, P. Eades, R. Tamassia, and I. G. Tollis, Graph Drawing: Algorithms for the Visualization of Graphs, Prentice Hall, 1999",
            "I. Herman, G. Melancon, and M. S. Marshall, Graph visualization and navigation in information visualization: a survey, IEEE Transactions on Visualization and Computer Graphics 6 (2000)",
        ],
        workedExample:
            "Root A has children B with two leaves and C with two leaves. A's circle [0, 2pi) splits into B: [0, pi) and C: [pi, 2pi). B is placed at angle pi/2, at x = 70 cos(pi/2) = 0, z = 70, y = 50, so its screen position is (0, 50 + 28) = (0, 78). C is placed at angle 3pi/2: x = 0, z = -70, y = 50, screen (0, 50 - 28) = (0, 22). The two subtrees hang below A in opposite depth directions.",
    },
};

export default module;
