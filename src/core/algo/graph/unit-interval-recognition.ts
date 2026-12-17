/**
 * unit-interval-recognition.ts – Unit Interval Graph Recognition
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A unit interval graph has an intersection model of equal-length intervals
 * on a line; these are exactly the proper interval graphs. A graph is proper
 * interval exactly when it admits an umbrella-free vertex ordering: for
 * i < j < k, if vertices i and k are adjacent then i–j and j–k must also be
 * adjacent. Corneil's three-sweep algorithm finds such an ordering with
 * lexicographic breadth-first search: run lex-BFS, restart from its last
 * vertex twice, then test the final order.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V · (V + E)) with a straightforward label comparison
 *   Space: O(V + E) for labels and adjacency
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices of the component being swept are BLUE (visited).
 *   - The pivot that starts the next sweep is ORANGE (comparing).
 *   - Components already accepted are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Unit interval graphs are exactly the claw-free interval graphs.
 *   - Every connected unit interval graph has a unique umbrella-free ordering
 *     up to reversal.
 *   - Disjoint unions are unit interval exactly when every component is.
 */

import type { AlgorithmModule, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["B"],
    B: ["A", "C"],
    C: ["B", "D"],
    D: ["C", "E"],
    E: ["D"],
};

function lexGreater(a: number[], b: number[]): boolean {
    const length = Math.min(a.length, b.length);
    for (let i = 0; i < length; i += 1) {
        if (a[i] !== b[i]) return a[i] > b[i];
    }
    return a.length > b.length;
}

function lexBFS(adjacency: Array<Set<number>>, allowed: Set<number>, start: number): number[] {
    const labels = new Map<number, number[]>();
    for (const vertex of allowed) labels.set(vertex, []);
    labels.get(start)?.push(Number.MAX_SAFE_INTEGER);
    const remaining = new Set(allowed);
    const order: number[] = [];
    let counter = allowed.size;
    while (remaining.size > 0) {
        let best = -1;
        for (const vertex of remaining) {
            if (
                best === -1 ||
                lexGreater(labels.get(vertex) as number[], labels.get(best) as number[])
            ) {
                best = vertex;
            }
        }
        remaining.delete(best);
        order.push(best);
        for (const neighbor of adjacency[best]) {
            if (!remaining.has(neighbor)) continue;
            (labels.get(neighbor) as number[]).unshift(counter);
        }
        counter -= 1;
    }
    return order;
}

function isUmbrellaFree(adjacency: Array<Set<number>>, order: number[]): boolean {
    const position = new Array<number>(order.length).fill(0);
    order.forEach((vertex, i) => {
        position[vertex] = i;
    });
    for (const vertex of order) {
        let lo = position[vertex];
        let hi = position[vertex];
        for (const neighbor of adjacency[vertex]) {
            lo = Math.min(lo, position[neighbor]);
            hi = Math.max(hi, position[neighbor]);
        }
        // The closed neighborhood must exactly fill [lo, hi].
        if (hi - lo + 1 !== adjacency[vertex].size + 1) return false;
    }
    return true;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const adjacencyInput = task.graph ?? DEFAULT_GRAPH;
    const labels = [
        ...new Set([...Object.keys(adjacencyInput), ...Object.values(adjacencyInput).flat()]),
    ].sort();
    const n = labels.length;
    const nodes: VisualEntity[] = makeGraphNodes(n > 0 ? labels : ["A"]);
    let step = 0;

    const adjacency: Array<Set<number>> = Array.from({ length: n }, () => new Set<number>());
    const index = new Map(labels.map((label, i) => [label, i]));
    for (const [source, neighbors] of Object.entries(adjacencyInput)) {
        const u = index.get(source);
        if (u === undefined) continue;
        for (const target of neighbors) {
            const v = index.get(target);
            if (v === undefined || u === v) continue;
            adjacency[u].add(v);
            adjacency[v].add(u);
        }
    }

    const edgeList: Array<[number, number]> = [];
    for (let i = 0; i < n; i += 1) {
        for (const j of adjacency[i]) if (j > i) edgeList.push([i, j]);
    }
    edgeList.sort((a, b) => a[0] - b[0] || a[1] - b[1]);

    const componentOf = new Array<number>(n).fill(-1);
    const components: number[][] = [];
    for (let start = 0; start < n; start += 1) {
        if (componentOf[start] !== -1) continue;
        const id = components.length;
        const queue = [start];
        componentOf[start] = id;
        const members: number[] = [];
        while (queue.length > 0) {
            const u = queue.shift() as number;
            members.push(u);
            for (const v of adjacency[u]) {
                if (componentOf[v] === -1) {
                    componentOf[v] = id;
                    queue.push(v);
                }
            }
        }
        components.push(members.sort((a, b) => a - b));
    }

    const acceptedComponents = new Set<number>();
    const activeComponent = { id: -1 };

    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
        pivot = -1,
    ): VisualFrame => {
        const edges: VisualEdge[] = edgeList.map(([u, v]) => ({
            id: `edge-${labels[u]}-${labels[v]}`,
            sourceId: `node-${labels[u]}`,
            targetId: `node-${labels[v]}`,
            label: "",
            state:
                activeComponent.id >= 0 &&
                componentOf[u] === activeComponent.id &&
                componentOf[v] === activeComponent.id
                    ? "active"
                    : "idle",
            directed: false,
        }));
        const entities = nodes.map((node, i) => ({
            ...node,
            state:
                i === pivot
                    ? ("comparing" as const)
                    : acceptedComponents.has(componentOf[i])
                      ? ("sorted" as const)
                      : componentOf[i] === activeComponent.id
                        ? ("visited" as const)
                        : ("active" as const),
        }));
        return {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "graph",
            meta,
        };
    };

    if (n === 0) {
        yield snap("Empty graph – unit interval by convention.", 6, { unitInterval: true });
        return;
    }

    yield snap("Consider each connected component separately.", 0, {
        components: components.length,
    });
    step += 1;

    let unitInterval = true;
    for (let id = 0; id < components.length; id += 1) {
        const members = components[id];
        activeComponent.id = id;
        const allowed = new Set(members);
        const start = members[0];

        const order1 = lexBFS(adjacency, allowed, start);
        yield snap(
            `First lex-BFS sweep of component ${id + 1}.`,
            1,
            {
                order: order1.map((v) => labels[v]),
            },
            order1[order1.length - 1],
        );
        step += 1;

        const order2 = lexBFS(adjacency, allowed, order1[order1.length - 1]);
        yield snap(
            `Second sweep starts from ${labels[order1[order1.length - 1]]}.`,
            2,
            {
                order: order2.map((v) => labels[v]),
            },
            order2[order2.length - 1],
        );
        step += 1;

        const order3 = lexBFS(adjacency, allowed, order2[order2.length - 1]);
        yield snap(`Third sweep starts from ${labels[order2[order2.length - 1]]}.`, 3, {
            order: order3.map((v) => labels[v]),
        });
        step += 1;

        const pass = isUmbrellaFree(adjacency, order3);
        yield snap(
            pass
                ? "The final order is umbrella-free."
                : "The final order has an umbrella: i–k is an edge but i–j or j–k is not.",
            4,
            { order: order3.map((v) => labels[v]), pass },
        );
        step += 1;

        if (!pass) unitInterval = false;
        else acceptedComponents.add(id);

        yield snap(`Component ${id + 1} is ${pass ? "" : "not "}unit interval.`, 5, {
            component: labels[members[0]],
            unitInterval: pass,
        });
        step += 1;
    }

    activeComponent.id = -1;
    yield snap(`Done – the graph is ${unitInterval ? "" : "not "}unit interval.`, 6, {
        unitInterval,
    });
}

