/**
 * retiming-optimal-clock-period.ts - Retiming via the maximum cycle ratio
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A synchronous circuit is a directed graph: each vertex is a gate with a
 * combinational delay, and each edge carries a number of registers (flip-flops).
 * Retiming moves registers across gates without changing the circuit's
 * behavior. Lawler's theorem says the smallest clock period reachable by
 * retiming is
 *
 *   max( max_v delay(v),  max over cycles C of delay(C) / registers(C) ),
 *
 * and it is infinite if some cycle has zero registers. The cycle ratio is
 * found by binary search on a period T: give edge u -> v the weight
 *
 *   delay(v) - T * registers(u -> v),
 *
 * and test for a positive cycle with Bellman-Ford. A positive cycle exists
 * exactly when some cycle has ratio greater than T, so the search converges to
 * the maximum ratio.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(log(1/eps) * V E) for the parametric search
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Circuit vertices are BLUE (active) and edges show registers and delays.
 *   - The trial-period edges are YELLOW (comparing) during each check.
 *   - The critical cycle and its vertices turn GREEN (path) at the end.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Retiming preserves the number of registers on every cycle.
 *   - A zero-register cycle is a combinational loop and cannot be retimed.
 *   - The optimal period is a maximum cycle ratio, a min-max theorem.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface CircuitEdge {
    from: string;
    to: string;
    registers: number;
}

interface CircuitInput {
    vertices?: string[];
    delays?: Record<string, number>;
    edges?: CircuitEdge[];
}

const EPS = 1e-9;
const SEARCH_ITERATIONS = 24;

interface RelaxResult {
    distance: number[];
    predecessor: number[];
    cycleVertex: number;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as CircuitInput | null) ?? {};
    const vertices = (Array.isArray(task.vertices) ? task.vertices : ["A", "B", "C"]).slice(0, 30);
    const delays = task.delays ?? { A: 2, B: 3, C: 1 };
    const edgeSpecs: CircuitEdge[] = (
        Array.isArray(task.edges)
            ? task.edges
            : [
                  { from: "A", to: "B", registers: 1 },
                  { from: "B", to: "A", registers: 0 },
                  { from: "A", to: "C", registers: 2 },
                  { from: "C", to: "A", registers: 0 },
              ]
    ).slice(0, 200);
    const index = new Map(vertices.map((name, i) => [name, i]));
    const n = vertices.length;
    const delay = vertices.map((name) => {
        const value = Number(delays[name]);
        return Number.isFinite(value) ? value : 1;
    });
    const edgeList = edgeSpecs
        .map((edge) => ({
            from: index.get(edge.from) ?? -1,
            to: index.get(edge.to) ?? -1,
            registers: Math.max(0, Math.floor(Number(edge.registers) || 0)),
        }))
        .filter((edge) => edge.from >= 0 && edge.to >= 0);

    let step = 0;
    const emit = (
        description: string,
        line: number,
        meta: Record<string, MetaValue> = {},
        critical: Set<number> = new Set(),
        activeVertex: number | null = null,
    ): VisualFrame => {
        const entities: VisualEntity[] = vertices.map((name, i) => ({
            id: `v-${i}`,
            type: "node",
            label: `${name} d=${delay[i]}`,
            value: name,
            state: critical.has(i) ? "path" : i === activeVertex ? "comparing" : "active",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index: i, delay: delay[i] ?? 0 },
        }));
        const edges: VisualEdge[] = edgeList.map((edge, i) => ({
            id: `e-${i}`,
            sourceId: `v-${edge.from}`,
            targetId: `v-${edge.to}`,
            label: `w=${edge.registers}`,
            state: critical.has(edge.from) && critical.has(edge.to) ? "path" : "idle",
            directed: true,
        }));
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta,
        };
    };

    yield emit(
        `Circuit with ${n} gates and ${edgeList.length} edges; gate delays [${delay.join(", ")}].`,
        0,
        { vertexCount: n, edgeCount: edgeList.length },
    );

    // Zero-register cycle detection on the subgraph of edges with no registers.
    const color = new Array<number>(n).fill(0);
    const zeroAdj = new Map<number, number[]>();
    edgeList.forEach((edge) => {
        if (edge.registers === 0) {
            const list = zeroAdj.get(edge.from) ?? [];
            list.push(edge.to);
            zeroAdj.set(edge.from, list);
        }
    });
    let zeroCycle = false;
    const visit = (u: number): void => {
        color[u] = 1;
        for (const v of zeroAdj.get(u) ?? []) {
            if (color[v] === 1) {
                zeroCycle = true;
            } else if (color[v] === 0) {
                visit(v);
            }
        }
        color[u] = 2;
    };
    for (let i = 0; i < n; i += 1) if (color[i] === 0) visit(i);

    yield emit(
        zeroCycle
            ? "A cycle of zero-register edges exists: it is a combinational loop, so no retiming gives a finite clock period."
            : "No zero-register cycle: every cycle carries at least one register, so a finite period may be possible.",
        1,
        { zeroRegisterCycle: zeroCycle },
    );

    if (zeroCycle) {
        yield emit(
            "Answer: optimal clock period is infinite because the combinational loop cannot be broken by retiming.",
            7,
            { optimalPeriod: null },
        );
        return;
    }

    const maxVertexDelay = Math.max(...delay, 0);

    const longestRelax = (weights: number[]): RelaxResult => {
        const distance = new Array<number>(n).fill(0);
        const predecessor = new Array<number>(n).fill(-1);
        let cycleVertex = -1;
        for (let pass = 0; pass < n; pass += 1) {
            let changed = false;
            for (let e = 0; e < edgeList.length; e += 1) {
                const edge = edgeList[e]!;
                const weight = weights[e] ?? 0;
                if (distance[edge.to]! < distance[edge.from]! + weight - EPS) {
                    distance[edge.to] = distance[edge.from]! + weight;
                    predecessor[edge.to] = edge.from;
                    cycleVertex = edge.to;
                    changed = true;
                }
            }
            if (!changed) {
                cycleVertex = -1;
                break;
            }
        }
        return { distance, predecessor, cycleVertex };
    };

    let low = 0;
    let high = Math.max(
        1,
        delay.reduce((sum, d) => sum + d, 0),
    );
    for (let iter = 0; iter < SEARCH_ITERATIONS; iter += 1) {
        const mid = (low + high) / 2;
        const weights = edgeList.map((edge) => (delay[edge.to] ?? 0) - mid * edge.registers);
        yield emit(
            `Trial T=${mid.toFixed(4)}: edge weight is delay(head) - T * registers, so [${weights.map((w) => w.toFixed(2)).join(", ")}].`,
            2,
            { trial: mid, low, high },
        );
        const relaxed = longestRelax(weights);
        const positive = relaxed.cycleVertex >= 0;
        if (positive) low = mid;
        else high = mid;
        yield emit(
            positive
                ? `Bellman-Ford finds a positive cycle, so some cycle ratio exceeds ${mid.toFixed(4)}; raise the lower bound.`
                : `No positive cycle at ${mid.toFixed(4)}; every cycle ratio is at most this, so lower the upper bound.`,
            3,
            { trial: mid, positiveCycle: positive, low, high },
            new Set(),
            relaxed.cycleVertex >= 0 ? relaxed.cycleVertex : null,
        );
    }

    // Extract a critical cycle just below the converged ratio.
    const probe = Math.max(0, low - 1e-6);
    const probeWeights = edgeList.map((edge) => (delay[edge.to] ?? 0) - probe * edge.registers);
    const probeResult = longestRelax(probeWeights);
    const critical = new Set<number>();
    const cycleEdges: number[] = [];
    if (probeResult.cycleVertex >= 0) {
        let x = probeResult.cycleVertex;
        for (let i = 0; i < n && x >= 0; i += 1) x = probeResult.predecessor[x] ?? -1;
        if (x >= 0) {
            let y = x;
            for (let guard = 0; guard <= n; guard += 1) {
                critical.add(y);
                const from = probeResult.predecessor[y] ?? -1;
                if (from < 0) break;
                const edgeIndex = edgeList.findIndex((edge) => edge.from === from && edge.to === y);
                if (edgeIndex >= 0) cycleEdges.push(edgeIndex);
                y = from;
                if (y === x) break;
            }
        }
    }
    yield emit(
        critical.size > 0
            ? `Critical cycle extracted at T just below ${low.toFixed(6)}: vertices {${[...critical].map((i) => vertices[i]).join(", ")}}.`
            : "No cycle exists, so the critical ratio is zero and only the gate-delay bound remains.",
        4,
        { criticalVertices: [...critical] },
        critical,
    );

    const cycleDelay = cycleEdges.reduce((sum, e) => sum + (delay[edgeList[e]?.to ?? 0] ?? 0), 0);
    const cycleRegisters = cycleEdges.reduce((sum, e) => sum + (edgeList[e]?.registers ?? 0), 0);
    const ratio = cycleRegisters > 0 ? cycleDelay / cycleRegisters : 0;
    yield emit(
        cycleRegisters > 0
            ? `Critical cycle has delay ${cycleDelay} over ${cycleRegisters} register(s), so its exact ratio is ${ratio.toFixed(6)}.`
            : `No cycle with registers was found; the cycle ratio bound is zero.`,
        5,
        { cycleDelay, cycleRegisters, ratio },
        critical,
    );

    const optimalPeriod = Math.max(maxVertexDelay, ratio);
    yield emit(
        `Optimal period = max(max gate delay ${maxVertexDelay}, max cycle ratio ${ratio.toFixed(6)}) = ${optimalPeriod.toFixed(6)}.`,
        6,
        { maxVertexDelay, ratio, optimalPeriod },
        critical,
    );

    yield emit(
        `Answer: the best clock period reachable by retiming is ${optimalPeriod.toFixed(6)}, limited by ${ratio >= maxVertexDelay ? "the critical cycle" : "the slowest gate"}.`,
        7,
        { optimalPeriod },
        critical,
    );
}

const module: AlgorithmModule = {
    id: "retiming-optimal-clock-period",
    name: "Retiming (Optimal Clock Period)",
    category: "dynamic-programming",
    complexity: { time: "O(log(1/eps) V E)", space: "O(V + E)" },
    defaultInput: {
        vertices: ["A", "B", "C"],
        delays: { A: 2, B: 3, C: 1 },
        edges: [
            { from: "A", to: "B", registers: 1 },
            { from: "B", to: "A", registers: 0 },
            { from: "A", to: "C", registers: 2 },
            { from: "C", to: "A", registers: 0 },
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read vertices, gate delays, and directed edges with register counts",
        "if a cycle has zero registers, no retiming can achieve a finite period",
        "for a trial period T, give edge u -> v weight delay(v) - T * registers(u, v)",
        "run Bellman-Ford; a positive cycle means some cycle ratio exceeds T",
        "binary search the largest T with no positive cycle",
        "extract the critical cycle at the converged T",
        "optimal period = max(max gate delay, critical cycle ratio)",
        "answer: optimal clock period and the critical cycle",
    ],
    education: {
        intuition:
            "Registers are barriers that split a circuit into combinational stages. Moving a register across a gate changes which gates share a stage but keeps the number of registers on every feedback loop the same. The best possible clock period is therefore limited by the worst ratio of total gate delay to registers around any loop, and by the delay of any single gate.",
        invariants: [
            "Every edge keeps a nonnegative register count after retiming.",
            "Every cycle keeps the same total number of registers.",
            "A positive cycle at trial T certifies a cycle ratio above T.",
        ],
        correctness:
            "For a cycle with delay D and W registers, any register placement splits it into W combinational arcs whose delays sum to D, so one arc has delay at least D/W. Hence the clock period is at least the maximum cycle ratio and at least the largest gate delay. Conversely, Lawler's retiming theorem shows that registers can be redistributed to meet every ratio bound simultaneously, so this lower bound is achievable. The binary search finds the maximum ratio because T is feasible exactly when no cycle has ratio above T, which is exactly when the weights delay - T*registers have no positive cycle.",
        complexityRationale:
            "Each Bellman-Ford pass relaxes E edges for at most V passes, costing O(V E). The binary search uses a fixed number of iterations proportional to log(1/eps) to resolve the ratio, and storing the graph costs O(V + E).",
        uses: [
            "Clock-period optimization in synchronous chip design",
            "Register balancing across pipeline stages",
            "Minimum cycle ratio problems in scheduling and economics",
        ],
        references: [
            "Leiserson and Saxe, Retiming Synchronous Circuitry, Algorithmica, 1991",
            "Lawler, Combinatorial Optimization: Networks and Matroids, Holt, Rinehart and Winston, 1976",
            "Karp, A Characterization of the Minimum Cycle Mean in a Digraph, Discrete Mathematics, 1978",
        ],
        workedExample:
            "For three gates with delays 2, 3, 1 and two cycles, the A-B cycle has delay 5 over one register, ratio 5, while the A-C cycle has delay 3 over two registers, ratio 1.5. The binary search brackets 5, extracts the A-B cycle, and reports an optimal clock period of 5, since the largest gate delay 3 is smaller.",
    },
};

export default module;
