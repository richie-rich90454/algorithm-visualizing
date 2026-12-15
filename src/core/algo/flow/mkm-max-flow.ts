/**
 * mkm-max-flow.ts – Malhotra-Kumar-Maheshwari Maximum Flow
 *
 * The MKM algorithm finds a maximum flow by repeatedly building a level graph
 * and pushing one blocking flow through it. Inside a phase it computes, for
 * every vertex, a throughput d[v]: the largest amount that can enter v from
 * above and still leave v toward the sink. The throughput of the source is the
 * value of the blocking flow, and a single guided push distributes exactly that
 * amount along admissible edges. Saturated vertices drop out, so the next BFS
 * starts from a strictly shorter residual network.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V²·E) in the general bound
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Nodes show their BFS level or their remaining throughput.
 *   - The edge carrying flow is BLUE (active).
 *   - Edges with positive flow are CYAN (path); saturated edges are GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - d[t] is infinite and d[s] equals the blocking-flow value.
 *   - Flow is never pushed along an edge outside the level graph.
 *   - Each phase saturates at least one vertex on every remaining path.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";
import { makeFlowEdges, makeFlowNodes } from "./flow-util";

interface FlowInput {
    edges?: Array<[string, string, number]>;
    vertices?: string[];
    source?: string;
    sink?: string;
}

/** The MKM generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as FlowInput | null) ?? {};
    const vertices = task.vertices ?? ["S", "A", "B", "C", "T"];
    const edgeList: Array<[string, string, number]> = task.edges ?? [
        ["S", "A", 3],
        ["S", "B", 2],
        ["A", "B", 1],
        ["A", "C", 2],
        ["B", "C", 3],
        ["B", "T", 1],
        ["C", "T", 4],
    ];
    const source = task.source ?? "S";
    const sink = task.sink ?? "T";

    const nodes = makeFlowNodes(vertices);
    const edges = makeFlowEdges(edgeList);

    const capacity = new Map<string, number>();
    const flow = new Map<string, number>();
    const neighbors = new Map<string, string[]>();

    for (const [u, v, cap] of edgeList) {
        capacity.set(`${u}→${v}`, (capacity.get(`${u}→${v}`) ?? 0) + cap);
        if (!capacity.has(`${v}→${u}`)) {
            capacity.set(`${v}→${u}`, 0);
        }
        flow.set(`${u}→${v}`, 0);
        const from = neighbors.get(u) ?? [];
        if (!from.includes(v)) from.push(v);
        neighbors.set(u, from);
        const to = neighbors.get(v) ?? [];
        if (!to.includes(u)) to.push(u);
        neighbors.set(v, to);
    }

    let step = 0;
    let totalFlow = 0;

    const buildFrame = (
        description: string,
        line: number,
        active: string | null,
        notes: Map<string, string>,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = nodes.map((node) => {
            const name = String(node.value);
            const note = notes.get(name);
            return { ...node, label: note ? `${name}:${note}` : name };
        });
        const visualEdges: VisualEdge[] = edges.map((edge, index) => {
            const [u, v, cap] = edgeList[index] ?? ["", "", 0];
            const used = flow.get(`${u}→${v}`) ?? 0;
            const state =
                active === `${u}→${v}`
                    ? "active"
                    : used >= cap
                      ? "sorted"
                      : used > 0
                        ? "path"
                        : "idle";
            return { ...edge, label: `${used}/${cap}`, state };
        });
        return {
            stepNumber: step,
            entities,
            edges: visualEdges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: { flow: totalFlow, ...extra },
        };
    };

    yield buildFrame(
        `MKM maximum flow from ${source} to ${sink} with zero flow.`,
        0,
        null,
        new Map(),
    );
    step += 1;

    for (;;) {
        // BFS levels.
        const level = new Map<string, number>();
        level.set(source, 0);
        const queue: string[] = [source];
        while (queue.length > 0) {
            const current = queue.shift();
            if (current === undefined) break;
            for (const next of neighbors.get(current) ?? []) {
                if (!level.has(next) && (capacity.get(`${current}→${next}`) ?? 0) > 0) {
                    level.set(next, (level.get(current) ?? 0) + 1);
                    queue.push(next);
                }
            }
        }

        const levelNotes = new Map<string, string>();
        for (const vertex of vertices) {
            if (level.has(vertex)) levelNotes.set(vertex, String(level.get(vertex)));
        }
        yield buildFrame(
            `BFS phase – sink level is ${level.get(sink) ?? "unreachable"}.`,
            1,
            null,
            levelNotes,
        );
        step += 1;

        if (!level.has(sink)) {
            yield buildFrame("Sink is unreachable, so the flow is maximum.", 2, null, levelNotes);
            step += 1;
            break;
        }

        // Admissible outgoing edges in the level graph.
        const outgoing = new Map<string, string[]>();
        for (const vertex of vertices) {
            const list = (neighbors.get(vertex) ?? []).filter(
                (next) =>
                    level.get(next) === (level.get(vertex) ?? -1) + 1 &&
                    (capacity.get(`${vertex}→${next}`) ?? 0) > 0,
            );
            outgoing.set(vertex, list);
        }

        // Throughput d[v], processed from the sink backwards.
        const d = new Map<string, number>();
        d.set(sink, Number.POSITIVE_INFINITY);
        const order = vertices
            .filter((vertex) => level.has(vertex) && vertex !== sink)
            .sort((a, b) => (level.get(b) ?? 0) - (level.get(a) ?? 0));

        for (const vertex of order) {
            let out = 0;
            for (const next of outgoing.get(vertex) ?? []) {
                out += Math.min(capacity.get(`${vertex}→${next}`) ?? 0, d.get(next) ?? 0);
            }
            let incoming = 0;
            for (const previous of neighbors.get(vertex) ?? []) {
                if (level.get(previous) === (level.get(vertex) ?? 0) - 1) {
                    incoming += capacity.get(`${previous}→${vertex}`) ?? 0;
                }
            }
            const bound = vertex === source ? Number.POSITIVE_INFINITY : incoming;
            d.set(vertex, Math.min(out, bound));
        }

        const dNotes = new Map<string, string>();
        for (const vertex of vertices) {
            if (d.has(vertex)) {
                const value = d.get(vertex) ?? 0;
                dNotes.set(vertex, value === Number.POSITIVE_INFINITY ? "∞" : String(value));
            }
        }
        yield buildFrame(
            `Throughput d computed in reverse level order: source can push ${d.get(source) ?? 0}.`,
            3,
            null,
            dNotes,
        );
        step += 1;

        const blocking = d.get(source) ?? 0;
        yield buildFrame(
            `Pushing ${blocking} units from the source along admissible edges.`,
            4,
            null,
            dNotes,
        );
        step += 1;

        const pointer = new Map<string, number>();
        const events: Array<{ u: string; v: string; amount: number; used: number; cap: number }> =
            [];

        const push = (vertex: string, amount: number): number => {
            if (vertex === sink) return amount;
            let remaining = amount;
            const list = outgoing.get(vertex) ?? [];
            let index = pointer.get(vertex) ?? 0;
            while (remaining > 0 && index < list.length) {
                const next = list[index];
                if (next === undefined) {
                    index += 1;
                    continue;
                }
                const residual = capacity.get(`${vertex}→${next}`) ?? 0;
                const limit = d.get(next) ?? 0;
                const send = Math.min(remaining, residual, limit);
                if (send > 0) {
                    capacity.set(`${vertex}→${next}`, residual - send);
                    capacity.set(
                        `${next}→${vertex}`,
                        (capacity.get(`${next}→${vertex}`) ?? 0) + send,
                    );
                    if (flow.has(`${vertex}→${next}`)) {
                        flow.set(`${vertex}→${next}`, (flow.get(`${vertex}→${next}`) ?? 0) + send);
                    }
                    if (flow.has(`${next}→${vertex}`)) {
                        flow.set(
                            `${next}→${vertex}`,
                            Math.max(0, (flow.get(`${next}→${vertex}`) ?? 0) - send),
                        );
                    }
                    const accepted = push(next, send);
                    remaining -= accepted;
                    events.push({
                        u: vertex,
                        v: next,
                        amount: accepted,
                        used: flow.get(`${vertex}→${next}`) ?? 0,
                        cap: capacity.get(`${vertex}→${next}`) ?? 0,
                    });
                }
                if ((d.get(next) ?? 0) <= 0 || (capacity.get(`${vertex}→${next}`) ?? 0) === 0) {
                    index += 1;
                }
            }
            pointer.set(vertex, index);
            const used = amount - remaining;
            d.set(vertex, (d.get(vertex) ?? 0) - used);
            return used;
        };

        const pushed = push(source, blocking);
        totalFlow += pushed;

        for (const event of events) {
            const eventNotes = new Map(dNotes);
            eventNotes.set(event.u, String(d.get(event.u) ?? 0));
            eventNotes.set(event.v, String(d.get(event.v) ?? 0));
            yield buildFrame(
                `Pushed ${event.amount} along ${event.u} → ${event.v}; residual capacity is now ${event.cap}.`,
                5,
                `${event.u}→${event.v}`,
                eventNotes,
                { pushed: event.amount },
            );
            step += 1;
        }

        yield buildFrame(
            `Blocking flow of ${pushed} complete; saturated vertices leave the level graph.`,
            6,
            null,
            new Map(),
            { phaseFlow: pushed },
        );
        step += 1;
    }

    yield buildFrame(`Maximum flow is ${totalFlow}.`, 7, null, new Map(), { maxFlow: totalFlow });
}

/** The MKM module, registered with the engine. */
const module: AlgorithmModule = {
    id: "mkm-max-flow",
    name: "Malhotra-Kumar-Maheshwari Max Flow",
    category: "flow",
    complexity: { time: "O(V²·E)", space: "O(V + E)" },
    defaultInput: {
        edges: [
            ["S", "A", 3],
            ["S", "B", 2],
            ["A", "B", 1],
            ["A", "C", 2],
            ["B", "C", 3],
            ["B", "T", 1],
            ["C", "T", 4],
        ],
        vertices: ["S", "A", "B", "C", "T"],
        source: "S",
        sink: "T",
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize zero flow and residual capacities with reverse edges",
        "build the level graph with BFS from the source",
        "if the sink is unreachable, stop with the current flow",
        "compute throughput d[v] in reverse level order",
        "push d[source] units from the source along admissible edges",
        "update residuals and reduce d along every pushed edge",
        "remove saturated vertices and finish the blocking flow",
        "repeat phases until the sink is unreachable; report the flow",
    ],
    education: {
        intuition:
            "A blocking flow is a flow that leaves no source-to-sink path in the current level graph. MKM finds one without repeated path searches: it measures how much flow each vertex could relay, then pushes that much in a single guided sweep. The measurement is the key idea. A vertex can pass at most what can reach it from above and at most what can leave it below, so its throughput is the smaller of those two numbers.",
        invariants: [
            "Every pushed edge goes from level k to level k+1.",
            "d[v] is an upper bound on the flow that can still pass through v in this phase.",
            "After the phase, every source-to-sink path in the level graph contains a vertex with d = 0.",
        ],
        correctness:
            "The throughput recurrence sets d[t] = infinity and, for every other vertex, d[v] = min(outgoing residual bounded by d, incoming residual). Thus d[s] is the capacity of a minimum vertex cut of the level graph. The guided push saturates that cut, so no path remains and the phase flow is blocking. Repeating BFS phases strictly increases the sink's level, and when the sink is unreachable no augmenting path exists. By max-flow min-cut the final flow is maximum.",
        complexityRationale:
            "A BFS and the throughput computation each scan O(V + E) entries. The push visits each admissible edge at most once per phase, also O(V + E) for the simple implementation here. With at most V phases the general bound is O(V²·E). The residual, level, and throughput tables use O(V + E) space.",
        uses: [
            "Maximum throughput in transport and communication networks",
            "Bipartite matching and scheduling reductions",
            "Image segmentation and other graph-cut energy models",
        ],
        references: [
            "Malhotra, Kumar, and Maheshwari, An O(V³) Algorithm for Finding Maximum Flows in Networks, Information Processing Letters 1978",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, maximum-flow chapter",
        ],
        workedExample:
            "Network S-A 3, S-B 2, A-B 1, A-C 2, B-C 3, B-T 1, C-T 4. The first BFS gives levels S=0, A=B=1, C=2, T=3. Throughput for T is infinite; C can pass 4, B can pass 1+3=4 but only 2 enters it, A can pass 3, so d[S]=5. The guided push sends 5 units, which equals the source's outgoing capacity. The next BFS cannot reach T, so the maximum flow is 5.",
    },
};

export default module;
