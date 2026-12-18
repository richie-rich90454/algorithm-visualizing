/**
 * hv-tree-drawing.ts - Alternating Horizontal/Vertical Tree Drawing
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An HV drawing is a classic recursive tree layout. Every leaf is a unit box.
 * At an even depth the children of a node are packed side by side
 * horizontally and the parent is centered above them; at an odd depth the
 * children are stacked vertically and the parent sits to their left. Because
 * each subtree is laid out inside its own bounding box before the parent packs
 * the boxes, sibling subtrees never overlap.
 *
 * The result is a compact orthogonal drawing that uses both axes, unlike a
 * tidy tree (which grows only downward) or an icicle plot (which maps depth to
 * one axis).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) with the simple subtree shift, O(n) with offset pointers
 *   Space: O(n) for children, positions, and the recursion stack
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The node being laid out is YELLOW (comparing).
 *   - Finished subtrees are GREEN (sorted).
 *   - Parent-child edges are BLUE (active) while the parent is processed.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { breakParentCycles, makeTreeEdges, makeTreeNodes } from "./tree-util";

interface Task {
    parentMap?: unknown;
    ids?: unknown;
}

const UNIT = 40;

interface Box {
    x: number;
    y: number;
    w: number;
    h: number;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const rawParent =
        task.parentMap && typeof task.parentMap === "object"
            ? (task.parentMap as Record<string, string | null>)
            : { B: "A", C: "A", D: "B", E: "B", F: "C" };
    const parentMap = new Map<string, string | null>(
        Object.entries(rawParent).filter(
            ([child, parent]) =>
                typeof child === "string" && (parent === null || typeof parent === "string"),
        ),
    );
    breakParentCycles(parentMap);
    const rawIds = Array.isArray(task.ids)
        ? task.ids.filter((id): id is string => typeof id === "string")
        : ["A", "B", "C", "D", "E", "F"];
    const ids = [...new Set(rawIds)];
    for (const [child, parent] of parentMap) {
        if (!ids.includes(child)) ids.push(child);
        if (parent !== null && !ids.includes(parent)) ids.push(parent);
    }

    const nodes = makeTreeNodes(parentMap, ids);
    const edges = makeTreeEdges(parentMap, ids);
    const children = new Map<string, string[]>(ids.map((id) => [id, []]));
    for (const id of ids) {
        const parent = parentMap.get(id) ?? null;
        if (parent !== null && children.has(parent)) {
            children.get(parent)?.push(id);
        }
    }
    for (const kids of children.values()) {
        kids.sort();
    }
    const roots = ids.filter((id) => {
        const parent = parentMap.get(id) ?? null;
        return parent === null || !ids.includes(parent);
    });
    const root = roots[0] ?? ids[0] ?? "";

    const position = new Map<string, Box>();
    const subtree = new Map<string, Box>();
    const depth = new Map<string, number>();
    const finished = new Set<string>();
    const visiting = new Set<string>();
    let step = 0;

    const shift = (u: string, dx: number, dy: number): void => {
        const box = position.get(u);
        if (box) {
            position.set(u, { ...box, x: box.x + dx, y: box.y + dy });
        }
        const sub = subtree.get(u);
        if (sub) {
            subtree.set(u, { ...sub, x: sub.x + dx, y: sub.y + dy });
        }
        for (const child of children.get(u) ?? []) {
            shift(child, dx, dy);
        }
    };

    const snap = (
        active: string | null,
        line: number,
        description: string,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const dx = Math.min(...[...position.values()].map((box) => box.x), 0);
        const dy = Math.min(...[...position.values()].map((box) => box.y), 0);
        const normalize = (box: Box | undefined): Box =>
            box
                ? {
                      ...box,
                      x: (box.x - dx) * UNIT,
                      y: (box.y - dy) * UNIT,
                      w: box.w * UNIT,
                      h: box.h * UNIT,
                  }
                : { x: 0, y: 0, w: 0, h: 0 };
        const current = position.get(active ?? "");
        const normalized = normalize(current);
        const subBox = normalize(subtree.get(active ?? ""));
        return {
            stepNumber: step++,
            entities: nodes.map((node) => {
                const id = node.label;
                const box = normalize(position.get(id));
                let state: EntityState = finished.has(id) ? "sorted" : "unvisited";
                if (id === active) {
                    state = "comparing";
                }
                return {
                    ...node,
                    x: box.x + box.w / 2,
                    y: box.y + box.h / 2,
                    width: Math.max(box.w, UNIT),
                    height: Math.max(box.h, UNIT),
                    state,
                };
            }),
            edges: edges.map((edge) => {
                const source = edge.sourceId.replace("node-", "");
                const target = edge.targetId.replace("node-", "");
                const touches = active !== null && (source === active || target === active);
                return {
                    ...edge,
                    state: touches
                        ? "active"
                        : finished.has(source) && finished.has(target)
                          ? "path"
                          : "idle",
                };
            }),
            description,
            codeLineNumber: line,
            layout: "point",
            meta: {
                root,
                vertex: active ?? "",
                depth: depth.get(active ?? "") ?? 0,
                x: Number(normalized.x.toFixed(3)),
                y: Number(normalized.y.toFixed(3)),
                w: Number(normalized.w.toFixed(3)),
                h: Number(normalized.h.toFixed(3)),
                subX: Number(subBox.x.toFixed(3)),
                subY: Number(subBox.y.toFixed(3)),
                subW: Number(subBox.w.toFixed(3)),
                subH: Number(subBox.h.toFixed(3)),
                ...extra,
            },
        };
    };

    const frames: VisualFrame[] = [];
    frames.push(snap(null, 0, `Read a rooted tree on ${ids.length} node(s) with root ${root}.`));

    const layout = (u: string, d: number): Box => {
        if (finished.has(u)) {
            return subtree.get(u) ?? { x: 0, y: 0, w: 1, h: 1 };
        }
        if (visiting.has(u)) {
            return { x: 0, y: 0, w: 1, h: 1 };
        }
        visiting.add(u);
        depth.set(u, d);
        const kids = children.get(u) ?? [];
        if (kids.length === 0) {
            const box: Box = { x: 0, y: 0, w: 1, h: 1 };
            position.set(u, box);
            subtree.set(u, box);
            finished.add(u);
            visiting.delete(u);
            frames.push(snap(u, 1, `Leaf ${u} becomes a unit box at depth ${d}.`));
            return box;
        }

        const boxes = kids.map((child) => layout(child, d + 1));
        const horizontal = d % 2 === 0;
        let cursor = 0;
        if (horizontal) {
            const gap = 0.5;
            kids.forEach((child, i) => {
                const b = boxes[i] as Box;
                shift(child, cursor - b.x, -b.y);
                cursor += b.w + gap;
            });
            cursor -= gap;
            const maxH = Math.max(...boxes.map((box) => box.h));
            frames.push(
                snap(
                    u,
                    2,
                    `Depth ${d} is horizontal: pack the ${kids.length} child box(es) left to right and center ${u} above them.`,
                ),
            );
            position.set(u, { x: cursor / 2 - 0.5, y: -1, w: 1, h: 1 });
            const box: Box = { x: 0, y: -1, w: cursor, h: maxH + 1 };
            subtree.set(u, box);
            finished.add(u);
            visiting.delete(u);
            frames.push(snap(u, 4, `Subtree of ${u} occupies ${box.w} by ${box.h} units.`));
            return box;
        }

        const gap = 0.5;
        kids.forEach((child, i) => {
            const b = boxes[i] as Box;
            shift(child, -b.x, cursor - b.y);
            cursor += b.h + gap;
        });
        cursor -= gap;
        const maxW = Math.max(...boxes.map((box) => box.w));
        frames.push(
            snap(
                u,
                3,
                `Depth ${d} is vertical: stack the ${kids.length} child box(es) top to bottom and place ${u} to their left.`,
            ),
        );
        position.set(u, { x: -1, y: cursor / 2 - 0.5, w: 1, h: 1 });
        const box: Box = { x: -1, y: 0, w: maxW + 1, h: cursor };
        subtree.set(u, box);
        finished.add(u);
        frames.push(snap(u, 4, `Subtree of ${u} occupies ${box.w} by ${box.h} units.`));
        return box;
    };

    let forestCursor = 0;
    const placeRoot = (id: string): void => {
        const box = layout(id, 0);
        if (forestCursor > 0) {
            shift(id, forestCursor, 0);
        }
        forestCursor += box.w + 1;
    };
    if (root.length > 0) {
        placeRoot(root);
    }
    for (const id of ids) {
        if (!finished.has(id)) {
            placeRoot(id);
        }
    }

    const dx = Math.min(...[...position.values()].map((box) => box.x), 0);
    const dy = Math.min(...[...position.values()].map((box) => box.y), 0);
    const finalPositions: Record<string, string> = {};
    for (const [id, box] of position) {
        finalPositions[id] =
            `${((box.x - dx) * UNIT).toFixed(3)},${((box.y - dy) * UNIT).toFixed(3)}`;
    }
    frames.push({
        stepNumber: step++,
        entities: nodes.map((node) => {
            const id = node.label;
            const box = position.get(id) ?? { x: 0, y: 0, w: 1, h: 1 };
            return {
                ...node,
                x: (box.x - dx) * UNIT + UNIT / 2,
                y: (box.y - dy) * UNIT + UNIT / 2,
                width: UNIT,
                height: UNIT,
                state: "sorted" as EntityState,
            };
        }),
        edges: edges.map((edge) => ({ ...edge, state: "path" as EntityState })),
        description: `Done: an alternating HV drawing of ${ids.length} node(s).`,
        codeLineNumber: 5,
        layout: "point",
        meta: { root, positions: finalPositions },
    });

    for (const frame of frames) {
        yield frame;
    }
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Give every leaf a small square. A parent then glues its children's squares into a row and puts itself at the middle of that row, and the next level glues the resulting blocks into a column. Alternating between rows and columns keeps the drawing compact and guarantees that different subtrees occupy disjoint rectangles.",
        invariants: [
            "Every leaf occupies a unit box.",
            "Sibling subtree boxes are disjoint and ordered along the packing axis.",
            "A parent box is adjacent to the packed children and lies on the perpendicular axis.",
        ],
        correctness:
            "Induct on subtree height. A leaf is a single unit box, which is trivially non-overlapping. For an internal node, each child subtree is laid out in its own bounding box by induction. Packing those boxes along one axis with a positive gap makes them pairwise disjoint, and the parent is placed outside the packed block on the other axis, so it cannot overlap any descendant. The union is again a bounding box. Hence the whole drawing is planar in the weak sense that no two node boxes overlap, and the recursion places every node exactly once.",
        complexityRationale:
            "Each node is visited once to compute its box. Shifting a child subtree touches all of its descendants, so a naive implementation can cost O(n^2) on a path-shaped tree; keeping an offset per subtree would make it O(n). The children lists and position maps hold one entry per node.",
        uses: [
            "Compact orthogonal drawings of syntax and expression trees",
            "Visualizing hierarchical data where both axes should carry structure",
            "A baseline against which tidy tree and radial layouts are compared",
            "Teaching recursive bounding-box composition in graph drawing",
        ],
        references: [
            "G. Di Battista, P. Eades, R. Tamassia, and I. G. Tollis, Graph Drawing: Algorithms for the Visualization of Graphs, 1999",
            "P. Eades, T. Lin, and X. Lin, Minimum size h-v drawings, 1992",
            "M. D. Hutton and A. Lubiw, Optimal h-v drawings of complete binary trees, 1996",
        ],
        workedExample:
            "Root A at depth 0 has children B and C. B is a leaf and C has two leaves D and E. At depth 2, C packs D and E horizontally into a block of width 2.5 and centers itself above it. Back at depth 0, A packs B (width 1) and C (width 2.5) horizontally, then sits above the middle of the combined 4-unit block.",
    },
    id: "hv-tree-drawing",
    name: "HV Tree Drawing",
    category: "tree",
    complexity: { time: "O(n^2)", space: "O(n)" },
    defaultInput: {
        parentMap: { B: "A", C: "A", D: "C", E: "C" },
        ids: ["A", "B", "C", "D", "E"],
    },
    visualType: "point",
    run,
    pseudocode: [
        "read the rooted tree as a parent map and ids",
        "lay out each leaf as a unit box",
        "at even depth, pack children left to right and center the parent above",
        "at odd depth, stack children top to bottom and place the parent left",
        "compute the bounding box of each finished subtree",
        "done: a non-overlapping alternating HV drawing",
    ],
};

export default module;
