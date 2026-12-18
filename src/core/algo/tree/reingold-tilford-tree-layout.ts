/**
 * reingold-tilford-tree-layout.ts – Tidy Tree Layout
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A tidy drawing of a rooted tree gives every node a horizontal position such
 * that subtrees never overlap yet sit as close together as their shapes allow.
 * The Reingold-Tilford idea is to lay out each subtree independently, describe
 * it by its left and right contours, and then slide a new sibling subtree right
 * just far enough that its left contour clears the combined right contour of the
 * subtrees already placed. A parent is centered over its first and last child.
 *
 * This implementation uses the classic contour formulation, which is quadratic
 * in the worst case but very easy to read and more than fast enough for the
 * small trees shown here.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n²) worst case – each shift walks a whole subtree
 *   Space: O(n) for children, offsets, and contours
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The subtree being laid out is YELLOW (comparing).
 *   - A subtree that has just been shifted is BLUE (active).
 *   - Nodes with a final offset are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Sibling subtrees are separated at every shared depth.
 *   - A parent sits halfway between its first and last child.
 *   - The drawing is compact: subtrees may interleave where their contours do
 *     not collide.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { breakParentCycles, makeTreeEdges, makeTreeNodes } from "./tree-util";

interface LayoutInput {
    parentMap?: Record<string, string | null>;
    ids?: string[];
}

interface Contour {
    left: number[];
    right: number[];
}

const SEP = 1;
const LEVEL = 62;
const SPACING = 1;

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
            },
        ),
    );
    breakParentCycles(parentMap);
    const ids = [...(task.ids ?? ["A", "B", "C", "D", "E", "F"])];
    for (const [child, parent] of parentMap) {
        if (!ids.includes(child)) {
            ids.push(child);
        }
        if (parent !== null && !ids.includes(parent)) {
            ids.push(parent);
        }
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
    const root =
        ids.find((id) => {
            const parent = parentMap.get(id) ?? null;
            return parent === null || !ids.includes(parent);
        }) ?? ids[0];

    const depth = new Map<string, number>();
    if (root) {
        depth.set(root, 0);
        const queue: string[] = [root];
        for (let i = 0; i < queue.length; i += 1) {
            const u = queue[i] as string;
            for (const child of children.get(u) ?? []) {
                depth.set(child, (depth.get(u) ?? 0) + 1);
                queue.push(child);
            }
        }
    }

    const pos = new Map<string, number>();
    const subtree = (u: string): string[] => {
        const result: string[] = [];
        const stack = [u];
        while (stack.length > 0) {
            const v = stack.pop() as string;
            result.push(v);
            for (const child of children.get(v) ?? []) {
                stack.push(child);
            }
        }
        return result;
    };
    const shiftSubtree = (u: string, delta: number): void => {
        // Offsets are stored relative to the parent, so moving a whole subtree
        // only changes the offset of its root; descendants keep their local
        // offsets and inherit the move through the root path.
        pos.set(u, (pos.get(u) ?? 0) + delta);
    };

    let step = 0;
    const snap = (
        focus: string,
        description: string,
        line: number,
        active: string | null,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const members = new Set(subtree(focus));
        const relative = new Map<string, number>();
        const walk = (v: string, acc: number): void => {
            relative.set(v, acc);
            for (const child of children.get(v) ?? []) {
                walk(child, acc + (pos.get(child) ?? 0));
            }
        };
        walk(focus, 0);

        const entities = nodes
            .filter((node) => members.has(node.label))
            .map((node) => {
                const id = node.label;
                let state: EntityState = pos.has(id) ? "sorted" : "visited";
                if (id === active) {
                    state = "comparing";
                }
                return {
                    ...node,
                    state,
                    x: (relative.get(id) ?? 0) * SPACING,
                    y: ((depth.get(id) ?? 0) - (depth.get(focus) ?? 0)) * LEVEL,
                    width: 28,
                    height: 28,
                    metadata: {
                        ...node.metadata,
                        depth: depth.get(id) ?? 0,
                        offset: pos.get(id) ?? 0,
                    },
                };
            });
        const memberIds = new Set(entities.map((entity) => entity.id));
        return {
            stepNumber: step++,
            entities,
            edges: edges.filter(
                (edge) => memberIds.has(edge.sourceId) && memberIds.has(edge.targetId),
            ),
            description,
            codeLineNumber: line,
            layout: "point",
            meta: { focus, nodes: members.size, placed: pos.size, ...extra },
        };
    };

    if (!root) {
        yield snap("A", "Empty tree: there is nothing to lay out.", 0, null);
        return;
    }

    yield snap(root, `Root the tree at ${root} and collect each node's children.`, 0, root, {
        root,
    });

    const layout = function* (u: string): Generator<VisualFrame, Contour, unknown> {
        const kids = children.get(u) ?? [];
        if (kids.length === 0) {
            pos.set(u, 0);
            yield snap(u, `Leaf ${u} is laid out alone at offset 0.`, 1, u, { node: u });
            return { left: [0], right: [0] };
        }

        const combinedLeft: number[] = [0];
        const combinedRight: number[] = [0];
        const roots: number[] = [];

        for (let i = 0; i < kids.length; i += 1) {
            const child = kids[i] as string;
            const contour = yield* layout(child);
            let shift = 0;

            if (i > 0) {
                const common = Math.min(combinedRight.length - 1, contour.left.length);
                for (let d = 0; d < common; d += 1) {
                    shift = Math.max(
                        shift,
                        (combinedRight[d + 1] as number) + SEP - (contour.left[d] as number),
                    );
                }
                yield snap(
                    u,
                    `Compare child ${child} with the contour already placed: shift ${shift}.`,
                    2,
                    child,
                    { node: u, child, shift, contourDepth: common },
                );
                shiftSubtree(child, shift);
                yield snap(
                    u,
                    `Shift subtree ${child} right by ${shift} so the contours clear.`,
                    3,
                    child,
                    { node: u, child, shift },
                );
            }

            roots.push(shift);
            for (let d = 0; d < contour.left.length; d += 1) {
                const left = (contour.left[d] as number) + shift;
                const right = (contour.right[d] as number) + shift;
                if (combinedLeft[d + 1] === undefined) {
                    combinedLeft[d + 1] = left;
                    combinedRight[d + 1] = right;
                } else {
                    combinedLeft[d + 1] = Math.min(combinedLeft[d + 1] as number, left);
                    combinedRight[d + 1] = Math.max(combinedRight[d + 1] as number, right);
                }
            }
            yield snap(
                u,
                `Merge the contour of ${child} into the combined contour of ${u}.`,
                4,
                child,
                { node: u, child, depth: contour.left.length },
            );
        }

        const first = roots[0] as number;
        const last = roots[roots.length - 1] as number;
        const midpoint = (first + last) / 2;
        for (const child of kids) {
            shiftSubtree(child, -midpoint);
        }
        pos.set(u, 0);
        yield snap(u, `Center ${u} over its children at offset ${midpoint}.`, 5, u, {
            node: u,
            midpoint,
        });

        const left = [0];
        const right = [0];
        for (let d = 1; d < combinedLeft.length; d += 1) {
            left.push((combinedLeft[d] as number) - midpoint);
            right.push((combinedRight[d] as number) - midpoint);
        }
        return { left, right };
    };

    yield* layout(root);

    const absolute = new Map<string, number>();
    const place = (u: string, offset: number): void => {
        absolute.set(u, offset);
        for (const child of children.get(u) ?? []) {
            place(child, offset + (pos.get(child) ?? 0));
        }
    };
    place(root, 0);

    const finalEntities = nodes.map((node) => {
        const id = node.label;
        return {
            ...node,
            state: "sorted" as EntityState,
            x: (absolute.get(id) ?? 0) * SPACING,
            y: (depth.get(id) ?? 0) * LEVEL,
            width: 28,
            height: 28,
            metadata: {
                ...node.metadata,
                depth: depth.get(id) ?? 0,
                offset: absolute.get(id) ?? 0,
            },
        };
    });
    yield {
        stepNumber: step++,
        entities: finalEntities,
        edges: edges.map((edge) => ({ ...edge, state: "path" as EntityState })),
        description: "Tidy layout complete: every subtree keeps its own space.",
        codeLineNumber: 6,
        layout: "point",
        meta: { root, nodes: ids.length, placed: absolute.size },
    };
}

const module: AlgorithmModule = {
    id: "reingold-tilford-tree-layout",
    name: "Reingold-Tilford Tree Layout",
    category: "tree",
    complexity: { time: "O(n²)", space: "O(n)" },
    defaultInput: {
        parentMap: { B: "A", C: "A", D: "B", E: "B", F: "C" },
        ids: ["A", "B", "C", "D", "E", "F"],
    },
    visualType: "tree",
    run,
    pseudocode: [
        "root the tree and collect children of every node",
        "lay out each child subtree independently",
        "compare the combined right contour with the new left contour",
        "shift the new subtree right until the contours clear",
        "merge the shifted contour into the combined contour",
        "center the parent over its first and last child",
        "convert relative offsets to absolute coordinates",
    ],
    education: {
        intuition:
            "Lay out each subtree on its own first. Then slide sibling subtrees together until their outlines just touch, and put the parent in the middle of its outermost children. Repeating this bottom-up gives a compact drawing with no overlaps.",
        invariants: [
            "Within a laid-out subtree, no two nodes at the same depth are closer than the separation constant.",
            "A parent's offset is the midpoint of its first and last child.",
            "Merging contours never moves a subtree that was already placed.",
        ],
        correctness:
            "By induction each child subtree is internally tidy. When a new child is added, the maximum over shared depths of (right contour plus separation minus left contour) is exactly the smallest shift that keeps every level separated, so the chosen shift is necessary and sufficient. The parent is then centered, which cannot create overlaps because it lies between the extreme children. The final absolute pass only adds offsets along root paths, preserving all relative distances.",
        complexityRationale:
            "Each node is visited once per ancestor when a subtree is shifted, which is quadratic in the worst case, and the contour arrays total O(n) per merge. The simple formulation trades speed for readability; a linear-time version keeps thread pointers and shift accumulators instead of walking subtrees.",
        uses: [
            "Drawing organizational and taxonomic hierarchies",
            "Genealogy and family tree viewers",
            "File system and package dependency browsers",
            "Outline and mind-map renderers",
        ],
        references: [
            "Reingold and Tilford, Tidier Drawings of Trees, IEEE Transactions on Software Engineering, 1981",
            "Buchheim, Jünger, and Leipert, Improving Walker's Algorithm to Run in Linear Time, 2002",
        ],
        workedExample:
            "Two leaf children are placed at offsets 0 and 1, so the parent sits at 0.5. A third child subtree whose left contour reaches -2 at the next level is shifted by 3 to clear the combined right contour, then the whole group is recentered under the parent.",
    },
};

export default module;
