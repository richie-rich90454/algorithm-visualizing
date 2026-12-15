/**
 * hamiltonian-cycle-inclusion-exclusion.ts - Counting Hamiltonian Cycles by Inclusion-Exclusion
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Counts the Hamiltonian cycles of a small undirected graph without a
 * bitmask-of-visited-vertices table over endpoints. Fix vertex 0. For a set S
 * of vertices to forbid, let W(S) be the number of closed walks of length n
 * from 0 to 0 that never touch S. A closed walk of length n that uses all n
 * vertices must visit each exactly once, so it is a Hamiltonian cycle.
 * Inclusion-exclusion over the forbidden set isolates exactly those walks:
 *
 *   directed = sum_{S subset of {1..n-1}} (-1)^|S| W(S)
 *   cycles   = directed / 2
 *
 * The walk count for one S is a short DP: w[v] is the number of walks from 0
 * to v of the current length, and each step sums over the neighbors of v.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^(n-1) * n * (n + E))
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Graph vertices are circles, edges are lines.
 *   - Vertices in the allowed set are BLUE (visited); forbidden ones are RED
 *     (error) and their edges are red too.
 *   - The walk count and the signed running total are carried in meta.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - A graph with no Hamiltonian cycle reports zero.
 *   - The complete graph K_n has (n-1)!/2 cycles.
 *   - The directed total is always even for an undirected graph.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";

const CENTER = 110;
const RADIUS = 85;

function circlePosition(index: number, count: number): [number, number] {
    const angle = (2 * Math.PI * index) / count - Math.PI / 2;
    return [CENTER + RADIUS * Math.cos(angle), CENTER + RADIUS * Math.sin(angle)];
}

function defaultEdges(n: number): Array<[number, number]> {
    const edges: Array<[number, number]> = [];
    for (let u = 0; u < n; u += 1) {
        for (let v = u + 1; v < n; v += 1) {
            if (u === 0 && v === 1) continue;
            edges.push([u, v]);
        }
    }
    return edges;
}

/**
 * The inclusion-exclusion Hamiltonian cycle counter.
 *
 * @param input `{ vertices, edges }` - vertex count (3 to 8) and undirected edges.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { vertices?: number; edges?: Array<[number, number]> } | null) ?? {};
    const n = Math.max(3, Math.min(Math.floor(task.vertices ?? 5), 8));
    const rawEdges = Array.isArray(task.edges) ? task.edges : defaultEdges(n);
    const seen = new Set<string>();
    const edges: Array<[number, number]> = [];
    for (const edge of rawEdges) {
        if (!Array.isArray(edge) || edge.length !== 2) continue;
        const [u, v] = edge;
        if (!Number.isInteger(u) || !Number.isInteger(v) || u === v || u < 0 || v < 0 || u >= n || v >= n) continue;
        const key = u < v ? `${u}-${v}` : `${v}-${u}`;
        if (seen.has(key)) continue;
        seen.add(key);
        edges.push([Math.min(u, v), Math.max(u, v)]);
    }

    const neighbors: number[][] = Array.from({ length: n }, () => []);
    for (const [u, v] of edges) {
        neighbors[u]?.push(v);
        neighbors[v]?.push(u);
    }

    let step = 0;
    let mask = 0;
    let walks = 0;
    let total = 0;
    const positions = Array.from({ length: n }, (_, i) => circlePosition(i, n));

    const frame = (line: number, description: string, meta: Record<string, MetaValue> = {}): VisualFrame => {
        const excluded = (v: number): boolean => v !== 0 && (mask & (1 << (v - 1))) !== 0;
        const entities: VisualEntity[] = positions.map(([x, y], i) => {
            const state: EntityState = excluded(i) ? "error" : i === 0 ? "pivot" : "visited";
            return {
                id: `v-${i}`,
                type: "node" as const,
                label: String(i),
                value: [x, y],
                state,
                x,
                y,
                width: 0,
                height: 0,
                metadata: { x, y, index: i },
            };
        });
        const visualEdges: VisualEdge[] = edges.map(([u, v]) => ({
            id: `e-${u}-${v}`,
            sourceId: `v-${u}`,
            targetId: `v-${v}`,
            label: "",
            state: excluded(u) || excluded(v) ? "error" : "idle",
            directed: false,
        }));
        return {
            stepNumber: step++,
            entities,
            edges: visualEdges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta,
        };
    };

    yield frame(0, `Graph with ${n} vertices and ${edges.length} edges; count Hamiltonian cycles through vertex 0.`, {
        vertices: n,
        edges: edges.length,
    });

    for (mask = 0; mask < 2 ** (n - 1); mask += 1) {
        const forbidden = Array.from({ length: n - 1 }, (_, i) => i + 1).filter((v) => (mask & (1 << (v - 1))) !== 0);
        yield frame(1, `Forbid {${forbidden.join(", ")}} and count closed walks that avoid it.`, {
            mask,
            forbidden,
            size: forbidden.length,
        });

        const allowed = (v: number): boolean => v === 0 || (mask & (1 << (v - 1))) === 0;
        let current = new Array<number>(n).fill(0);
        current[0] = 1;
        for (let length = 0; length < n; length += 1) {
            const next = new Array<number>(n).fill(0);
            for (let u = 0; u < n; u += 1) {
                if (!allowed(u) || (current[u] ?? 0) === 0) continue;
                for (const v of neighbors[u] ?? []) {
                    if (allowed(v)) next[v] = (next[v] ?? 0) + (current[u] ?? 0);
                }
            }
            current = next;
        }
        walks = current[0] ?? 0;
        yield frame(2, `Closed walks of length ${n} from 0 back to 0 avoiding the forbidden set: ${walks}.`, {
            mask,
            walks,
        });

        const sign = forbidden.length % 2 === 0 ? 1 : -1;
        total += sign * walks;
        yield frame(3, `Add (-1)^${forbidden.length} * ${walks}; signed total ${total}.`, {
            mask,
            sign,
            walks,
            total,
        });
    }

    const answer = total / 2;
    yield frame(4, `Each undirected cycle was walked in two directions, so divide by 2: ${total} / 2 = ${answer}.`, {
        directed: total,
        answer,
    });

    yield frame(5, `Done: the graph has ${answer} Hamiltonian cycle(s).`, {
        answer,
        vertices: n,
        edges: edges.length,
    });
}

const module: AlgorithmModule = {
    id: "hamiltonian-cycle-inclusion-exclusion",
    name: "Hamiltonian Cycles (Inclusion-Exclusion)",
    category: "dynamic-programming",
    complexity: { time: "O(2^n n (n + E))", space: "O(n)" },
    defaultInput: { vertices: 5 },
    visualType: "graph",
    run,
    pseudocode: [
        "fix vertex 0 as the start of every walk",
        "for every subset S of the other vertices",
        "count closed walks of length n from 0 to 0 that avoid S",
        "add (-1)^|S| times that count to a running total",
        "each undirected cycle was counted twice, so divide by 2",
        "done: the total is the number of Hamiltonian cycles",
    ],
    education: {
        intuition:
            "A Hamiltonian cycle is a closed walk of length n that visits every vertex. Instead of tracking which vertices a walk has already used, inclusion-exclusion asks a simpler question: how many closed walks avoid a given forbidden set? Summing those counts with alternating signs cancels every walk that misses at least one vertex, leaving only the walks that visit everything.",
        invariants: [
            "Vertex 0 is never forbidden, so every counted walk starts and ends there.",
            "A closed walk of length n that avoids no vertex visits n distinct vertices, hence is a Hamiltonian cycle.",
            "The signed total is even for an undirected graph because each cycle is walked in both directions.",
        ],
        correctness:
            "For a closed walk of length n, let U be the set of vertices it visits. It contributes to W(S) exactly when S is disjoint from U. Its signed contribution is therefore sum over S disjoint from U of (-1)^|S|, which equals zero unless U is all n vertices. Walks with U equal to all vertices have length n and n distinct vertices, so each is a Hamiltonian cycle based at 0, and each undirected cycle corresponds to exactly two such walks. Dividing the surviving sum by two gives the cycle count.",
        complexityRationale:
            "There are 2^(n-1) forbidden subsets. For each, the walk DP runs n steps and each step scans every vertex and its incident edges, which is O(n + E). The DP keeps one array of n counters, so space is O(n).",
        uses: [
            "Counting tours in small graphs and verifying TSP instances",
            "Sanity checks for backtracking and branch-and-bound cycle counters",
            "Teaching inclusion-exclusion as an alternative to subset DP",
            "Counting Eulerian-style structures in network analysis",
        ],
        references: [
            "Bjorklund, A., 'Determinant sums for undirected Hamiltonicity', SIAM Journal on Computing 43(1), 2014",
            "Karp, R. M., 'Dynamic programming meets the principle of inclusion and exclusion', Operations Research Letters 1(2), 1982",
            "Gould, R. J., Graph Theory, Benjamin/Cummings, 1988",
        ],
        workedExample:
            "On K_5 minus the edge 0-1 there are 6 Hamiltonian cycles. Fix 0: the permutations of 1..4 that form a cycle avoiding 0-1 are exactly the 12 directed orders that do not place 1 next to 0, and 12 / 2 = 6. The inclusion-exclusion sum over the 16 forbidden subsets produces the directed total 12 before the final division.",
    },
};

export default module;
