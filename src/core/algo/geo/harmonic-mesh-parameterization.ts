/**
 * harmonic-mesh-parameterization.ts – Flatten a surface patch with a harmonic map.
 *
 * The boundary loop of a triangulated patch is pinned to a planar square.
 * Interior vertices are initialized at the centroid and then relaxed by
 * Gauss-Seidel so each one becomes the average of its neighbors. That is the
 * discrete Laplace equation, whose solution is the harmonic parameterization
 * with the prescribed boundary.
 *
 * Time O(V·E·iterations), Space O(V + E).
 */
import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type P2 = [number, number];
type P3 = [number, number, number];

const N = 5;
const SWEEPS = 300;

interface Mesh {
    vertices: P3[];
    edges: Array<[number, number]>;
    neighbors: number[][];
    boundary: number[];
    interior: number[];
}

function buildMesh(): Mesh {
    const vertices: P3[] = [];
    for (let r = 0; r < N; r += 1) {
        for (let c = 0; c < N; c += 1) {
            const x = (2 * c) / (N - 1);
            const y = (2 * r) / (N - 1);
            vertices.push([x, y, 0.6 * Math.sin(x) * Math.cos(y)]);
        }
    }
    const edgeSet = new Set<string>();
    const edgeList: Array<[number, number]> = [];
    const addEdge = (u: number, v: number) => {
        const key = u < v ? `${u}-${v}` : `${v}-${u}`;
        if (edgeSet.has(key)) return;
        edgeSet.add(key);
        edgeList.push([Math.min(u, v), Math.max(u, v)]);
    };
    const id = (r: number, c: number) => r * N + c;
    for (let r = 0; r < N; r += 1) {
        for (let c = 0; c < N; c += 1) {
            if (c + 1 < N) addEdge(id(r, c), id(r, c + 1));
            if (r + 1 < N) addEdge(id(r, c), id(r + 1, c));
            if (r + 1 < N && c + 1 < N) addEdge(id(r, c), id(r + 1, c + 1));
        }
    }
    const neighbors: number[][] = Array.from({ length: vertices.length }, () => []);
    for (const [u, v] of edgeList) {
        (neighbors[u] as number[]).push(v);
        (neighbors[v] as number[]).push(u);
    }
    const boundary: number[] = [];
    for (let c = 0; c < N; c += 1) boundary.push(id(0, c));
    for (let r = 1; r < N; r += 1) boundary.push(id(r, N - 1));
    for (let c = N - 2; c >= 0; c -= 1) boundary.push(id(N - 1, c));
    for (let r = N - 2; r >= 1; r -= 1) boundary.push(id(r, 0));
    const boundarySet = new Set(boundary);
    const interior = vertices.map((_, i) => i).filter((i) => !boundarySet.has(i));
    return { vertices, edges: edgeList, neighbors, boundary, interior };
}

