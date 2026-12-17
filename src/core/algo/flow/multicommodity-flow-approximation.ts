/**
 * multicommodity-flow-approximation.ts – Garg-Könemann Multicommodity Flow
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Multicommodity flow sends several demands through one shared network at the
 * same time, each from its own source to its own sink, without exceeding any
 * edge capacity. Unlike single-commodity flow it is naturally an LP, and the
 * classic approximation is Garg and Könemann's length-update scheme:
 *
 *   1. Give every edge a length inversely proportional to its capacity.
 *   2. For each commodity, route its demand along a shortest path.
 *   3. Multiply the length of each used edge by (1 + ε·flow/capacity), so
 *      congested edges become expensive and later paths steer around them.
 *   4. After each round, scale all routed flow down until every edge fits.
 *   5. Keep the best scaled solution seen.
 *
 * The result is always feasible; its value is within a (1-ε) factor of the
 * best fractional solution after enough rounds. This module runs a fixed
 * number of rounds so it terminates deterministically.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(rounds · k · (E log V)) for k commodities
 *   Space: O(V + E + paths)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The shortest path of the active commodity is BLUE (active).
 *   - Its endpoints are GREEN (visited).
 *   - Edge labels show "load / capacity".
 *   - The final feasible routes are CYAN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every emitted solution is capacity-feasible after scaling.
 *   - Lengths only grow, so congestion is gradually penalized.
 *   - More rounds or a smaller ε give a better approximation.
 */

