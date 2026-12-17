/**
 * maximum-weight-closure.ts - Maximum Weight Closure
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A closure of a directed graph is a vertex set with no edge leaving it: once
 * a vertex is chosen, every vertex it points to must be chosen too. Each vertex
 * carries a weight that may be positive or negative, and the task is to pick the
 * closed set with the largest total weight.
 *
 * The classic reduction builds an s-t flow network. Positive vertices hang off
 * the source with their weight as capacity, negative vertices feed the sink with
 * the absolute value of their weight, and every dependency edge gets infinite
 * capacity. A minimum cut then separates the vertices worth keeping from the
 * vertices worth paying for: the closure is exactly the source side of the cut,
 * and its weight equals (sum of positive weights) - (minimum cut).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V * E^2) with Edmonds-Karp on V + 2 nodes
 *   Space: O(V^2) for the residual capacity matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Positive-weight vertices are BLUE (active), negative ones RED (error).
 *   - The augmenting path is ORANGE (path) while residual capacity is pushed.
 *   - The final closure is GREEN (sorted); excluded vertices fade to idle.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

interface ClosureInput {
    nodes?: string[];
    edges?: Array<[string, string]>;
    weights?: Record<string, number>;
}

const DEFAULT_NODES = ["A", "B", "C", "D", "E", "F"];
const DEFAULT_WEIGHTS: Record<string, number> = { A: 3, B: -2, C: 4, D: -5, E: 1, F: -1 };
const DEFAULT_EDGES: Array<[string, string]> = [
    ["A", "B"],
    ["A", "C"],
    ["B", "D"],
    ["C", "D"],
    ["D", "E"],
    ["E", "F"],
];

interface Parsed {
    labels: string[];
    edges: Array<[string, string]>;
    weights: Map<string, number>;
}

/** Read and validate the vertex weights and dependency edges. */
function readInput(raw: unknown): Parsed {
    const task = (raw as ClosureInput | null) ?? {};
    const weights = new Map<string, number>();
    if (task.weights && typeof task.weights === "object") {
        for (const [key, value] of Object.entries(task.weights)) {
            if (typeof value === "number" && Number.isFinite(value)) {
                weights.set(key, Math.trunc(value));
            }
        }
    }
    const requested = Array.isArray(task.nodes)
        ? task.nodes.filter((item): item is string => typeof item === "string")
        : [];
    const edges: Array<[string, string]> = [];
    if (Array.isArray(task.edges)) {
        for (const edge of task.edges) {
            if (Array.isArray(edge) && typeof edge[0] === "string" && typeof edge[1] === "string") {
                edges.push([edge[0], edge[1]]);
            }
        }
    } else if (requested.length === 0 && weights.size === 0) {
        edges.push(...DEFAULT_EDGES);
    }

    const labelSet = new Set<string>(requested);
    for (const key of weights.keys()) labelSet.add(key);
    for (const [a, b] of edges) {
        labelSet.add(a);
        labelSet.add(b);
    }
    if (labelSet.size === 0) {
        for (const label of DEFAULT_NODES) labelSet.add(label);
    }
    const labels = [...labelSet].sort();
    if (weights.size === 0 && requested.length === 0) {
        for (const [key, value] of Object.entries(DEFAULT_WEIGHTS)) {
            if (labelSet.has(key)) weights.set(key, value);
        }
    }
    for (const label of labels) {
        if (!weights.has(label)) weights.set(label, 0);
    }
    const valid = edges.filter(([a, b]) => a !== b && labelSet.has(a) && labelSet.has(b));
    return { labels, edges: valid, weights };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { labels, edges: dependencies, weights } = readInput(input);
    const n = labels.length;
    const index = new Map(labels.map((label, i) => [label, i]));
    const source = n;
    const sink = n + 1;
    const size = n + 2;

    const capacity: number[][] = Array.from({ length: size }, () =>
        new Array<number>(size).fill(0),
    );
    let positiveSum = 0;
    let negativeSum = 0;
    for (const label of labels) {
        const weight = weights.get(label) ?? 0;
        const vertex = index.get(label) ?? 0;
        if (weight > 0) {
            capacity[source]![vertex] = weight;
            positiveSum += weight;
        } else if (weight < 0) {
            capacity[vertex]![sink] = -weight;
            negativeSum += -weight;
        }
    }
    const infinite = positiveSum + negativeSum + 1;
    const dependencyAdjacency: Record<string, string[]> = {};
    for (const label of labels) dependencyAdjacency[label] = [];
    for (const [a, b] of dependencies) {
        const u = index.get(a) ?? 0;
        const v = index.get(b) ?? 0;
        capacity[u]![v] = (capacity[u]![v] ?? 0) + infinite;
        dependencyAdjacency[a]?.push(b);
    }

    const nodes = makeGraphNodes(labels);
    const edges = makeGraphEdges(dependencyAdjacency);
    for (const edge of edges) edge.directed = true;

    const closureAdjacency = new Map<string, string[]>();
    for (const label of labels)
        closureAdjacency.set(label, [...(dependencyAdjacency[label] ?? [])].sort());

    let step = 0;
    const snapshot = (
        states: Map<string, EntityState>,
        edgeStates: Map<string, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean | string[] | number[]> = {},
    ): VisualFrame => {
        const entities = nodes.map((node, i) => {
            const label = labels[i] ?? "";
            const weight = weights.get(label) ?? 0;
            return {
                ...node,
                label: `${label}:${weight >= 0 ? "+" : ""}${weight}`,
                state: states.get(label) ?? "unvisited",
            };
        });
        const visualEdges = edges.map((edge) => ({
            ...edge,
            state: edgeStates.get(edge.id) ?? "idle",
        }));
        return {
            stepNumber: step,
            entities,
            edges: visualEdges,
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                labels: [...labels],
                weight: labels.map((label) => weights.get(label) ?? 0),
                ...extra,
            },
        };
    };

    const baseStates = (): Map<string, EntityState> => {
        const states = new Map<string, EntityState>();
        for (const label of labels) states.set(label, "unvisited");
        return states;
    };

    const setup = snapshot(
        baseStates(),
        new Map(),
        "Maximum weight closure: keep a vertex only together with everything it points to.",
        0,
    );
    setup.stepNumber = step;
    yield setup;
    step += 1;

    const positives = labels.filter((label) => (weights.get(label) ?? 0) > 0);
    const negatives = labels.filter((label) => (weights.get(label) ?? 0) < 0);
    if (positives.length === 0) {
        const frame = snapshot(
            baseStates(),
            new Map(),
            "No positive weights: the source has no outgoing capacity.",
            1,
        );
        frame.stepNumber = step;
        yield frame;
        step += 1;
    }
    for (const label of positives) {
        const states = baseStates();
        states.set(label, "active");
        const frame = snapshot(
            states,
            new Map(),
            `Source edge s → ${label} gets capacity ${weights.get(label) ?? 0}.`,
            1,
        );
        frame.stepNumber = step;
        yield frame;
        step += 1;
    }
    if (negatives.length === 0) {
        const frame = snapshot(
            baseStates(),
            new Map(),
            "No negative weights: the sink has no incoming capacity.",
            2,
        );
        frame.stepNumber = step;
        yield frame;
        step += 1;
    }
    for (const label of negatives) {
        const states = baseStates();
        states.set(label, "error");
        const frame = snapshot(
            states,
            new Map(),
            `Sink edge ${label} → t gets capacity ${-(weights.get(label) ?? 0)}.`,
            2,
        );
        frame.stepNumber = step;
        yield frame;
        step += 1;
    }
    if (dependencies.length === 0) {
        const frame = snapshot(
            baseStates(),
            new Map(),
            "No dependencies: every vertex may be chosen independently.",
            3,
        );
        frame.stepNumber = step;
        yield frame;
        step += 1;
    }
    for (const [a, b] of dependencies) {
        const edgeStates = new Map<string, EntityState>([[`edge-${a}-${b}`, "active"]]);
        const states = baseStates();
        states.set(a, "comparing");
        states.set(b, "comparing");
        const frame = snapshot(
            states,
            edgeStates,
            `Dependency ${a} → ${b} gets infinite capacity, so choosing ${a} forces ${b}.`,
            3,
        );
        frame.stepNumber = step;
        yield frame;
        step += 1;
    }

    // Edmonds-Karp on the residual capacity matrix.
    let totalFlow = 0;
    let augmentations = 0;
    for (;;) {
        const parent = new Array<number>(size).fill(-1);
        parent[source] = source;
        const queue: number[] = [source];
        for (let head = 0; head < queue.length && parent[sink] === -1; head += 1) {
            const u = queue[head] ?? 0;
            for (let v = 0; v < size; v += 1) {
                if (parent[v] === -1 && (capacity[u]?.[v] ?? 0) > 0) {
                    parent[v] = u;
                    queue.push(v);
                }
            }
        }
        if (parent[sink] === -1) break;

        const path: number[] = [];
        for (let v = sink; v !== source; v = parent[v] ?? source) path.push(v);
        path.push(source);
        path.reverse();
        let bottleneck = Number.POSITIVE_INFINITY;
        for (let i = 1; i < path.length; i += 1) {
            const u = path[i - 1] ?? 0;
            const v = path[i] ?? 0;
            bottleneck = Math.min(bottleneck, capacity[u]?.[v] ?? 0);
        }

        const pathLabels = path.map((v) =>
            v === source ? "s" : v === sink ? "t" : (labels[v] ?? ""),
        );
        const pathNodes = new Set(path.filter((v) => v < n).map((v) => labels[v] ?? ""));
        const pathEdges = new Map<string, EntityState>();
        for (let i = 1; i < path.length; i += 1) {
            const u = path[i - 1] ?? 0;
            const v = path[i] ?? 0;
            if (u < n && v < n) {
                pathEdges.set(`edge-${labels[u]}-${labels[v]}`, "path");
            }
        }
        const foundStates = baseStates();
        for (const label of pathNodes) foundStates.set(label, "path");
        const found = snapshot(
            foundStates,
            pathEdges,
            `Residual path ${pathLabels.join(" → ")} with bottleneck ${bottleneck}.`,
            4,
            { flow: totalFlow },
        );
        found.stepNumber = step;
        yield found;
        step += 1;

        for (let i = 1; i < path.length; i += 1) {
            const u = path[i - 1] ?? 0;
            const v = path[i] ?? 0;
            capacity[u]![v] = (capacity[u]?.[v] ?? 0) - bottleneck;
            capacity[v]![u] = (capacity[v]?.[u] ?? 0) + bottleneck;
        }
        totalFlow += bottleneck;
        augmentations += 1;
        const pushedStates = baseStates();
        for (const label of pathNodes) pushedStates.set(label, "visited");
        const pushed = snapshot(
            pushedStates,
            new Map(),
            `Push ${bottleneck}: total flow is now ${totalFlow}.`,
            5,
            { flow: totalFlow },
        );
        pushed.stepNumber = step;
        yield pushed;
        step += 1;
    }
    if (augmentations === 0) {
        const noPath = snapshot(
            baseStates(),
            new Map(),
            "No residual s-t path exists, so the flow is already maximum.",
            4,
            {
                flow: 0,
            },
        );
        noPath.stepNumber = step;
        yield noPath;
        step += 1;
        const noPush = snapshot(
            baseStates(),
            new Map(),
            "Nothing to push; the minimum cut is 0.",
            5,
            { flow: 0 },
        );
        noPush.stepNumber = step;
        yield noPush;
        step += 1;
    }

    const reachable = new Array<boolean>(size).fill(false);
    reachable[source] = true;
    const queue: number[] = [source];
    for (let head = 0; head < queue.length; head += 1) {
        const u = queue[head] ?? 0;
        for (let v = 0; v < size; v += 1) {
            if (!reachable[v] && (capacity[u]?.[v] ?? 0) > 0) {
                reachable[v] = true;
                queue.push(v);
            }
        }
    }
    const closure = labels.filter((label) => reachable[index.get(label) ?? 0]);
    const residualStates = baseStates();
    for (const label of closure) residualStates.set(label, "visited");
    const residualFrame = snapshot(
        residualStates,
        new Map(),
        `Residual reachability from s marks ${closure.length} vertex(es) as the source side of the cut.`,
        6,
        { flow: totalFlow },
    );
    residualFrame.stepNumber = step;
    yield residualFrame;
    step += 1;

    const finalStates = baseStates();
    for (const label of closure) finalStates.set(label, "sorted");
    const totalWeight = closure.reduce((sum, label) => sum + (weights.get(label) ?? 0), 0);
    const finalEdges = new Map<string, EntityState>();
    for (const label of closure) {
        for (const target of closureAdjacency.get(label) ?? []) {
            if (closure.includes(target)) finalEdges.set(`edge-${label}-${target}`, "path");
        }
    }
    const finalFrame = snapshot(
        finalStates,
        finalEdges,
        `Maximum-weight closure {${closure.join(", ")}} has total weight ${totalWeight}.`,
        7,
        {
            closure: [...closure],
            totalWeight,
            maxFlow: totalFlow,
            minCut: totalFlow,
            positiveSum,
        },
    );
    finalFrame.stepNumber = step;
    yield finalFrame;
}

