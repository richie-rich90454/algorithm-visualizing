/**
 * facility-location-primal-dual.ts – Uncapacitated Facility Location
 * (Jain-Vazirani primal-dual)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Clients must be served by facilities. Opening facility i costs f_i and
 * connecting client j to it costs c_ij. The goal is to choose facilities and
 * connections minimizing the total. The natural integer program has an
 * integrality gap, so this module solves its linear relaxation's dual and
 * turns the dual solution into a provably good integer solution.
 *
 * The dual raises one variable α_j per client. Client j contributes α_j to
 * every facility within distance α_j, and facility i may not receive more than
 * f_i. When a facility becomes tight it opens, and every client within its
 * α_j connects. Connected clients stop raising, which keeps the dual feasible.
 * A pruning pass then removes facilities that are no longer needed.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O((F·C)²) for the event loop on F facilities and C clients
 *   Space: O(F·C) for the connection costs and the dual variables
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Facilities and clients are circles; open facilities are GREEN.
 *   - Clients contributing to the tight facility are YELLOW (comparing).
 *   - Realized connections are CYAN (path); closed facilities turn gray.
 *   - Node labels carry the current α_j and f_i values.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The dual stays feasible, so Σ α_j is a lower bound on the optimum.
 *   - Raising stops when every client can reach an open facility.
 *   - Pruning guarantees a constant-factor approximation.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface FacilityInput {
    opening?: number[];
    connection?: number[][];
    facilities?: string[];
    clients?: string[];
}

const DEFAULT_OPENING = [4, 5, 6];
const DEFAULT_CONNECTION = [
    [1, 3, 6],
    [2, 4, 3],
    [5, 1, 2],
    [3, 3, 4],
    [6, 5, 1],
];

const EPS = 1e-9;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as FacilityInput | null) ?? {};
    const opening = (task.opening ?? DEFAULT_OPENING).map((value) => Math.max(0, value));
    const connection = task.connection ?? DEFAULT_CONNECTION;
    const facilityCount = opening.length;
    const clientCount = connection.length;
    const facilityNames = task.facilities ?? opening.map((_, i) => `F${i}`);
    const clientNames = task.clients ?? connection.map((_, j) => `C${j}`);

    const alpha = new Array<number>(clientCount).fill(0);
    const open = new Array<boolean>(facilityCount).fill(false);
    const connected = new Array<boolean>(clientCount).fill(false);
    const via = new Array<number>(clientCount).fill(-1);
    const openingOrder: number[] = [];

    const nodes: VisualEntity[] = [
        ...facilityNames.map((label, index) => ({
            id: `node-${label}`,
            type: "node" as const,
            label,
            value: label,
            state: "unvisited" as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { kind: "facility", index },
        })),
        ...clientNames.map((label, index) => ({
            id: `node-${label}`,
            type: "node" as const,
            label,
            value: label,
            state: "unvisited" as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { kind: "client", index },
        })),
    ];

    const contributors = (facility: number): number[] => {
        const list: number[] = [];
        for (let j = 0; j < clientCount; j += 1) {
            if ((alpha[j] ?? 0) > (connection[j]?.[facility] ?? Infinity) + EPS) list.push(j);
        }
        return list;
    };

    const rateCount = (facility: number): number => {
        let count = 0;
        for (let j = 0; j < clientCount; j += 1) {
            if (!connected[j] && (alpha[j] ?? 0) >= (connection[j]?.[facility] ?? Infinity) - EPS) count += 1;
        }
        return count;
    };

    const contribution = (facility: number): number => {
        let sum = 0;
        for (let j = 0; j < clientCount; j += 1) {
            sum += Math.max(0, (alpha[j] ?? 0) - (connection[j]?.[facility] ?? 0));
        }
        return sum;
    };

    const edgesForFrame = (tight: number, pruneCandidate: number): VisualEdge[] => {
        const edges: VisualEdge[] = [];
        for (let j = 0; j < clientCount; j += 1) {
            if (connected[j] && via[j] !== undefined && via[j]! >= 0) {
                const i = via[j] as number;
                edges.push({
                    id: `conn-${j}-${i}`,
                    sourceId: `node-${clientNames[j]}`,
                    targetId: `node-${facilityNames[i]}`,
                    label: String(connection[j]?.[i] ?? 0),
                    state: "path",
                    directed: false,
                });
            }
        }
        if (tight >= 0) {
            for (const j of contributors(tight)) {
                edges.push({
                    id: `bid-${j}-${tight}`,
                    sourceId: `node-${clientNames[j]}`,
                    targetId: `node-${facilityNames[tight]}`,
                    label: String(alpha[j] ?? 0),
                    state: "comparing",
                    directed: true,
                });
            }
        }
        if (pruneCandidate >= 0) {
            for (let j = 0; j < clientCount; j += 1) {
                if (via[j] === pruneCandidate) {
                    for (let i = 0; i < facilityCount; i += 1) {
                        if (i !== pruneCandidate && open[i] && (connection[j]?.[i] ?? Infinity) <= (alpha[j] ?? 0) + EPS) {
                            edges.push({
                                id: `alt-${j}-${i}`,
                                sourceId: `node-${clientNames[j]}`,
                                targetId: `node-${facilityNames[i]}`,
                                label: String(connection[j]?.[i] ?? 0),
                                state: "highlight",
                                directed: false,
                            });
                        }
                    }
                }
            }
        }
        return edges;
    };

    let step = 0;
    const snap = (
        description: string,
        line: number,
        tight = -1,
        pruneCandidate = -1,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities = nodes.map((node) => {
            const copy = { ...node, metadata: { ...node.metadata } };
            if (copy.metadata["kind"] === "facility") {
                const index = copy.metadata["index"] as number;
                copy.label = `${facilityNames[index]}${open[index] ? " open" : ` f=${opening[index]}`}`;
                copy.state = open[index] ? "sorted" : index === tight ? "comparing" : index === pruneCandidate ? "error" : "unvisited";
            } else {
                const index = copy.metadata["index"] as number;
                copy.label = `${clientNames[index]} α=${Number((alpha[index] ?? 0).toFixed(2))}`;
                copy.state = connected[index] ? "sorted" : index !== -1 && contributors(tight).includes(index) ? "comparing" : "unvisited";
            }
            return copy;
        });
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges: edgesForFrame(tight, pruneCandidate),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                alpha: alpha.map((value) => Number(value.toFixed(4))),
                dual: Number(alpha.reduce((sum, value) => sum + value, 0).toFixed(4)),
                open: open.map((value) => value),
                connected: connected.filter(Boolean).length,
                clients: clientCount,
                ...meta,
            },
        };
        step += 1;
        return frame;
    };

    yield snap(
        `Facility location with ${facilityCount} facilities and ${clientCount} clients: all α_j start at 0 and no facility is open.`,
        0,
    );

    // Connect anything already within reach of an open facility.
    const connectReachable = (): number[] => {
        const newly: number[] = [];
        for (let j = 0; j < clientCount; j += 1) {
            if (connected[j]) continue;
            for (let i = 0; i < facilityCount; i += 1) {
                if (open[i] && (connection[j]?.[i] ?? Infinity) <= (alpha[j] ?? 0) + EPS) {
                    connected[j] = true;
                    via[j] = i;
                    newly.push(j);
                    break;
                }
            }
        }
        return newly;
    };

    let guard = 0;
    for (;;) {
        if (guard > 500) break;
        guard += 1;

        const newly = connectReachable();
        if (newly.length > 0) {
            yield snap(
                `Connect ${newly.map((j) => clientNames[j]).join(", ")} to an open facility within α_j; those clients stop raising.`,
                4,
            );
        }
        if (connected.every(Boolean)) break;

        // Open every facility whose dual constraint is already tight.
        const tightNow: number[] = [];
        for (let i = 0; i < facilityCount; i += 1) {
            if (!open[i] && contribution(i) >= (opening[i] ?? 0) - EPS) tightNow.push(i);
        }
        if (tightNow.length > 0) {
            for (const i of tightNow) {
                yield snap(
                    `Facility ${facilityNames[i]} is tight: contributions reach f=${opening[i]}.`,
                    2,
                    i,
                );
                open[i] = true;
                openingOrder.push(i);
                yield snap(`Open facility ${facilityNames[i]} now that its dual constraint is tight.`, 3, i);
            }
            continue;
        }

        // Next event: a facility becomes tight or a client reaches a facility.
        let delta = Infinity;
        for (let i = 0; i < facilityCount; i += 1) {
            if (open[i]) continue;
            const count = rateCount(i);
            if (count > 0) {
                delta = Math.min(delta, ((opening[i] ?? 0) - contribution(i)) / count);
            }
        }
        for (let j = 0; j < clientCount; j += 1) {
            if (connected[j]) continue;
            for (let i = 0; i < facilityCount; i += 1) {
                const distance = connection[j]?.[i] ?? Infinity;
                if (distance > (alpha[j] ?? 0) + EPS) delta = Math.min(delta, distance - (alpha[j] ?? 0));
            }
        }
        if (!Number.isFinite(delta) || delta <= EPS) {
            // No further event is possible; stop raising.
            break;
        }
        for (let j = 0; j < clientCount; j += 1) {
            if (!connected[j]) alpha[j] = (alpha[j] ?? 0) + delta;
        }
        yield snap(
            `Raise every unconnected α_j by ${delta.toFixed(3)}; the dual lower bound is now ${alpha.reduce((sum, value) => sum + value, 0).toFixed(3)}.`,
            1,
            -1,
            -1,
            { delta: Number(delta.toFixed(4)) },
        );
    }

    // Prune facilities that can be closed without sacrificing any connection.
    for (const i of [...openingOrder].reverse()) {
        if (!open[i]) continue;
        const served = via.map((facility, client) => ({ facility, client })).filter((entry) => entry.facility === i);
        const replaceable = served.every(({ client }) =>
            open.some(
                (isOpen, other) =>
                    other !== i && isOpen && (connection[client]?.[other] ?? Infinity) <= (alpha[client] ?? 0) + EPS,
            ),
        );
        if (replaceable) {
            open[i] = false;
            for (const { client } of served) {
                const alternative = open.findIndex(
                    (isOpen, other) => isOpen && (connection[client]?.[other] ?? Infinity) <= (alpha[client] ?? 0) + EPS,
                );
                via[client] = alternative;
            }
            yield snap(`Prune ${facilityNames[i]}: every client it served has another open facility within α_j.`, 5, -1, i);
        } else {
            yield snap(`Keep ${facilityNames[i]}: at least one served client has no alternative within α_j.`, 5, -1, i);
        }
    }

    const openIndices = open.map((value, index) => (value ? index : -1)).filter((index) => index >= 0);
    const assignment = new Array<number>(clientCount).fill(-1);
    let total = openIndices.reduce((sum, i) => sum + (opening[i] ?? 0), 0);
    for (let j = 0; j < clientCount; j += 1) {
        let best = -1;
        let bestCost = Infinity;
        for (const i of openIndices) {
            const cost = connection[j]?.[i] ?? Infinity;
            if (cost < bestCost) {
                bestCost = cost;
                best = i;
            }
        }
        assignment[j] = best;
        if (best >= 0) total += bestCost;
    }

    yield snap(
        `Done: open ${openIndices.map((i) => facilityNames[i]).join(", ") || "none"}; assignment ${assignment
            .map((i, j) => `${clientNames[j]}→${i >= 0 ? facilityNames[i] : "?"}`)
            .join(", ")} with total cost ${total}.`,
        6,
        -1,
        -1,
        {
            cost: total,
            openFacilities: openIndices.map((i) => facilityNames[i]),
            assignment: assignment.map((i, j) => `${clientNames[j]}→${i >= 0 ? facilityNames[i] : "?"}`),
            dual: Number(alpha.reduce((sum, value) => sum + value, 0).toFixed(4)),
        },
    );
}

const module: AlgorithmModule = {
    id: "facility-location-primal-dual",
    name: "Facility Location (Primal-Dual)",
    category: "flow",
    complexity: { time: "O((F·C)²)", space: "O(F·C)" },
    defaultInput: {
        opening: DEFAULT_OPENING,
        connection: DEFAULT_CONNECTION,
        facilities: ["F0", "F1", "F2"],
        clients: ["C0", "C1", "C2", "C3", "C4"],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "α_j ← 0 for every client; no facility open; no client connected",
        "raise α_j of every unconnected client at the same rate",
        "when Σ α_j over clients with c_ij ≤ α_j reaches f_i, facility i is tight",
        "open each tight facility",
        "connect every client j with c_ij ≤ α_j; it stops raising",
        "prune facilities that can be closed without losing a connection",
        "done: assign each client to its nearest open facility",
    ],
    education: {
        intuition:
            "Think of each client holding a growing budget α_j. A facility opens as soon as the clients that can already afford to reach it have offered it its full opening cost. Once a facility is open, any client that can reach it is served and stops bidding. The budgets are the dual variables of a linear program, so their sum is a lower bound on any solution, which is what makes the final assignment provably close to optimal.",
        invariants: [
            "For every facility i, the sum of α_j over clients that can reach it is at most f_i.",
            "A client is connected only to a facility whose distance is within its α_j.",
            "Σ α_j never exceeds the optimal facility location cost.",
        ],
        correctness:
            "The dual constraints are maintained because a facility is opened exactly when its constraint becomes tight, and a client stops contributing as soon as it is connected. Hence the dual remains feasible and weakly bounds the optimum. When raising stops every client is connected, so the assignment is feasible. The pruning step removes a facility only when each client it served has another open facility no farther than its α_j, so after pruning every client still has an open facility within α_j. Therefore the assignment cost is at most the total opening cost plus Σ α_j, and a charging argument over the tight facilities bounds the opening cost by twice the dual, giving a constant-factor approximation.",
        complexityRationale:
            "Each event either opens a facility or raises a client to the next breakpoint; with F·C breakpoints and O(F) work to recompute contributions per event, the loop is O((F·C)²). The connection matrix and the per-client dual variables need O(F·C) storage.",
        uses: [
            "Placing warehouses, servers, or clinics to serve demand",
            "Teaching LP duality on an integer program with a gap",
            "A building block for clustering and network design heuristics",
        ],
        references: [
            "K. Jain and V. V. Vazirani, Approximation Algorithms for Metric Facility Location and k-Median Problems Using the Primal-Dual Schema and Lagrangian Relaxation, J. ACM 2001",
            "D. Shmoys, E. Tardos, and K. Aardal, Approximation Algorithms for Facility Location Problems, STOC 1997",
        ],
        workedExample:
            "With two facilities of opening cost 4 and 5 and clients at distances 1 and 3, both α values rise together. Client one starts contributing to facility 0 once α passes 1, client two once α passes 3, and at α = 4 the contributions total 4. Facility 0 opens, both clients connect, and the cost is 4 + 1 + 3 = 8.",
    },
};

export default module;
