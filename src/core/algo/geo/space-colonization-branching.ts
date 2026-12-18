/**
 * space-colonization-branching.ts - Space colonization for branching structures
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Space colonization grows a tree toward a cloud of attractor points without
 * any global optimization. Each iteration assigns every attractor to its
 * nearest branch node inside an influence radius, grows one child from each
 * attracting node along the average direction of its attractors, and deletes
 * attractors that a branch has come close enough to. The competition between
 * attractors for the closest branch produces natural branching.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * attractors * nodes)
 *   Space: O(nodes + attractors)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Branch nodes are green once grown; the newest node is YELLOW.
 *   - Attractors are small BLUE nodes waiting to be reached.
 *   - Branch segments are edges in the PATH state.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Deterministic: ties go to the lowest node index and attractors keep
 *     their input order.
 *   - The tree only grows; nodes and edges are never removed.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface SpaceInput {
    attractors?: Array<[number, number]>;
    root?: [number, number];
    stepSize?: number;
    influenceRadius?: number;
    killRadius?: number;
    maxNodes?: number;
}

interface BranchNode {
    x: number;
    y: number;
    parent: number;
}

const SCALE = 20;

function makeEntities(
    nodes: BranchNode[],
    attractors: Array<[number, number]>,
    newest: number,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    nodes.forEach((node, index) => {
        entities.push({
            id: `branch-${index}`,
            type: "node",
            label: `b${index}`,
            value: [node.x, node.y],
            state: index === newest ? "active" : "visited",
            x: node.x * SCALE,
            y: -node.y * SCALE,
            width: 0,
            height: 0,
            metadata: { index, parent: node.parent, kind: "branch" },
        });
    });
    attractors.forEach((point, index) => {
        entities.push({
            id: `attractor-${index}`,
            type: "node",
            label: `a${index}`,
            value: [point[0], point[1]],
            state: "unvisited",
            x: point[0] * SCALE,
            y: -point[1] * SCALE,
            width: 0,
            height: 0,
            metadata: { index, kind: "attractor" },
        });
    });
    return entities;
}

function makeEdges(nodes: BranchNode[], state: EntityState): VisualEdge[] {
    const edges: VisualEdge[] = [];
    nodes.forEach((node, index) => {
        if (node.parent >= 0) {
            edges.push({
                id: `edge-${node.parent}-${index}`,
                sourceId: `branch-${node.parent}`,
                targetId: `branch-${index}`,
                label: "",
                state,
                directed: false,
            });
        }
    });
    return edges;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as SpaceInput | null) ?? {};
    const attractors: Array<[number, number]> =
        Array.isArray(task.attractors) && task.attractors.length > 0
            ? task.attractors.map((p) => [Number(p[0] ?? 0), Number(p[1] ?? 0)] as [number, number])
            : [
                  [-4, 8],
                  [4, 8],
                  [-6, 6],
                  [6, 6],
                  [-3, 5],
                  [3, 5],
                  [-7, 3],
                  [7, 3],
                  [0, 10],
                  [-2, 2],
                  [2, 2],
              ];
    const root: [number, number] = Array.isArray(task.root)
        ? [Number(task.root[0] ?? 0), Number(task.root[1] ?? 0)]
        : [0, 0];
    const stepSize = typeof task.stepSize === "number" && task.stepSize > 0 ? task.stepSize : 1.2;
    const influenceRadius =
        typeof task.influenceRadius === "number" && task.influenceRadius > 0
            ? task.influenceRadius
            : 6;
    const killRadius =
        typeof task.killRadius === "number" && task.killRadius > 0 ? task.killRadius : 1.2;
    const maxNodes = typeof task.maxNodes === "number" && task.maxNodes > 0 ? task.maxNodes : 80;

    const nodes: BranchNode[] = [{ x: root[0], y: root[1], parent: -1 }];
    let remaining: Array<[number, number]> = attractors.map((p) => [p[0], p[1]]);
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeEntities(nodes, remaining, 0),
        edges: [],
        description: `Root at (${root[0]}, ${root[1]}) with ${remaining.length} attractors to colonize.`,
        codeLineNumber: 0,
        layout: "graph",
        meta: { nodes: 1, attractors: remaining.length },
    };
    step += 1;

    let grew = true;
    while (remaining.length > 0 && nodes.length < maxNodes && grew) {
        yield {
            stepNumber: step,
            entities: makeEntities(nodes, remaining, nodes.length - 1),
            edges: makeEdges(nodes, "path"),
            description: `Iteration with ${nodes.length} nodes and ${remaining.length} attractors left.`,
            codeLineNumber: 1,
            layout: "graph",
            meta: { nodes: nodes.length, attractors: remaining.length },
        };
        step += 1;

        const assignment = new Map<number, number[]>();
        for (let a = 0; a < remaining.length; a += 1) {
            const point = remaining[a];
            if (!point) continue;
            let best = -1;
            let bestDistance = Number.POSITIVE_INFINITY;
            for (let n = 0; n < nodes.length; n += 1) {
                const node = nodes[n];
                if (!node) continue;
                const distance = Math.hypot(point[0] - node.x, point[1] - node.y);
                if (distance <= influenceRadius && distance < bestDistance) {
                    bestDistance = distance;
                    best = n;
                }
            }
            if (best >= 0) {
                const list = assignment.get(best) ?? [];
                list.push(a);
                assignment.set(best, list);
            }
        }

        yield {
            stepNumber: step,
            entities: makeEntities(nodes, remaining, nodes.length - 1),
            edges: makeEdges(nodes, "path"),
            description: `${assignment.size} nodes attract at least one point within radius ${influenceRadius}.`,
            codeLineNumber: 2,
            layout: "graph",
            meta: { attractingNodes: assignment.size },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeEntities(nodes, remaining, nodes.length - 1),
            edges: makeEdges(nodes, "path"),
            description:
                "Average the unit directions from each node toward its assigned attractors.",
            codeLineNumber: 3,
            layout: "graph",
            meta: { attractingNodes: assignment.size },
        };
        step += 1;

        const fresh: BranchNode[] = [];
        const order = [...assignment.keys()].sort((a, b) => a - b);
        for (const index of order) {
            if (nodes.length + fresh.length >= maxNodes) break;
            const node = nodes[index];
            const list = assignment.get(index) ?? [];
            if (!node || list.length === 0) continue;
            let dx = 0;
            let dy = 0;
            for (const a of list) {
                const point = remaining[a];
                if (!point) continue;
                const vx = point[0] - node.x;
                const vy = point[1] - node.y;
                const length = Math.hypot(vx, vy) || 1;
                dx += vx / length;
                dy += vy / length;
            }
            const length = Math.hypot(dx, dy);
            if (length < 1e-12) continue;
            fresh.push({
                x: node.x + (dx / length) * stepSize,
                y: node.y + (dy / length) * stepSize,
                parent: index,
            });
        }
        grew = fresh.length > 0;
        nodes.push(...fresh);

        yield {
            stepNumber: step,
            entities: makeEntities(nodes, remaining, nodes.length - 1),
            edges: makeEdges(nodes, "active"),
            description: `Grew ${fresh.length} new branch nodes by ${stepSize} each.`,
            codeLineNumber: 4,
            layout: "graph",
            meta: { grown: fresh.length, nodes: nodes.length },
        };
        step += 1;

        remaining = remaining.filter((point) =>
            nodes.every((node) => Math.hypot(point[0] - node.x, point[1] - node.y) >= killRadius),
        );

        yield {
            stepNumber: step,
            entities: makeEntities(nodes, remaining, nodes.length - 1),
            edges: makeEdges(nodes, "path"),
            description: `Removed attractors within ${killRadius} of a branch; ${remaining.length} remain.`,
            codeLineNumber: 4,
            layout: "graph",
            meta: { nodes: nodes.length, attractors: remaining.length },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeEntities(nodes, remaining, nodes.length - 1),
        edges: makeEdges(nodes, "path"),
        description:
            remaining.length === 0
                ? "Every attractor was reached; the branch skeleton is complete."
                : `Stopped with ${remaining.length} attractors and ${nodes.length} nodes.`,
        codeLineNumber: 5,
        layout: "graph",
        meta: { nodes: nodes.length, attractors: remaining.length, done: true },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeEntities(nodes, remaining, -1),
        edges: makeEdges(nodes, "path"),
        description: `Return the skeleton with ${nodes.length} nodes and ${nodes.length - 1} branch segments.`,
        codeLineNumber: 6,
        layout: "graph",
        meta: { nodes: nodes.length, edges: nodes.length - 1 },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Imagine a cloud of target points and a root branch. Each target pulls on the nearest branch tip, and a tip grows toward the average pull of all targets assigned to it. Once a branch gets close enough, its targets disappear. Tips that share targets compete, so the structure splits where the cloud is wide and merges where it is narrow, with no explicit objective function.",
        invariants: [
            "The branch set only grows, and every new node attaches to exactly one existing node.",
            "Attractors are only removed, never added.",
            "An attractor is assigned to its nearest node within the influence radius, with ties broken by index.",
        ],
        correctness:
            "Each iteration performs exactly the stated local rule: assign, average, grow one step, kill. Because the node budget strictly increases when anything grows and attractors strictly decrease when any is killed, the loop terminates in at most maxNodes iterations. The result is the fixed point of that local rule, which is the space-colonization tree for the given parameters.",
        complexityRationale:
            "Assigning A attractors scans N nodes, and growing scans the assignment, so one iteration costs O(A * N). At most maxNodes iterations run, giving O(maxNodes * A * N) time and O(N + A) space for the structures.",
        uses: [
            "Procedural generation of trees, corals, and vascular networks",
            "Modeling leaf venation and neuron arbors",
            "Generative art and level decoration",
        ],
        references: [
            "Runions, A., Lane, B., and Prusinkiewicz, P., 'Modeling trees with a space colonization algorithm', Eurographics Workshop on Natural Phenomena, 2007",
            "Prusinkiewicz, P. and Lindenmayer, A., The Algorithmic Beauty of Plants, Springer",
        ],
        workedExample:
            "With a root at the origin and two attractors at (-2, 4) and (2, 4), the root averages the unit vectors (-0.45, 0.89) and (0.45, 0.89) to grow straight up. After a few steps both attractors are equidistant, so the next growth splits into two symmetric children once the averaged directions diverge.",
    },
    id: "space-colonization-branching",
    name: "Space Colonization Branching",
    category: "geometry",
    complexity: { time: "O(iters · A · N)", space: "O(N + A)" },
    defaultInput: {
        attractors: [
            [-4, 8],
            [4, 8],
            [-6, 6],
            [6, 6],
            [-3, 5],
            [3, 5],
            [-7, 3],
            [7, 3],
            [0, 10],
            [-2, 2],
            [2, 2],
        ],
        root: [0, 0],
        stepSize: 1.2,
        influenceRadius: 6,
        killRadius: 1.2,
        maxNodes: 80,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "place the root node and read the attractor cloud",
        "while attractors remain and the node budget is not exhausted",
        "for each attractor: assign it to the nearest node within the influence radius",
        "for each attracting node: average the unit directions toward its attractors",
        "grow a child node one step along the averaged direction and remove every attractor within the kill radius",
        "stop when no attractor remains or the node budget is spent",
        "return the branch skeleton of nodes and segments",
    ],
};

export default module;
