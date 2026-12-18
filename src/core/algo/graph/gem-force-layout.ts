/**
 * gem-force-layout.ts – GEM Force-Directed Layout
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * GEM (Graph Embedding with Multilevel, by Frick, Ludwig, and Mehldau) is a
 * force-directed drawing method that improves on the plain spring embedder
 * with three ideas: a per-vertex impulse that gives each vertex momentum, a
 * temperature that adapts to how far vertices actually moved, and a weak
 * gravity toward the barycenter that keeps disconnected pieces from drifting
 * away. Repulsion is k squared over distance, attraction along an edge is
 * distance squared over k, exactly as in Fruchterman-Reingold, but the step
 * rule is different: the impulse is damped, capped by the temperature, and the
 * temperature heats up when moves saturate the cap and cools down otherwise.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations · V^2) - every pair repels every round
 *   Space: O(V + E) for positions, impulses, and edges
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertex positions are the computed coordinates; the point layout keeps them.
 *   - The two endpoints of the edge sampled on each iteration are YELLOW (comparing).
 *   - The settled drawing is GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Point {
    x: number;
    y: number;
}

function lcg(seed: number) {
    let state = seed >>> 0;
    return () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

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

function makeEntities(
    labels: string[],
    pos: Map<string, Point>,
    edges: Array<[string, string]>,
    states: Map<string, EntityState>,
): { nodes: VisualEntity[]; visualEdges: VisualEdge[] } {
    const nodes = labels.map((label) => {
        const p = pos.get(label) ?? { x: 0, y: 0 };
        return {
            id: `node-${label}`,
            type: "node" as const,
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
    const visualEdges = edges.map(([u, v], index) => ({
        id: `edge-${index}-${u}-${v}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: "",
        state: "idle" as const,
        directed: false,
    }));
    return { nodes, visualEdges };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            graph?: Record<string, string[]>;
            iterations?: number;
            width?: number;
            height?: number;
        } | null) ?? {};
    const adjacency: Record<string, string[]> = task.graph ?? {
        A: ["B", "D"],
        B: ["A", "C", "E"],
        C: ["B", "F"],
        D: ["A", "E", "G"],
        E: ["B", "D", "F", "H"],
        F: ["C", "E", "I"],
        G: ["D", "H"],
        H: ["E", "G", "I"],
        I: ["F", "H"],
    };
    const labels = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const edges = undirectedEdges(adjacency);
    const iterations = Math.max(
        1,
        Math.min(200, typeof task.iterations === "number" ? task.iterations : 40),
    );
    const width = typeof task.width === "number" ? task.width : 600;
    const height = typeof task.height === "number" ? task.height : 600;
    const k = Math.sqrt((width * height) / Math.max(1, labels.length));
    const center: Point = { x: 0, y: 0 };
    const rand = lcg(0x51ed270b);

    const pos = new Map<string, Point>();
    labels.forEach((label, index) => {
        const angle = (2 * Math.PI * index) / Math.max(1, labels.length);
        const radius = k * 0.35;
        pos.set(label, {
            x: radius * Math.cos(angle) + (rand() - 0.5) * 0.01,
            y: radius * Math.sin(angle) + (rand() - 0.5) * 0.01,
        });
    });
    const impulse = new Map<string, Point>(labels.map((label) => [label, { x: 0, y: 0 }]));
    let temperature = k * 0.1;

    let step = 0;
    const snapshot = (
        description: string,
        codeLineNumber: number,
        states: Map<string, EntityState>,
        meta: Record<string, number | string | boolean | string[]>,
    ): VisualFrame => {
        const { nodes, visualEdges } = makeEntities(labels, pos, edges, states);
        return {
            stepNumber: step,
            entities: nodes,
            edges: visualEdges,
            description,
            codeLineNumber,
            layout: "point",
            meta,
        };
    };

    yield snapshot(
        `GEM on ${labels.length} vertices and ${edges.length} edges; ideal length k = ${k.toFixed(1)}.`,
        0,
        new Map(),
        { iteration: 0, iterations, temperature, k, nodes: labels.length, edges: edges.length },
    );
    step += 1;

    yield snapshot(
        `Impulses reset to zero and temperature set to ${temperature.toFixed(2)}.`,
        1,
        new Map(),
        { iteration: 0, iterations, temperature, k, nodes: labels.length, edges: edges.length },
    );
    step += 1;

    const sampleEvery = Math.max(1, Math.floor(iterations / 8));
    let sampleIndex = 0;
    for (let iter = 0; iter < iterations; iter += 1) {
        const disp = new Map<string, Point>(labels.map((label) => [label, { x: 0, y: 0 }]));

        // Pairwise repulsion, k^2 / d.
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

        // Spring attraction, d^2 / k.
        for (const [u, v] of edges) {
            const pu = pos.get(u) as Point;
            const pv = pos.get(v) as Point;
            const dx = pu.x - pv.x;
            const dy = pu.y - pv.y;
            const dist = Math.max(0.01, Math.hypot(dx, dy));
            const force = (dist * dist) / k;
            const du = disp.get(u) as Point;
            const dv = disp.get(v) as Point;
            du.x -= (dx / dist) * force;
            du.y -= (dy / dist) * force;
            dv.x += (dx / dist) * force;
            dv.y += (dy / dist) * force;
        }

        // Gravity toward the barycenter.
        for (const label of labels) {
            const p = pos.get(label) as Point;
            const d = disp.get(label) as Point;
            d.x += (center.x - p.x) * 0.02;
            d.y += (center.y - p.y) * 0.02;
        }

        // Damped impulse and capped move.
        let totalMove = 0;
        for (const label of labels) {
            const imp = impulse.get(label) as Point;
            const d = disp.get(label) as Point;
            imp.x = imp.x * 0.5 + d.x;
            imp.y = imp.y * 0.5 + d.y;
            const length = Math.hypot(imp.x, imp.y);
            if (length > 0) {
                const move = Math.min(length, temperature);
                const p = pos.get(label) as Point;
                p.x += (imp.x / length) * move;
                p.y += (imp.y / length) * move;
                totalMove += move;
            }
        }

        // Adaptive cooling: heat up when the cap binds, cool otherwise.
        const averageMove = totalMove / Math.max(1, labels.length);
        temperature =
            averageMove > temperature * 0.5
                ? Math.min(k, temperature * 1.05)
                : Math.max(k * 1e-3, temperature * 0.9);

        if ((iter + 1) % sampleEvery === 0 || iter === iterations - 1) {
            const focus = edges[iter % Math.max(1, edges.length)] ?? ["", ""];
            const states = new Map<string, EntityState>([
                [focus[0] as string, "comparing"],
                [focus[1] as string, "comparing"],
            ]);
            const line = 2 + (sampleIndex % 4);
            const phase =
                line === 2
                    ? `repulsion k^2/d and attraction d^2/k over ${edges.length} springs`
                    : line === 3
                      ? "gravity toward the center plus a half-damped impulse"
                      : line === 4
                        ? `moves capped by the temperature ${temperature.toFixed(2)}`
                        : `temperature adapted to ${temperature.toFixed(2)}`;
            yield snapshot(`Iteration ${iter + 1}/${iterations}: ${phase}.`, line, states, {
                iteration: iter + 1,
                iterations,
                temperature,
                k,
                nodes: labels.length,
                edges: edges.length,
            });
            step += 1;
            sampleIndex += 1;
        }
    }

    const finalStates = new Map<string, EntityState>(
        labels.map((label) => [label, "sorted" as EntityState]),
    );
    yield snapshot(
        `Settled after ${iterations} iterations; final temperature ${temperature.toFixed(3)}.`,
        6,
        finalStates,
        {
            iteration: iterations,
            iterations,
            temperature,
            k,
            nodes: labels.length,
            edges: edges.length,
            positions: labels.map((label) => {
                const p = pos.get(label) as Point;
                return `${label}:${p.x.toFixed(2)},${p.y.toFixed(2)}`;
            }),
        },
    );
}

const module: AlgorithmModule = {
    id: "gem-force-layout",
    name: "GEM Force-Directed Layout",
    category: "graph",
    complexity: { time: "O(iterations · V^2)", space: "O(V + E)" },
    defaultInput: {
        graph: {
            A: ["B", "D"],
            B: ["A", "C", "E"],
            C: ["B", "F"],
            D: ["A", "E", "G"],
            E: ["B", "D", "F", "H"],
            F: ["C", "E", "I"],
            G: ["D", "H"],
            H: ["E", "G", "I"],
            I: ["F", "H"],
        },
        iterations: 40,
    },
    visualType: "point",
    run,
    pseudocode: [
        "place vertices on a small circle and set k = sqrt(area / n)",
        "set impulses to zero and temperature to k/10",
        "repel every pair by k^2/d and attract each edge by d^2/k",
        "add gravity toward the center and damp the impulse by half",
        "cap each step by the temperature and move the vertex",
        "adapt the temperature: heat up if capped, cool otherwise",
        "done: return the settled coordinates",
    ],
    education: {
        intuition:
            "GEM treats the drawing as a physical system with inertia. Each vertex keeps an impulse from the previous round, so it keeps moving in a good direction instead of reacting only to the current forces. When vertices are still making large jumps the temperature rises to let them rearrange; once the moves shrink the temperature falls and the drawing freezes. Weak gravity keeps separate pieces from escaping to infinity.",
        invariants: [
            "The temperature stays between k/1000 and k.",
            "Every move is at most the current temperature in length.",
            "Edge attraction and pairwise repulsion are evaluated from the same positions within one round.",
        ],
        correctness:
            "At equilibrium the damped impulse vanishes, so the sum of repulsive, attractive, and gravity forces on every vertex is zero. That is a stationary point of the layout energy. The adaptive temperature only affects step sizes, not the equilibrium itself, so the iteration converges to a balanced drawing rather than oscillating.",
        complexityRationale:
            "One round repels all V squared pairs and relaxes E springs, which is O(V^2 + E). With a fixed iteration budget the total is O(iterations · V^2). Positions, impulses, and the edge list take O(V + E) space.",
        uses: [
            "Drawing social, biological, and software dependency networks",
            "Interactive graph editors that need a stable, smooth layout",
            "Initializing coordinates for layered or constrained drawing",
        ],
        references: [
            "Frick, Ludwig, and Mehldau, A Fast Adaptive Layout Algorithm for Undirected Graphs, 1994",
            "Fruchterman and Reingold, Graph Drawing by Force-Directed Placement, 1991",
            "Hachul and Junger, An Experimental Comparison of Fast Algorithms for Drawing General Large Graphs, 2005",
        ],
        workedExample:
            "On a square with k = 100, the four vertices start near the center. Repulsion pushes opposite corners apart while the four springs pull neighbors together. After a few rounds the impulses settle and the drawing is an even square with side close to k, and the temperature has fallen from 10 to well below 1.",
    },
};

export default module;
