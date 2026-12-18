/**
 * earliest-arrival-flow.ts - Earliest Arrival Flow
 *
 * In a network with capacities and transit times, an earliest arrival flow
 * maximizes the amount delivered by every time horizon at once. For one source
 * and one sink, repeatedly augmenting along shortest residual paths and then
 * repeating each path in time produces exactly such a flow. A path of length d
 * carrying f units contributes f * (theta - d + 1) arrivals by time theta.
 */
import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface Arc {
    from: string;
    to: string;
    capacity: number;
    time: number;
    edge: number;
    direction: 1 | -1;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            vertices?: string[];
            edges?: Array<[string, string, number, number]>;
            source?: string;
            sink?: string;
            horizons?: number[];
        } | null) ?? {};
    const edges: Array<[string, string, number, number]> = Array.isArray(task.edges)
        ? task.edges.map(
              (e) =>
                  [String(e[0]), String(e[1]), Number(e[2]), Number(e[3])] as [
                      string,
                      string,
                      number,
                      number,
                  ],
          )
        : [
              ["S", "A", 2, 1],
              ["S", "B", 1, 2],
              ["A", "B", 1, 1],
              ["A", "T", 1, 2],
              ["B", "T", 2, 1],
          ];
    const vertexSet = new Set<string>(task.vertices ?? []);
    for (const [u, v] of edges) {
        vertexSet.add(u);
        vertexSet.add(v);
    }
    const vertices = [...vertexSet];
    const source = typeof task.source === "string" ? task.source : "S";
    const sink = typeof task.sink === "string" ? task.sink : "T";
    const horizons = (Array.isArray(task.horizons) ? task.horizons : [2, 3, 4, 5])
        .map(Number)
        .sort((a, b) => a - b);
    const maxHorizon = horizons[horizons.length - 1] ?? 0;
    let step = 0;
    const flow = edges.map(() => 0);

    const nodes = (
        hot: Map<string, EntityState> = new Map(),
        dist: Map<string, number> = new Map(),
    ): VisualEntity[] =>
        vertices.map((label) => ({
            id: `node-${label}`,
            type: "node" as const,
            label,
            value: label,
            state: hot.get(label) ?? (dist.has(label) ? "visited" : "unvisited"),
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                label,
                distance: dist.has(label) ? (dist.get(label) as number) : -1,
            },
        }));

    const visualEdges = (hot: Map<number, EntityState> = new Map()): VisualEdge[] =>
        edges.map(([u, v, capacity, time], index) => ({
            id: `edge-${index}`,
            sourceId: `node-${u}`,
            targetId: `node-${v}`,
            label: `${flow[index] ?? 0}/${capacity} t=${time}`,
            state: hot.get(index) ?? ((flow[index] ?? 0) > 0 ? "sorted" : "idle"),
            directed: true,
        }));

    const frame = (
        line: number,
        description: string,
        hotNodes: Map<string, EntityState> = new Map(),
        hotEdges: Map<number, EntityState> = new Map(),
        dist: Map<string, number> = new Map(),
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: nodes(hotNodes, dist),
        edges: visualEdges(hotEdges),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta,
    });

    yield frame(
        0,
        `Network: ${vertices.length} vertices, ${edges.length} arcs, source ${source}, sink ${sink}.`,
        new Map(),
        new Map(),
        new Map(),
        {
            horizons: horizons.join(","),
        },
    );

    const residual = (): Arc[] => {
        const arcs: Arc[] = [];
        edges.forEach(([u, v, capacity, time], index) => {
            const used = flow[index] ?? 0;
            if (capacity - used > 0)
                arcs.push({
                    from: u,
                    to: v,
                    capacity: capacity - used,
                    time,
                    edge: index,
                    direction: 1,
                });
            if (used > 0)
                arcs.push({
                    from: v,
                    to: u,
                    capacity: used,
                    time: -time,
                    edge: index,
                    direction: -1,
                });
        });
        return arcs;
    };

    const paths: Array<{ distance: number; amount: number }> = [];
    for (let round = 0; round < 32; round += 1) {
        const arcs = residual();
        const dist = new Map<string, number>(vertices.map((v) => [v, Infinity]));
        const parent = new Map<string, { from: string; arc: Arc }>();
        dist.set(source, 0);
        for (let pass = 0; pass < vertices.length; pass += 1) {
            let changed = false;
            for (const arc of arcs) {
                const du = dist.get(arc.from) ?? Infinity;
                if (du === Infinity) continue;
                const candidate = du + arc.time;
                if (candidate < (dist.get(arc.to) ?? Infinity)) {
                    dist.set(arc.to, candidate);
                    parent.set(arc.to, { from: arc.from, arc });
                    changed = true;
                }
            }
            if (!changed) break;
        }
        const finite = new Map<string, number>();
        for (const [v, d] of dist) if (d !== Infinity) finite.set(v, d);
        const distance = dist.get(sink) ?? Infinity;
        yield frame(
            1,
            `Bellman-Ford on the residual graph: shortest ${source} to ${sink} is ${distance === Infinity ? "unreachable" : distance}.`,
            new Map(),
            new Map(),
            finite,
            {
                distance: distance === Infinity ? -1 : distance,
            },
        );
        if (distance === Infinity) {
            yield frame(
                5,
                "No residual path remains, so no further arrivals can be added.",
                new Map(),
                new Map(),
                finite,
            );
            break;
        }
        const path: string[] = [sink];
        const pathArcs: Arc[] = [];
        let cursor = sink;
        const onPath = new Set<string>([sink]);
        while (cursor !== source) {
            const entry = parent.get(cursor);
            if (!entry || onPath.has(entry.from)) break;
            onPath.add(entry.from);
            pathArcs.push(entry.arc);
            cursor = entry.from;
            path.push(cursor);
        }
        path.reverse();
        pathArcs.reverse();
        const hotNodes = new Map<string, EntityState>(path.map((v) => [v, "path"]));
        const hotEdges = new Map<number, EntityState>(pathArcs.map((arc) => [arc.edge, "path"]));
        yield frame(
            2,
            `Shortest path ${path.join(" -> ")} with length ${distance}.`,
            hotNodes,
            hotEdges,
            finite,
            {
                path: path.join(">"),
                distance,
            },
        );
        let amount = Infinity;
        for (const arc of pathArcs) amount = Math.min(amount, arc.capacity);
        if (!Number.isFinite(amount) || pathArcs.length === 0) amount = 0;
        for (const arc of pathArcs) {
            if (arc.direction === 1) flow[arc.edge] = (flow[arc.edge] ?? 0) + amount;
            else flow[arc.edge] = (flow[arc.edge] ?? 0) - amount;
        }
        yield frame(
            3,
            `Augment ${amount} units along the path; residual capacities update.`,
            hotNodes,
            hotEdges,
            finite,
            {
                amount,
            },
        );
        paths.push({ distance, amount });
        yield frame(
            4,
            `Record path length ${distance} carrying ${amount} units for temporal repetition.`,
            new Map(),
            new Map(),
            finite,
            {
                recorded: paths.length,
            },
        );
        if (distance > maxHorizon) {
            yield frame(
                5,
                `Shortest path length ${distance} exceeds the horizon ${maxHorizon}; stop augmenting.`,
                new Map(),
                new Map(),
                finite,
                {
                    distance,
                    horizon: maxHorizon,
                },
            );
            break;
        }
        yield frame(
            5,
            `Shortest path length ${distance} fits horizon ${maxHorizon}; continue.`,
            new Map(),
            new Map(),
            finite,
            {
                distance,
                horizon: maxHorizon,
            },
        );
    }

    const arrivals = new Map<number, number>();
    for (const horizon of horizons) {
        let total = 0;
        for (const path of paths) {
            if (path.distance <= horizon) total += path.amount * (horizon - path.distance + 1);
        }
        arrivals.set(horizon, total);
        yield frame(
            6,
            `Horizon ${horizon}: repeated paths deliver ${total} units.`,
            new Map(),
            new Map(),
            new Map(),
            {
                horizon,
                arrivals: total,
                paths: paths.filter((path) => path.distance <= horizon).length,
            },
        );
    }

    yield frame(
        7,
        `Done: earliest arrival curve ${horizons.map((h) => `${h}:${arrivals.get(h) ?? 0}`).join(", ")}.`,
        new Map(),
        new Map(),
        new Map(),
        {
            curve: horizons.map((h) => arrivals.get(h) ?? 0),
        },
    );
}

