/**
 * scene-graph-traversal.ts - Traverse a scene graph with frustum culling.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A scene graph stores objects in local coordinates under a hierarchy of
 * transform nodes. Rendering walks it top-down: world transforms accumulate
 * from parent to child, and a subtree whose bounding box misses the camera
 * frustum is skipped entirely. This module first propagates transforms and
 * computes subtree bounds bottom-up, then culls top-down and reports which
 * nodes survive.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) - every node is touched once per pass
 *   Space: O(n) for transforms, boxes, and the traversal stack
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The node being visited is YELLOW (comparing).
 *   - Visible nodes are GREEN (sorted).
 *   - Nodes inside a culled subtree are RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A child's world position is its parent's plus its local offset.
 *   - A subtree box contains every box below it.
 *   - Pruning is safe because containment guarantees no hidden hit.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

interface SceneNode {
    id: string;
    x?: number;
    y?: number;
    width?: number;
    height?: number;
    children?: SceneNode[];
}

interface Camera {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
}

interface SceneInput {
    root?: SceneNode;
    camera?: Camera;
}

interface Box {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
}

const DEFAULT_ROOT: SceneNode = {
    id: "root",
    x: 0,
    y: 0,
    children: [
        {
            id: "world",
            x: 0,
            y: 0,
            children: [
                { id: "tile-1", x: 10, y: 10, width: 20, height: 20 },
                { id: "tile-2", x: 60, y: 10, width: 20, height: 20 },
                { id: "tile-3", x: 10, y: 70, width: 20, height: 20 },
            ],
        },
        { id: "hud", x: 200, y: 200, width: 50, height: 20 },
    ],
};

const DEFAULT_CAMERA: Camera = { minX: 0, minY: 0, maxX: 100, maxY: 100 };

function normalize(node: SceneNode, fallbackId: string, seen: Set<string>): SceneNode | null {
    if (typeof node?.id !== "string" || node.id.length === 0) {
        if (!seen.has(fallbackId)) {
            seen.add(fallbackId);
        }
        return null;
    }
    let id = node.id;
    let suffix = 1;
    while (seen.has(id)) {
        id = `${node.id}-${suffix}`;
        suffix += 1;
    }
    seen.add(id);
    const number = (value: unknown): number =>
        typeof value === "number" && Number.isFinite(value) ? value : 0;
    const children: SceneNode[] = [];
    for (const child of Array.isArray(node.children) ? node.children : []) {
        const normalized = normalize(child, `${id}-child`, seen);
        if (normalized !== null) {
            children.push(normalized);
        }
    }
    return {
        id,
        x: number(node.x),
        y: number(node.y),
        width: Math.max(0, number(node.width)),
        height: Math.max(0, number(node.height)),
        children,
    };
}

function intersects(box: Box, camera: Camera): boolean {
    return !(
        box.maxX < camera.minX ||
        box.minX > camera.maxX ||
        box.maxY < camera.minY ||
        box.minY > camera.maxY
    );
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as SceneInput | null) ?? {};
    const seen = new Set<string>();
    const root = normalize(task.root ?? DEFAULT_ROOT, "root", seen) ?? normalize(DEFAULT_ROOT, "root", new Set());
    if (root === null) {
        return;
    }
    const rawCamera = task.camera ?? DEFAULT_CAMERA;
    const camera: Camera = {
        minX: Number.isFinite(rawCamera.minX) ? rawCamera.minX : DEFAULT_CAMERA.minX,
        minY: Number.isFinite(rawCamera.minY) ? rawCamera.minY : DEFAULT_CAMERA.minY,
        maxX: Number.isFinite(rawCamera.maxX) ? rawCamera.maxX : DEFAULT_CAMERA.maxX,
        maxY: Number.isFinite(rawCamera.maxY) ? rawCamera.maxY : DEFAULT_CAMERA.maxY,
    };

    const parentMap = new Map<string, string | null>();
    const ids: string[] = [];
    const byId = new Map<string, SceneNode>();
    const collect = (node: SceneNode, parent: string | null): void => {
        parentMap.set(node.id, parent);
        ids.push(node.id);
        byId.set(node.id, node);
        for (const child of node.children ?? []) {
            collect(child, node.id);
        }
    };
    collect(root, null);

    const world = new Map<string, { x: number; y: number }>();
    const boxes = new Map<string, Box>();
    const stateOf = new Map<string, EntityState>();
    for (const id of ids) {
        stateOf.set(id, "unvisited");
    }

    let step = 0;
    const emit = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeTreeNodes(parentMap, ids).map((entity) => ({
                ...entity,
                state: stateOf.get(entity.label) ?? "unvisited",
                metadata: { ...entity.metadata },
            })),
            edges: makeTreeEdges(parentMap, ids),
            description,
            codeLineNumber,
            layout: "tree",
            meta,
        };
        step += 1;
        return frame;
    };

    yield emit("Read the scene graph and the camera frustum.", 0, {
        camera: { ...camera },
        nodes: ids.length,
    });

    function* propagate(node: SceneNode, origin: { x: number; y: number }): Generator<VisualFrame, Box, unknown> {
        const position = { x: origin.x + (node.x ?? 0), y: origin.y + (node.y ?? 0) };
        world.set(node.id, position);
        stateOf.set(node.id, "comparing");
        yield emit(
            `Propagate world position of ${node.id} to (${position.x}, ${position.y}).`,
            1,
            { node: node.id, x: position.x, y: position.y },
        );

        let box: Box = {
            minX: position.x,
            minY: position.y,
            maxX: position.x + (node.width ?? 0),
            maxY: position.y + (node.height ?? 0),
        };
        for (const child of node.children ?? []) {
            const childBox = yield* propagate(child, position);
            box = {
                minX: Math.min(box.minX, childBox.minX),
                minY: Math.min(box.minY, childBox.minY),
                maxX: Math.max(box.maxX, childBox.maxX),
                maxY: Math.max(box.maxY, childBox.maxY),
            };
        }
        boxes.set(node.id, box);
        stateOf.set(node.id, "idle");
        yield emit(
            `Subtree box of ${node.id} is [${box.minX}, ${box.minY}] to [${box.maxX}, ${box.maxY}].`,
            2,
            { node: node.id, box: { ...box } },
        );
        return box;
    }

    yield* propagate(root, { x: 0, y: 0 });

    let visible = 0;
    let culled = 0;
    const visibleIds: string[] = [];
    const culledIds: string[] = [];

    function* cull(node: SceneNode): Generator<VisualFrame, void, unknown> {
        const box = boxes.get(node.id) ?? { minX: 0, minY: 0, maxX: 0, maxY: 0 };
        stateOf.set(node.id, "comparing");
        const hit = intersects(box, camera);
        yield emit(
            `Test ${node.id} box [${box.minX}, ${box.minY}] to [${box.maxX}, ${box.maxY}] against the frustum.`,
            3,
            { node: node.id, hit },
        );
        if (!hit) {
            const skip = (current: SceneNode): number => {
                stateOf.set(current.id, "error");
                culledIds.push(current.id);
                return 1 + (current.children ?? []).reduce((sum, child) => sum + skip(child), 0);
            };
            culled += skip(node);
            yield emit(`Miss: skip ${node.id} and its whole subtree.`, 4, {
                node: node.id,
                culled: culledIds.length,
            });
            return;
        }
        visible += 1;
        visibleIds.push(node.id);
        stateOf.set(node.id, "sorted");
        yield emit(`Hit: ${node.id} is visible, visit its children.`, 5, {
            node: node.id,
            visible: visibleIds.length,
        });
        for (const child of node.children ?? []) {
            yield* cull(child);
        }
    }

    yield* cull(root);

    yield emit(`Traversal complete: ${visible} visible and ${culled} culled node(s).`, 6, {
        visible,
        culled,
        visibleIds,
        culledIds,
    });
}

const module: AlgorithmModule = {
    id: "scene-graph-traversal",
    name: "Scene Graph Traversal (Frustum Culling)",
    category: "tree",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { root: DEFAULT_ROOT, camera: DEFAULT_CAMERA },
    visualType: "tree",
    run,
    pseudocode: [
        "read the scene graph and the camera frustum",
        "propagate each node's world position from its parent",
        "compute each node's subtree bounding box bottom-up",
        "test a node's bounding box against the frustum",
        "if the box misses, skip the whole subtree",
        "otherwise mark the node visible and visit its children",
        "report the visible and culled counts",
    ],
    education: {
        intuition:
            "A scene graph is a tree of local transforms. Before drawing anything, the renderer accumulates world positions from the root down and summarizes each subtree by a bounding box. Then it walks down again and stops at any subtree whose box lies outside the camera frustum, because nothing inside could be seen.",
        invariants: [
            "Every child's world position equals its parent's plus its local offset.",
            "A subtree box contains the box of every node below it.",
            "A pruned subtree contains no node that intersects the frustum.",
        ],
        correctness:
            "The first pass is a structural induction on the tree: a node's box is the union of its own rectangle and its children's boxes, all expressed in world coordinates. The second pass only skips a subtree when its box misses the frustum. By the containment invariant, any descendant that intersected the frustum would force the ancestor box to intersect too, so skipping never hides a visible node. Every visited node is therefore exactly a node whose box intersects, and the counts match.",
        complexityRationale:
            "Each pass visits every node once and does constant work per node, so the traversal is linear. The maps for world positions and boxes, and the recursion stack bounded by the tree height, use O(n) space.",
        uses: [
            "Real-time rendering of large 3D scenes",
            "UI composition trees with clip rectangles",
            "Robotics and simulation scenes with spatial pruning",
        ],
        references: [
            "Akenine-Moller, Haines, and Hoffman, Real-Time Rendering, 4th edition, Chapter 19 (accelerated ray tracing and culling)",
            "Clark, Hierarchical Geometric Models for Visible Surface Algorithms, Communications of the ACM, 1976",
        ],
        workedExample:
            "With the camera covering [0, 100] in both axes, the root and world boxes intersect and are visited. The three tiles at (10, 10), (60, 10), and (10, 70) all intersect. The hud at (200, 200) with size 50 by 20 has a box from (200, 200) to (250, 220), which misses the camera, so the hud subtree is skipped. The result is 5 visible nodes and 1 culled node.",
    },
};

export default module;