const module: AlgorithmModule = {
    id: "unit-interval-recognition",
    name: "Unit Interval Recognition",
    category: "graph",
    complexity: { time: "O(V (V + E))", space: "O(V + E)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "for each connected component C of the graph",
        "run lex-BFS from any vertex of C to get order σ1",
        "run lex-BFS from the last vertex of σ1 to get σ2",
        "run lex-BFS from the last vertex of σ2 to get σ3",
        "check σ3 is umbrella-free: i < j < k and σ3[i] ~ σ3[k] implies σ3[i] ~ σ3[j] and σ3[j] ~ σ3[k]",
        "the component is unit interval exactly when the check passes",
        "done: the graph is unit interval when every component passes",
    ],
    education: {
        intuition:
            "Equal-length intervals on a line can be slid without changing intersections until their left and right endpoints appear in the same order. That order is umbrella-free: an edge spanning a gap forces both shorter edges inside the gap. Lex-BFS produces exactly this kind of ordering after three sweeps on a connected graph.",
        invariants: [
            "Each lex-BFS sweep is a valid lexicographic BFS order of its component.",
            "The third order is tested directly against the umbrella-free definition.",
            "A component is marked accepted only after its check passes, and the final answer is the conjunction over components.",
        ],
        correctness:
            "Corneil showed that for a connected graph, three lex-BFS sweeps ending at the last vertex of the previous sweep produce an umbrella-free ordering exactly when the graph is proper interval. Proper interval and unit interval graphs coincide by the representation theorem of Roberts. A disjoint union is unit interval exactly when each component is, so applying the test component by component preserves the answer.",
        complexityRationale:
            "One lex-BFS sweep visits every vertex and edge of a component. Comparing labels naively can cost O(V) per selection, giving O(V(V + E)) per sweep and the same overall bound. The umbrella check is done by verifying that each closed neighborhood occupies a consecutive block, which costs O(V + E); adjacency and labels use O(V + E) space.",
        uses: [
            "Recognizing proper interval graphs in scheduling and genomics",
            "Testing whether an interval model can use equal-length intervals",
            "Teaching lexicographic breadth-first search and graph orderings",
        ],
        references: [
            "Corneil, A simple 3-sweep LBFS algorithm for the recognition of unit interval graphs (2004)",
            "Roberts, Indifference graphs (1969)",
            "Golumbic, Algorithmic Graph Theory and Perfect Graphs (2004)",
        ],
        workedExample:
            "A path A–B–C–D–E is unit interval: place five equal intervals so only consecutive ones overlap. The third lex-BFS sweep returns an order such as A, B, C, D, E. For any i < j < k the only edges are between consecutive vertices, so the premise σ3[i] ~ σ3[k] is never true and the order is umbrella-free vacuously. A five-cycle fails, because its only orderings always create a spanning edge with a missing inner edge.",
    },
};

export default module;
