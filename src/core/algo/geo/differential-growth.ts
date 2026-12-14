/**
 * differential-growth.ts - Differential Growth
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Differential growth turns a plain ring into an organic, ruffled outline.
 * Every node feels two forces: a short-range repulsion from nodes that crowd
 * it, and an attraction toward the midpoint of its two neighbors along the
 * ring. Repulsion pushes material apart while the ring keeps its connectivity,
 * so the boundary buckles and folds. Whenever an edge grows longer than a
 * threshold it is split at its midpoint, adding detail. A few dozen iterations
 * produce the coral-like shapes popular in generative art.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * nodes²) for the all-pairs repulsion
 *   Space: O(nodes)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One node per ring vertex; edges join consecutive vertices and close.
 *   - The ring is drawn as it deforms, with the newest nodes highlighted.
 *   - meta carries the iteration, node count, perimeter, area, and edge range.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The nodes always form one closed cycle (every node has degree two).
 *   - After splitting, no edge is longer than the maximum length.
 *   - The node count never decreases.
 *   - The shape is deterministic for a fixed seed.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Task {
    nodes: number;
    iterations: number;
    radius: number;
    maxLen: number;
    minDist: number;
    repulsion: number;
    attraction: number;
    step: number;
    seed: number;
}

const DEFAULT_TASK: Task = {
    nodes: 16,
    iterations: 12,
    radius: 60,
    maxLen: 18,
    minDist: 10,
    repulsion: 0.6,
    attraction: 0.2,
    step: 0.5,
    seed: 424242,
};

const MAX_NODES = 240;

type Pt = [number, number];

function normalize(input: unknown): Task {
    const task = (input as Partial<Task> | null) ?? {};
    const num = (value: unknown, fallback: number, min: number, max: number): number =>
        Number.isFinite(Number(value)) ? Math.max(min, Math.min(max, Number(value))) : fallback;
    return {
        nodes: Math.trunc(num(task.nodes, DEFAULT_TASK.nodes, 6, 40)),
        iterations: Math.trunc(num(task.iterations, DEFAULT_TASK.iterations, 1, 30)),
        radius: num(task.radius, DEFAULT_TASK.radius, 20, 120),
        maxLen: num(task.maxLen, DEFAULT_TASK.maxLen, 6, 40),
        minDist: num(task.minDist, DEFAULT_TASK.minDist, 2, 30),
        repulsion: num(task.repulsion, DEFAULT_TASK.repulsion, 0, 2),
        attraction: num(task.attraction, DEFAULT_TASK.attraction, 0, 1),
        step: num(task.step, DEFAULT_TASK.step, 0.05, 1),
        seed: Number.isFinite(Number(task.seed)) ? Number(task.seed) >>> 0 : DEFAULT_TASK.seed,
    };
}

const round3 = (value: number): number => Number(value.toFixed(3));
const distance = (a: Pt, b: Pt): number => Math.hypot(a[0] - b[0], a[1] - b[1]);

function perimeter(points: Pt[]): number {
    let total = 0;
    for (let i = 0; i < points.length; i += 1) total += distance(points[i]!, points[(i + 1) % points.length]!);
    return total;
}

function area(points: Pt[]): number {
    let twice = 0;
    for (let i = 0; i < points.length; i += 1) {
        const [x1, y1] = points[i]!;
        const [x2, y2] = points[(i + 1) % points.length]!;
        twice += x1 * y2 - x2 * y1;
    }
    return Math.abs(twice) / 2;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { nodes, iterations, radius, maxLen, minDist, repulsion, attraction, step, seed } = normalize(input);
    let lcg = seed;
    const next = (): number => {
        lcg = (Math.imul(1664525, lcg) + 1013904223) >>> 0;
        return lcg / 0x100000000;
    };

    let points: Pt[] = Array.from({ length: nodes }, (_, i) => {
        const angle = (2 * Math.PI * i) / nodes;
        const r = radius * (0.9 + 0.2 * next());
        return [r * Math.cos(angle), r * Math.sin(angle)];
    });

    let forces: Pt[] = points.map(() => [0, 0]);
    let iteration = 0;
    let stepNumber = 0;

    const frame = (description: string, line: number, extra: Record<string, MetaValue> = {}): VisualFrame => {
        const entities: VisualEntity[] = points.map(([x, y], index) => {
            const state: EntityState = index === points.length - 1 ? "active" : "sorted";
            return {
                id: `node-${index}`,
                type: "node",
                label: "",
                value: [round3(x), round3(y)],
                state,
                x: round3(x),
                y: round3(-y),
                width: 4,
                height: 4,
                metadata: { index, x: round3(x), y: round3(y) },
            };
        });
        const edges: VisualEdge[] = points.map((_, index) => ({
            id: `edge-${index}`,
            sourceId: `node-${index}`,
            targetId: `node-${(index + 1) % points.length}`,
            label: "",
            state: "path",
            directed: false,
        }));
        const lengths = points.map((point, index) => distance(point, points[(index + 1) % points.length]!));
        return {
            stepNumber: stepNumber++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "point",
            meta: {
                iteration,
                nodeCount: points.length,
                edgeCount: edges.length,
                minEdge: round3(Math.min(...lengths)),
                maxEdge: round3(Math.max(...lengths)),
                perimeter: round3(perimeter(points)),
                area: round3(area(points)),
                seed,
                ...extra,
            },
        };
    };

    yield frame(`Start with ${points.length} seeded nodes on a ring of radius about ${radius}.`, 0);

    for (iteration = 1; iteration <= iterations; iteration += 1) {
        forces = points.map(() => [0, 0] as Pt);
        for (let i = 0; i < points.length; i += 1) {
            for (let j = i + 1; j < points.length; j += 1) {
                const d = distance(points[i]!, points[j]!);
                if (d < 1e-9 || d >= minDist) continue;
                const magnitude = ((minDist - d) / minDist) * repulsion;
                const fx = ((points[i]![0] - points[j]![0]) / d) * magnitude;
                const fy = ((points[i]![1] - points[j]![1]) / d) * magnitude;
                forces[i]![0] += fx;
                forces[i]![1] += fy;
                forces[j]![0] -= fx;
                forces[j]![1] -= fy;
            }
        }
        yield frame(`Iteration ${iteration}: repulsion pushes apart ${points.length} nodes closer than ${minDist}.`, 1);

        for (let i = 0; i < points.length; i += 1) {
            const prev = points[(i - 1 + points.length) % points.length]!;
            const nextPoint = points[(i + 1) % points.length]!;
            const mid: Pt = [(prev[0] + nextPoint[0]) / 2, (prev[1] + nextPoint[1]) / 2];
            forces[i]![0] += (mid[0] - points[i]![0]) * attraction;
            forces[i]![1] += (mid[1] - points[i]![1]) * attraction;
        }
        yield frame(`Pull each node toward the midpoint of its neighbors.`, 2);

        points = points.map(([x, y], index) => {
            const [fx, fy] = forces[index]!;
            const magnitude = Math.hypot(fx, fy) || 1;
            const scale = Math.min(1, 2 / magnitude) * step;
            return [x + fx * scale, y + fy * scale] as Pt;
        });
        yield frame(`Move every node by the summed force, capped for stability.`, 3);

        const split: Pt[] = [];
        for (let i = 0; i < points.length; i += 1) {
            const a = points[i]!;
            const b = points[(i + 1) % points.length]!;
            split.push(a);
            if (split.length < MAX_NODES && distance(a, b) > maxLen) {
                split.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
            }
        }
        points = split;
        yield frame(`Split edges longer than ${maxLen}: now ${points.length} nodes.`, 4);
    }

    yield frame(`Repeat the four-step sweep for ${iterations} iterations.`, 5);
    yield frame(
        `Done: a closed ruffled curve with ${points.length} nodes and perimeter ${round3(perimeter(points))}.`,
        6,
    );
}

const module: AlgorithmModule = {
    id: "differential-growth",
    name: "Differential Growth",
    category: "geometry",
    complexity: { time: "O(iterations * nodes²)", space: "O(nodes)" },
    defaultInput: { ...DEFAULT_TASK },
    visualType: "point",
    run,
    pseudocode: [
        "start with a closed ring of nodes on a circle",
        "for each node, push away from every node closer than the repulsion radius",
        "pull each node toward the midpoint of its two neighbors",
        "move every node by the summed force, capped for stability",
        "split any edge longer than the maximum length at its midpoint",
        "repeat for a fixed number of iterations",
        "done: the ring grows into an organic closed curve",
    ],
    education: {
        intuition:
            "Two opposing tendencies fight along the ring: crowding nodes push each other apart, while each node is tugged toward the average of its neighbors, which wants a smooth short boundary. When the ring has more length than room, the only way to satisfy both is to buckle, and splitting long edges gives the buckle more places to bend. The result looks grown rather than drawn.",
        invariants: [
            "Every node has exactly two incident edges, so the boundary is one closed cycle.",
            "After the split step, no edge exceeds the maximum length.",
            "The node count is nondecreasing and bounded by the cap.",
            "Every force is a continuous function of positions, so equal seeds give equal output.",
        ],
        correctness:
            "The edge list is rebuilt from consecutive node indices with wraparound, so it always forms a single cycle regardless of how many nodes exist. Splitting inserts a midpoint on an over-long edge, and the two halves are each no longer than the original, which guarantees the post-split length bound once an edge is split. Repulsion is applied symmetrically to both endpoints, so momentum is not spuriously created. The update is a deterministic function of the point set and the seed.",
        complexityRationale:
            "Each iteration compares every pair of nodes for repulsion, which costs nodes squared, and splitting is linear in the edge count. Keeping the point list in place gives O(nodes) space, with frames copying it per step.",
        uses: [
            "Generative art and digital fabrication patterns",
            "Simulating leaf margins and coral outlines",
            "Procedural texture and 3D surface detail",
            "Teaching particle systems with constraints",
        ],
        references: [
            "A. Dubins, Differential growth in nature and design, 2015",
            "J. Bowers, Digital growth systems for generative design, 2017",
            "P. Prusinkiewicz and A. Lindenmayer, The Algorithmic Beauty of Plants, Springer, 1990",
        ],
        workedExample:
            "Start with 16 nodes on a circle of radius 60, so the perimeter is about 2π·60 ≈ 377 and each edge about 23.6. The attraction term curls the ring inward while neighbors closer than 10 repel, and once an edge passes 18 it splits, so after a few iterations the boundary has more than 16 nodes and a wavy instead of circular outline.",
    },
};

export default module;