function squarePoint(s: number): P2 {
    const t = ((s % 4) + 4) % 4;
    if (t < 1) return [t, 0];
    if (t < 2) return [1, t - 1];
    if (t < 3) return [1 - (t - 2), 1];
    return [0, 4 - t];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { sweeps?: number } | null) ?? {};
    const sweeps = Math.max(1, Math.min(SWEEPS, Math.round(task.sweeps ?? SWEEPS)));
    const mesh = buildMesh();
    const count = mesh.vertices.length;
    const pos: P2[] = Array.from({ length: count }, () => [0.5, 0.5] as P2);
    mesh.boundary.forEach((v, i) => {
        pos[v] = squarePoint((4 * i) / mesh.boundary.length);
    });
    const isBoundary = new Set(mesh.boundary);
    let step = 0;
    const frame = (description: string, line: number, extra: Record<string, number> = {}): VisualFrame => {
        const entities: VisualEntity[] = pos.map((p, i) => {
            const state: EntityState = isBoundary.has(i) ? "highlight" : "active";
            return {
                id: `v-${i}`,
                type: "node",
                label: String(i),
                value: [p[0], p[1]],
                state,
                x: p[0] * 20,
                y: p[1] * 20,
                width: 0,
                height: 0,
                metadata: { x: p[0], y: p[1], boundary: isBoundary.has(i) },
            };
        });
        const edges: VisualEdge[] = mesh.edges.map(([u, v]) => ({
            id: `e-${u}-${v}`,
            sourceId: `v-${u}`,
            targetId: `v-${v}`,
            label: "",
            state: "idle",
            directed: false,
        }));
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: { sweep: extra.sweep ?? 0, maxMove: extra.maxMove ?? 0, interior: mesh.interior.length },
        };
    };

    yield frame("Take a triangulated surface patch.", 0);
    yield frame("Pin the boundary loop to a planar square.", 1);
    yield frame("Initialize every interior vertex at the centroid.", 2);

    let maxMove = Number.POSITIVE_INFINITY;
    for (let sweep = 1; sweep <= sweeps; sweep += 1) {
        maxMove = 0;
        for (const v of mesh.interior) {
            const nb = mesh.neighbors[v] as number[];
            let sx = 0;
            let sy = 0;
            for (const u of nb) {
                sx += (pos[u] as P2)[0];
                sy += (pos[u] as P2)[1];
            }
            const nx = sx / nb.length;
            const ny = sy / nb.length;
            maxMove = Math.max(maxMove, Math.hypot(nx - (pos[v] as P2)[0], ny - (pos[v] as P2)[1]));
            pos[v] = [nx, ny];
        }
        if (sweep === 1 || sweep % 25 === 0 || maxMove < 1e-9) {
            yield frame(`Sweep ${sweep}: every interior vertex averages its neighbors.`, 3, {
                sweep,
                maxMove,
            });
        }
        if (maxMove < 1e-9) break;
    }

    yield frame(`Repeat until the largest move is ${maxMove.toExponential(2)}.`, 4, { maxMove });
    yield frame("Done: the flattened patch is harmonic.", 5, { maxMove });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Flattening a curved patch is like stretching it onto a table while nailing its border down. Each interior point settles where the average of its neighbors pulls it, which spreads the distortion as evenly as possible. Iterating that averaging rule converges to the harmonic map with the chosen boundary.",
        invariants: [
            "Boundary vertices never move after they are pinned.",
            "Every interior vertex is updated to the average of its neighbors.",
            "The maximum update size never increases from one sweep to the next in the limit.",
            "The solution stays inside the convex hull of the boundary square.",
        ],
        correctness:
            "The update is Gauss-Seidel on the linear system L x = 0 for interior vertices, with boundary values fixed, where L is the graph Laplacian. Each sweep lowers the discrete Dirichlet energy because replacing a vertex by its neighbor average is the exact minimizer for that coordinate with the others fixed. The energy is bounded below, so it converges. At convergence every interior residual is zero, which is precisely the discrete harmonic condition. The maximum principle then keeps the solution inside the boundary square.",
        complexityRationale:
            "One sweep visits every interior vertex and touches each incident edge once, costing O(E). Repeating for I sweeps gives O(E*I) time. The mesh and one coordinate per vertex take O(V + E) space.",
        uses: [
            "Texture mapping a curved surface onto a flat image",
            "Preparing a mesh for finite-element analysis",
            "Flattening terrain or scanned patches for visualization",
        ],
        references: [
            "Eck et al., Multiresolution analysis of arbitrary meshes, SIGGRAPH (1995)",
            "Floater, Parametrization and smooth approximation of surface triangulations, Computer Aided Geometric Design 14 (1997)",
        ],
        workedExample:
            "For a single interior vertex connected to four boundary corners (0,0), (1,0), (1,1), (0,1), the neighbor average is (0.5,0.5), so one sweep moves it to the center. A second sweep leaves it there because the average is unchanged. With more interior vertices the same rule propagates the boundary values inward until every vertex equals the average of its neighbors.",
    },
    id: "harmonic-mesh-parameterization",
    name: "Harmonic Mesh Parameterization",
    category: "geometry",
    complexity: { time: "O(V·E·iterations)", space: "O(V + E)" },
    defaultInput: { sweeps: SWEEPS },
    visualType: "graph",
    run,
    pseudocode: [
        "take a triangulated surface patch",
        "pin the boundary loop to a planar polygon",
        "initialize interior vertices at the centroid",
        "average the neighbors of every interior vertex",
        "repeat until positions stop changing",
        "done: the flattened patch is harmonic",
    ],
};

export default module;