const module: AlgorithmModule = {
    id: "earliest-arrival-flow",
    name: "Earliest Arrival Flow",
    category: "flow",
    complexity: { time: "O(F E V) augmentations", space: "O(V + E)" },
    defaultInput: {
        vertices: ["S", "A", "B", "T"],
        edges: [
            ["S", "A", 2, 1],
            ["S", "B", 1, 2],
            ["A", "B", 1, 1],
            ["A", "T", 1, 2],
            ["B", "T", 2, 1],
        ],
        source: "S",
        sink: "T",
        horizons: [2, 3, 4, 5],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read the network with capacities and transit times",
        "compute shortest travel times from the source",
        "find a shortest source-sink path in the residual graph",
        "augment the bottleneck capacity along that path",
        "record the path length and the pushed amount",
        "repeat while the shortest path fits in the horizon",
        "accumulate the arrival curve from repeated paths",
        "done: report arrivals for each horizon",
    ],
    education: {
        intuition:
            "Flow over time is flow that takes time to travel. The key theorem for a single source and sink is that a temporally repeated static flow is optimal at every horizon: solve a min-cost flow with transit times as costs, split it into paths, and launch each path as early and as often as the horizon allows. Earliest arrival asks for one flow that dominates all others at every time, not just at a single deadline.",
        invariants: [
            "Each augmentation uses a shortest residual path, so path lengths never decrease.",
            "Residual capacities stay nonnegative after every augmentation.",
            "The repeated flow delivers along each path only for starting times that still fit the horizon.",
        ],
        correctness:
            "Ford and Fulkerson showed that for a horizon theta, the temporally repeated flow from a min-cost flow of value v has size (theta + 1) v minus its cost, and maximizing that over v gives the maximum dynamic flow. Augmenting in nondecreasing shortest-path order builds the min-cost flow for every value, so its repetition is simultaneously optimal for every theta: this is the earliest arrival property.",
        complexityRationale:
            "Each augmentation is one Bellman-Ford pass over the residual graph, O(V E), and the number of augmentations is bounded by the number of distinct path lengths plus the flow value, giving O(F E V) for total flow F. Space is O(V + E) for the graph and residuals.",
        uses: [
            "Evacuation planning and deadline-aware routing",
            "Traffic and communication networks where travel time matters",
            "Scheduling deliveries against a time horizon",
        ],
        references: [
            'L. R. Ford and D. R. Fulkerson, "Constructing Maximal Dynamic Flows from Static Flows", Operations Research, 1958',
            'E. Minieka, "Maximal, Lexicographic, and Dynamic Network Flows", Operations Research, 1973',
            "R. K. Ahuja, T. L. Magnanti, and J. B. Orlin, Network Flows, Chapter 19",
        ],
        workedExample:
            "On S-A(2,1), S-B(1,2), A-B(1,1), A-T(1,2), B-T(2,1) the first shortest path S-A-T has length 3 and carries 1 unit. Repeating it gives 1 arrival at time 3, 2 by time 4, 3 by time 5. Further augmentations along other paths add more arrivals, and the time-expanded network confirms each horizon total.",
    },
};

export default module;
