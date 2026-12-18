/**
 * hyperbolic-tree-layout.ts - Hyperbolic Tree Layout
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A hyperbolic tree drawing places the hierarchy in the hyperbolic plane and
 * then projects it onto the Poincaré disk. Hyperbolic space grows exponentially
 * with radius, so deep subtrees keep a useful amount of room while the whole
 * tree stays inside a bounded circle. Each subtree owns an angular wedge
 * proportional to its leaf count, and a node sits at hyperbolic distance
 * depth · d from the root with the angle of its wedge midpoint. The projection
 * maps hyperbolic distance h to Euclidean radius tanh(h / 2), which is why the
 * outer levels crowd together near the boundary.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) - one post-order pass for leaf counts, one breadth-first pass
 *   Space: O(n) for child lists, wedges, depths, and coordinates
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The node being placed is YELLOW (comparing).
 *   - Nodes already projected are GREEN (sorted).
 *   - Parent-child edges of the active node are BLUE (active).
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { breakParentCycles, makeTreeEdges, makeTreeNodes } from "./tree-util";

interface LayoutInput {
    parentMap?: Record<string, string | null>;
    ids?: string[];
}

const TAU = Math.PI * 2;
const H_STEP = 1.1;
const DISK = 260;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as LayoutInput | null) ?? {};
    const parentMap = new Map<string, string | null>(
        Object.entries(
            task.parentMap ?? {
                B: "A",
                C: "A",
                D: "B",
                E: "B",
                F: "C",
                G: "C",
                H: "G",
            },
        ),
    );
    breakParentCycles(parentMap);
    const rawIds = task.ids ?? ["A", "B", "C", "D", "E", "F", "G", "H"];
    const ids = [...new Set(rawIds.filter((id): id is string => typeof id === "string"))];
    for (const [child, parent] of parentMap) {
        if (!ids.includes(child)) ids.push(child);
        if (parent !== null && !ids.includes(parent)) ids.push(parent);
    }

    const nodes = makeTreeNodes(parentMap, ids);
    const edges = makeTreeEdges(parentMap, ids);
    const children = new Map<string, string[]>(ids.map((id) => [id, []]));
    for (const id of ids) {
        const parent = parentMap.get(id) ?? null;
        if (parent !== null && children.has(parent)) children.get(parent)?.push(id);
    }
    const root =
        ids.find((id) => {
            const parent = parentMap.get(id) ?? null;
            return parent === null || !ids.includes(parent);
        }) ?? ids[0];

    const depth = new Map<string, number>();
    const span = new Map<string, [number, number]>();
    const leafCount = new Map<string, number>();
    const position = new Map<
        string,
        { angle: number; radius: number; x: number; y: number; hyperbolic: number }
    >();
    const placed = new Set<string>();
    let stepNumber = 0;

    const buildNodes = (active: string | null): VisualFrame["entities"] =>
        nodes.map((node) => {
            const label = node.label;
            let state: EntityState = placed.has(label) ? "sorted" : "unvisited";
            if (label === active) state = "comparing";
            const pos = position.get(label);
            return pos ? { ...node, state, x: pos.x, y: pos.y } : { ...node, state };
        });

    const buildEdges = (active: string | null): VisualFrame["edges"] =>
        edges.map((edge) => {
            const source = edge.sourceId.replace("node-", "");
            const target = edge.targetId.replace("node-", "");
            const touches = active !== null && (source === active || target === active);
            return {
                ...edge,
                state: touches
                    ? "active"
                    : placed.has(source) && placed.has(target)
                      ? "path"
                      : "idle",
            };
        });

    const snap = (
        description: string,
        line: number,
        active: string | null,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: stepNumber++,
        entities: buildNodes(active),
        edges: buildEdges(active),
        description,
        codeLineNumber: line,
        layout: "point",
        meta: {
            vertices: ids.length,
            placed: placed.size,
            root: root ?? "",
            diskRadius: DISK,
            ...extra,
        },
    });

    if (!root) {
        yield snap("Empty tree: there is nothing to lay out.", 0, null);
        return;
    }

    yield snap(`Root the tree at ${root} and read its child lists.`, 0, root);

    const post: string[] = [];
    const visited = new Set<string>();
    const visit = (u: string): void => {
        if (visited.has(u)) return;
        visited.add(u);
        for (const child of children.get(u) ?? []) visit(child);
        post.push(u);
    };
    visit(root);
    for (const id of ids) visit(id);

    for (const u of post) {
        const kids = children.get(u) ?? [];
        const count =
            kids.length === 0
                ? 1
                : kids.reduce((sum, child) => sum + (leafCount.get(child) ?? 1), 0);
        leafCount.set(u, count);
        yield snap(`Subtree ${u} owns ${count} leaf/leaves of angular space.`, 1, u, {
            vertex: u,
            leafCount: count,
        });
    }

    span.set(root, [0, TAU]);
    depth.set(root, 0);
    yield snap(`Give the root ${root} the full angle [0, 2π).`, 2, root, {
        spanStart: 0,
        spanEnd: TAU,
    });

    const queue: string[] = [root];
    for (let head = 0; head < queue.length; head += 1) {
        const u = queue[head] as string;
        const [start, end] = span.get(u) ?? [0, TAU];
        const kids = children.get(u) ?? [];
        const total = kids.reduce((sum, child) => sum + (leafCount.get(child) ?? 1), 0);
        let cursor = start;
        const childSpans: string[] = [];
        for (const child of kids) {
            const share = total > 0 ? ((end - start) * (leafCount.get(child) ?? 1)) / total : 0;
            span.set(child, [cursor, cursor + share]);
            depth.set(child, (depth.get(u) ?? 0) + 1);
            childSpans.push(`${child}:${cursor.toFixed(3)}-${(cursor + share).toFixed(3)}`);
            cursor += share;
            queue.push(child);
        }
        yield snap(
            kids.length === 0
                ? `${u} is a leaf; its wedge is [${start.toFixed(3)}, ${end.toFixed(3)}).`
                : `Split the wedge of ${u} among ${kids.length} child/children by leaf count.`,
            3,
            u,
            {
                vertex: u,
                spanStart: start,
                spanEnd: end,
                childrenSpans: childSpans.join(";"),
            },
        );

        const d = (depth.get(u) ?? 0) * H_STEP;
        yield snap(
            `Hyperbolic distance of ${u} is depth ${depth.get(u) ?? 0} × ${H_STEP} = ${d.toFixed(3)}.`,
            4,
            u,
            {
                vertex: u,
                depth: depth.get(u) ?? 0,
                hyperbolicDistance: Number(d.toFixed(3)),
            },
        );

        const angle = (start + end) / 2;
        const radius = Math.tanh(d / 2) * DISK;
        const x = radius * Math.cos(angle);
        const y = radius * Math.sin(angle);
        position.set(u, { angle, radius, x, y, hyperbolic: d });
        placed.add(u);
        yield snap(
            `Project ${u}: radius tanh(${d.toFixed(3)} / 2) × ${DISK} = ${radius.toFixed(2)} at angle ${angle.toFixed(3)}.`,
            5,
            u,
            {
                vertex: u,
                angle: Number(angle.toFixed(3)),
                radius: Number(radius.toFixed(3)),
                x: Number(x.toFixed(3)),
                y: Number(y.toFixed(3)),
            },
        );
    }

    yield snap(`Every subtree owns a disjoint wedge inside the disk of radius ${DISK}.`, 6, null, {
        placed: placed.size,
    });
}

const module: AlgorithmModule = {
    id: "hyperbolic-tree-layout",
    name: "Hyperbolic Tree Layout",
    category: "tree",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: {
        parentMap: { B: "A", C: "A", D: "B", E: "B", F: "C", G: "C", H: "G" },
        ids: ["A", "B", "C", "D", "E", "F", "G", "H"],
    },
    visualType: "point",
    run,
    pseudocode: [
        "root the tree and list the children of every node",
        "count the leaves below every node in post-order",
        "give the root the full angular range from 0 to 2π",
        "split a parent's range among children in proportion to leaf counts",
        "set the hyperbolic distance of a node to depth · d",
        "project to the Poincaré disk: radius tanh(distance / 2), angle at the wedge midpoint",
        "done: every subtree owns a disjoint wedge inside the unit disk",
    ],
    education: {
        intuition:
            "A tree drawn in the plane either wastes space or runs out of room at the edges. The hyperbolic plane has exponentially more circumference at every radius, exactly matching the way a tree grows, so laying the tree out hyperbolically uses space evenly. The Poincaré disk then squeezes the infinite plane into a finite circle, keeping the root readable at the center while distant leaves pile up near the rim.",
        invariants: [
            "Child wedges are disjoint and together exactly fill their parent's wedge.",
            "The Euclidean radius tanh(h / 2) is strictly less than one for every finite hyperbolic distance h.",
            "Every node's depth is one more than its parent's depth, so hyperbolic distance increases away from the root.",
        ],
        correctness:
            "Leaf counts are positive, so each split gives every child a positive share of the parent wedge, and the shares sum to the parent's range. By induction on depth, every subtree occupies exactly its assigned wedge and distinct subtrees occupy disjoint wedges. The Poincaré projection is a bijection from the hyperbolic plane to the open unit disk that preserves angles, so the angular layout remains valid after projection and the drawing is a faithful planar embedding of the tree.",
        complexityRationale:
            "Each node is visited once in the post-order pass and once in the breadth-first pass, and every child is handled once when its parent is split, so time is O(n). The child lists, wedge bounds, depths, leaf counts, and coordinates each hold one entry per node, for O(n) space.",
        uses: [
            "Focus-plus-context browsing of large file systems and taxonomies",
            "Interactive exploration of big ontologies inside a bounded viewport",
            "Teaching the Poincaré disk model of hyperbolic geometry",
        ],
        references: [
            "Lamping and Rao, The Hyperbolic Browser: A Focus + Context Technique, 1995",
            "Munzner, Exploring Large Graphs in 3D Hyperbolic Space, 1998",
            "Anderson, Hyperbolic Geometry, Chapter 5",
        ],
        workedExample:
            "For the path root → child → grandchild with d = one step per level, the depths are 0, 1, 2. Their hyperbolic distances are 0, 1, 2, so the radii are 0, tanh(0.5)·260 ≈ 123.7, and tanh(1)·260 ≈ 197.5. The grandchild sits closer to the rim than the child, but the gap between them is smaller than the gap between the root and the child.",
    },
};

export default module;