const module: AlgorithmModule = {
    id: "maximum-weight-closure",
    name: "Maximum Weight Closure",
    category: "graph",
    complexity: { time: "O(V·E²)", space: "O(V²)" },
    defaultInput: {
        nodes: DEFAULT_NODES,
        edges: DEFAULT_EDGES,
        weights: DEFAULT_WEIGHTS,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "build a flow network with a source s and a sink t",
        "for every vertex v with weight w > 0 add edge s → v of capacity w",
        "for every vertex v with weight w < 0 add edge v → t of capacity −w",
        "for every dependency u → v add edge u → v of capacity infinity",
        "while a path from s to t exists in the residual network",
        "    push the path bottleneck from s to t",
        "mark every vertex reachable from s in the residual network",
        "return the marked vertices as a maximum-weight closure",
    ],
    education: {
        intuition:
            "Choosing a vertex forces you to choose everything it depends on, so the decision is not per vertex but per closed set. The flow reduction turns that coupling into a cut: pay the capacity of an edge whenever its tail is kept and its head is dropped. A minimum cut therefore buys the cheapest way to separate profitable vertices from costly ones, and the source side is the best closure.",
        invariants: [
            "After each augmentation the residual capacities encode a valid flow, and flow is conserved at every vertex other than s and t.",
            "The cut capacity equals the sum of positive weights outside the closure plus the absolute negative weights inside it.",
            "A vertex is in the closure only if every dependency target is reachable from it, so the returned set is closed.",
        ],
        correctness:
            "For any closed set C, the cut with source side C has finite capacity: dependency edges never cross it because closure means no edge leaves C. Its capacity is the positive weight outside C plus the negative weight magnitude inside C, which equals the total positive weight minus the weight of C. Minimizing the cut therefore maximizes the weight of C. Conversely every finite cut's source side is closed, so the two optima coincide, and the residual reachable set after a maximum flow realizes a minimum cut.",
        complexityRationale:
            "The network has V + 2 vertices and at most V + E edges. Edmonds-Karp performs O(V·E) augmentations, each costing an O(V²) matrix scan in this dense implementation, for O(V·E²) time. The residual capacity matrix dominates space at O(V²).",
        uses: [
            "Selecting profitable projects that depend on prerequisite projects",
            "Open-pit mining and other precedence-constrained selection problems",
            "Image segmentation with unary and pairwise cut costs",
        ],
        references: [
            "Picard, Maximal Closure of a Graph and Its Application to Combinatorial Problems, 1976",
            "Ahuja, Magnanti, and Orlin, Network Flows: Theory, Algorithms, and Applications",
        ],
        workedExample:
            "With weights A:+3, B:-2, C:+4 and dependencies A→B, C→B, the closure {A, C, B} weighs 5, while {A, C} is not closed and {B} weighs -2. The flow reduction sends 3 from s to A and 4 from s to C, has B drain 2 to t, and gets infinite A→B and C→B edges. The minimum cut is 2, so the best closure weighs 3 + 4 - 2 = 5.",
    },
};

export default module;