import type { AlgorithmModule, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Commodity {
    source: string;
    sink: string;
    demand: number;
}

interface PathRecord {
    commodity: number;
    path: string[];
    flow: number;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            vertices?: string[];
            edges?: Array<[string, string, number]>;
            commodities?: Commodity[];
            rounds?: number;
            epsilon?: number;
            delta?: number;
        } | null) ?? {};
    const vertices = task.vertices ?? ["S", "A", "B", "T"];
    const edgeList: Array<[string, string, number]> = task.edges ?? [
        ["S", "A", 4],
        ["S", "B", 2],
        ["A", "B", 3],
        ["A", "T", 4],
        ["B", "T", 2],
        ["B", "A", 2],
    ];
    const commodities: Commodity[] = task.commodities ?? [
        { source: "S", sink: "T", demand: 1 },
        { source: "A", sink: "B", demand: 1 },
    ];
    const rounds = task.rounds ?? 6;
    const epsilon = task.epsilon ?? 0.5;
    const delta = task.delta ?? 0.5;

    const nodes: VisualEntity[] = vertices.map((label) => ({
        id: `node-${label}`,
        type: "node",
        label,
        value: label,
        state: "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { label },
    }));
    const edges: VisualEdge[] = edgeList.map(([u, v, capacity], index) => ({
        id: `edge-${index}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: `0/${capacity}`,
        state: "idle",
        directed: true,
    }));

    const adjacency = new Map<string, Array<{ to: string; index: number }>>();
    for (const v of vertices) {
        adjacency.set(v, []);
    }
    edgeList.forEach(([u, v], index) => {
        adjacency.get(u)?.push({ to: v, index });
    });

    const capOf = (index: number): number => Math.max(1e-9, edgeList[index]?.[2] ?? 0);
    const lengths: number[] = edgeList.map((_, index) => delta / capOf(index));
    const loads: number[] = edgeList.map(() => 0);
    const paths: PathRecord[] = [];
    let step = 0;
    let best = {
        value: 0,
        congestion: 0,
        scale: 0,
        phase: -1,
        loads: [...loads],
        paths: [] as PathRecord[],
    };

    const resetStates = (): void => {
        for (const node of nodes) node.state = "unvisited";
        for (const edge of edges) edge.state = "idle";
    };

    const refreshLabels = (): void => {
        edgeList.forEach(([, , capacity], index) => {
            const edge = edges[index];
            if (edge) {
                edge.label = `${loads[index]!.toFixed(2)}/${capacity}`;
            }
        });
    };

    const snap = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta: {
            phase: best.phase,
            value: Number(best.value.toFixed(6)),
            congestion: Number(best.congestion.toFixed(6)),
            scale: Number(best.scale.toFixed(6)),
            ...extra,
        },
    });

    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: `Garg-Könemann on ${commodities.length} commodities: initialize lengths l(e) = δ / capacity.`,
        codeLineNumber: 0,
        layout: "graph",
        meta: { phase: 0, rounds },
    };
    step += 1;

    for (let phase = 0; phase < rounds; phase += 1) {
        yield snap(`Round ${phase + 1}/${rounds}: route each commodity along a shortest path.`, 1, {
            round: phase + 1,
        });
        step += 1;

        for (let c = 0; c < commodities.length; c += 1) {
            const commodity = commodities[c] as Commodity;
            const start = commodity.source;
            // Dijkstra over the current edge lengths.
            const dist = new Map<string, number>(vertices.map((v) => [v, Infinity]));
            const parent = new Map<string, { vertex: string; index: number }>();
            dist.set(start, 0);
            const settled = new Set<string>();
            while (settled.size < vertices.length) {
                let u = "";
                let bestDist = Infinity;
                for (const v of vertices) {
                    if (!settled.has(v) && (dist.get(v) ?? Infinity) < bestDist) {
                        bestDist = dist.get(v) ?? Infinity;
                        u = v;
                    }
                }
                if (u === "") break;
                settled.add(u);
                for (const { to, index } of adjacency.get(u) ?? []) {
                    const alt = (dist.get(u) as number) + (lengths[index] as number);
                    if (alt < (dist.get(to) ?? Infinity)) {
                        dist.set(to, alt);
                        parent.set(to, { vertex: u, index });
                    }
                }
            }

            if ((dist.get(commodity.sink) ?? Infinity) === Infinity) {
                continue;
            }
            const path: string[] = [commodity.sink];
            const pathEdges: number[] = [];
            let cursor = commodity.sink;
            while (cursor !== start) {
                const prev = parent.get(cursor);
                if (!prev) break;
                pathEdges.push(prev.index);
                cursor = prev.vertex;
                path.push(cursor);
            }
            path.reverse();

            resetStates();
            for (const v of path) {
                const node = nodes.find((n) => n.id === `node-${v}`);
                if (node) node.state = "visited";
            }
            for (const index of pathEdges) {
                const edge = edges[index];
                if (edge) edge.state = "active";
            }
            yield snap(
                `Commodity ${c}: shortest path ${path.join(" → ")} under the current lengths (cost ${(dist.get(commodity.sink) as number).toFixed(3)}).`,
                2,
                { commodity: c, path: path.join("→") },
            );
            step += 1;

            for (const index of pathEdges) {
                loads[index] = (loads[index] as number) + commodity.demand;
            }
            paths.push({ commodity: c, path, flow: commodity.demand });
            refreshLabels();
            yield snap(
                `Routed ${commodity.demand} unit(s) of commodity ${c} along that path; loads updated.`,
                3,
                { commodity: c },
            );
            step += 1;

            for (const index of pathEdges) {
                lengths[index] =
                    (lengths[index] as number) * (1 + (epsilon * commodity.demand) / capOf(index));
            }
            yield snap(
                `Lengths on the used edges grew by (1 + ε·flow/capacity), penalizing congestion.`,
                4,
                { commodity: c },
            );
            step += 1;
        }

        let congestion = 0;
        loads.forEach((load, index) => {
            congestion = Math.max(congestion, load / capOf(index));
        });
        const scale = congestion > 1 ? 1 / congestion : 1;
        const total = paths.reduce((sum, p) => sum + p.flow, 0) * scale;
        if (total > best.value) {
            best = {
                value: total,
                congestion,
                scale,
                phase,
                loads: [...loads],
                paths: paths.map((p) => ({ ...p, path: [...p.path] })),
            };
            yield snap(
                `Scaling by ${scale.toFixed(3)} makes every edge feasible; this is the best value so far (${total.toFixed(3)}).`,
                6,
                { round: phase + 1 },
            );
            step += 1;
        }
        yield snap(
            `Round ${phase + 1} done: maximum congestion ${congestion.toFixed(3)}, so scale all flows by ${scale.toFixed(3)}.`,
            5,
            { round: phase + 1 },
        );
        step += 1;
    }

    // Paint the best feasible solution.
    resetStates();
    for (const record of best.paths) {
        for (let i = 0; i + 1 < record.path.length; i += 1) {
            const from = record.path[i];
            const to = record.path[i + 1];
            const edge = edges.find(
                (e) => e.sourceId === `node-${from}` && e.targetId === `node-${to}`,
            );
            if (edge) edge.state = "path";
        }
    }
    edgeList.forEach(([, , capacity], index) => {
        const edge = edges[index];
        if (edge) edge.label = `${(best.loads[index]! * best.scale).toFixed(2)}/${capacity}`;
    });
    const loadObject: Record<string, MetaValue> = {};
    edgeList.forEach(([u, v], index) => {
        loadObject[`${u}→${v}`] = best.loads[index]! * best.scale;
    });
    const pathText = best.paths
        .map((p) => `${p.commodity}:${p.path.join(">")}@${(p.flow * best.scale).toFixed(4)}`)
        .join(";");

    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: `Done: feasible multicommodity flow with total value ${best.value.toFixed(3)} (scale ${best.scale.toFixed(3)}).`,
        codeLineNumber: 7,
        layout: "graph",
        meta: {
            value: best.value,
            congestion: best.congestion,
            scale: best.scale,
            phase: best.phase,
            loads: loadObject,
            paths: pathText,
        },
    };
}

const module: AlgorithmModule = {
    id: "multicommodity-flow-approximation",
    name: "Multicommodity Flow (Garg-Könemann)",
    category: "flow",
    complexity: { time: "O(rounds · k · E log V)", space: "O(V + E + paths)" },
    defaultInput: {
        vertices: ["S", "A", "B", "T"],
        edges: [
            ["S", "A", 4],
            ["S", "B", 2],
            ["A", "B", 3],
            ["A", "T", 4],
            ["B", "T", 2],
            ["B", "A", 2],
        ],
        commodities: [
            { source: "S", sink: "T", demand: 1 },
            { source: "A", sink: "B", demand: 1 },
        ],
        rounds: 6,
        epsilon: 0.5,
        delta: 0.5,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize lengths l(e) = δ / capacity(e) and zero flow",
        "repeat for a fixed number of rounds:",
        "for each commodity: find a shortest path under the lengths",
        "route the demand along it and add to the commodity flow",
        "multiply used-edge lengths by (1 + ε·flow/capacity)",
        "scale all flows down until every edge load fits",
        "keep the best scaled solution seen so far",
        "done: report the feasible multi-commodity flow",
    ],
    education: {
        intuition:
            "Treat edge capacity as inverse length and repeatedly route each commodity along its shortest path. Using an edge makes it longer, so later commodities avoid already-congested edges. Scaling the accumulated flow at the end restores feasibility.",
        invariants: [
            "Lengths are positive and only increase.",
            "Every recorded solution is feasible after scaling by 1/max congestion.",
            "Each routed path respects the demand of its commodity.",
        ],
        correctness:
            "The multiplicative update is the dual ascent of the multicommodity LP. Scaling by the maximum congestion makes every edge load at most its capacity, so the output is feasible. The Garg-Könemann analysis bounds the gap between the scaled value and the optimum by a (1-ε) factor after O(ε^-2 ln m) rounds.",
        complexityRationale:
            "Each round runs one Dijkstra per commodity, O(k·E log V), and there are a fixed number of rounds. Storing the paths and per-edge loads costs O(V+E+paths).",
        uses: [
            "Traffic engineering across several origin-destination demands",
            "Virtual network embedding and bandwidth allocation",
            "Approximation algorithms for sparsest cut and routing",
        ],
        references: [
            "Garg and Könemann, Faster and Simpler Algorithms for Multicommodity Flow and Other Fractional Packing Problems, SIAM J. Comput. 2007",
            "Leighton and Rao, Multicommodity Max-Flow Min-Cut Theorems and Their Use in Designing Approximation Algorithms, J. ACM 1999",
        ],
        workedExample:
            "Two commodities S→T and A→B share edge A-B. The first round routes S→T via S-A-T and A→B directly. The load on A-B raises its length, so the next round routes S→T through S-B-T instead, balancing the congestion.",
    },
};

export default module;
