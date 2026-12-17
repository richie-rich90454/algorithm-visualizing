/**
 * clos-network-routing.ts – Rearrangeable routing in a three-stage Clos network.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A Clos network has r input switches with n inlets each, m middle switches,
 * and r output switches with n outlets each. A permutation of the r·n ports is
 * routed by first building a bipartite multigraph between input and output
 * switches: every port contributes one edge from its input switch to the
 * switch that owns its destination. That graph is n-regular on both sides, so
 * its edges split into n perfect matchings. Each matching is assigned to one
 * middle switch, which yields a conflict-free path for every port whenever
 * m ≥ n (the Clos condition for rearrangeable nonblocking operation).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n² · r²) for the matching rounds
 *   Space: O(n · r) for the demands and the routing tables
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Input switches are BLUE, middle switches PURPLE, output switches GREEN.
 *   - Demands handled in the current round are YELLOW (active).
 *   - Established routes are GREEN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Each middle switch is used at most once per input and per output switch.
 *   - Every port ends at the output switch that owns its destination.
 */

import type { AlgorithmModule, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface ClosInput {
    groups?: number;
    inlets?: number;
    middles?: number;
    permutation?: number[];
}

interface Demand {
    id: string;
    input: number;
    output: number;
    port: number;
}

/** Kuhn's augmenting-path matching on a simple bipartite graph. */
function perfectMatching(size: number, connected: boolean[][]): number[] {
    const matchOutput = new Array<number>(size).fill(-1);

    const tryAssign = (input: number, seen: boolean[]): boolean => {
        for (let output = 0; output < size; output += 1) {
            if (!connected[input][output] || seen[output]) {
                continue;
            }
            seen[output] = true;
            if (matchOutput[output] === -1 || tryAssign(matchOutput[output], seen)) {
                matchOutput[output] = input;
                return true;
            }
        }
        return false;
    };

    for (let input = 0; input < size; input += 1) {
        tryAssign(input, new Array<boolean>(size).fill(false));
    }
    return matchOutput;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ClosInput | null) ?? {};
    const groups = Math.max(1, Math.min(6, Math.trunc(task.groups ?? 3)));
    const inlets = Math.max(1, Math.min(4, Math.trunc(task.inlets ?? 2)));
    const middles = Math.max(inlets, Math.min(6, Math.trunc(task.middles ?? inlets)));
    const ports = groups * inlets;

    const fallback = Array.from(
        { length: ports },
        (_, index) => (index + Math.floor(ports / 2)) % ports,
    );
    const supplied = Array.isArray(task.permutation) ? task.permutation : [];
    const valid =
        supplied.length === ports &&
        new Set(supplied).size === ports &&
        supplied.every((value) => Number.isInteger(value) && value >= 0 && value < ports);
    const permutation = valid ? supplied : fallback;

    const nodes: VisualEntity[] = [];
    const pushNodes = (
        kind: string,
        count: number,
        state: "active" | "visited" | "highlight",
    ): void => {
        for (let index = 0; index < count; index += 1) {
            nodes.push({
                id: `node-${kind}-${index}`,
                type: "node",
                label: `${kind[0].toUpperCase()}${index}`,
                value: `${kind}-${index}`,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { kind, index },
            });
        }
    };
    pushNodes("input", groups, "active");
    pushNodes("middle", middles, "visited");
    pushNodes("output", groups, "highlight");

    const edges: VisualEdge[] = [];
    const edgeIndex = new Map<string, VisualEdge>();
    const addRouteEdge = (id: string, source: string, target: string): VisualEdge => {
        const edge: VisualEdge = {
            id,
            sourceId: source,
            targetId: target,
            label: "",
            state: "idle",
            directed: true,
        };
        edges.push(edge);
        edgeIndex.set(id, edge);
        return edge;
    };

    let step = 0;
    const frame = (
        description: string,
        line: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta,
    });

    yield frame(
        `Clos network: ${groups} input and output switches, ${middles} middle switches, ${inlets} inlets each.`,
        0,
        { groups, inlets, middles, ports, permutation: [...permutation] },
    );

    const demands: Demand[] = [];
    for (let port = 0; port < ports; port += 1) {
        demands.push({
            id: `demand-${port}`,
            input: Math.floor(port / inlets),
            output: Math.floor(permutation[port] / inlets),
            port,
        });
    }
    yield frame(
        `Each of the ${ports} ports contributes one demand edge from its input switch to its destination switch.`,
        1,
        { demands: demands.map((demand) => [demand.port, demand.input, demand.output]) },
    );

    yield frame(
        `Every input and output switch has degree ${inlets}, so the demand graph is ${inlets}-regular.`,
        2,
        { groups, inlets },
    );

    const remaining = demands.map((demand) => ({ ...demand }));
    const middleOfPort = new Array<number>(ports).fill(-1);

    for (let round = 0; round < inlets; round += 1) {
        const connected = Array.from({ length: groups }, () =>
            new Array<boolean>(groups).fill(false),
        );
        for (const demand of remaining) {
            connected[demand.input][demand.output] = true;
        }
        const matchOutput = perfectMatching(groups, connected);

        yield frame(
            `Round ${round + 1}: a perfect matching covers every switch once in the remaining demand graph.`,
            3,
            { round: round + 1, matching: matchOutput.map((input, output) => [input, output]) },
        );

        const matchedPorts: number[] = [];
        for (let output = 0; output < groups; output += 1) {
            const inputSwitch = matchOutput[output];
            const demandIndex = remaining.findIndex(
                (demand) => demand.input === inputSwitch && demand.output === output,
            );
            if (inputSwitch === -1 || demandIndex === -1) {
                continue;
            }
            const [demand] = remaining.splice(demandIndex, 1);
            middleOfPort[demand.port] = round;
            matchedPorts.push(demand.port);

            addRouteEdge(
                `route-${demand.port}-in`,
                `node-input-${demand.input}`,
                `node-middle-${round}`,
            );
            addRouteEdge(
                `route-${demand.port}-out`,
                `node-middle-${round}`,
                `node-output-${demand.output}`,
            );
            const inbound = edgeIndex.get(`route-${demand.port}-in`);
            const outbound = edgeIndex.get(`route-${demand.port}-out`);
            if (inbound) inbound.state = "active";
            if (outbound) outbound.state = "active";
        }

        yield frame(
            `Assign this matching to middle switch ${round}: each matched port gets a dedicated path.`,
            4,
            { round: round + 1, middle: round, ports: [...matchedPorts] },
        );

        yield frame(
            `Remove the matched demands; the remainder is still regular for the next round.`,
            5,
            { round: round + 1, remaining: remaining.length },
        );
    }

    for (const edge of edges) {
        edge.state = "path";
    }

    const routing = permutation.map((destination, port) => ({
        port,
        destination,
        middle: middleOfPort[port],
    }));

    yield frame(`Route all ${ports} ports through their assigned middle switches.`, 6, {
        routing: routing.map((entry) => [entry.port, entry.middle, entry.destination]),
    });

    yield frame(
        `Done: every port reaches its destination and no switch is used twice on the same side of a middle switch.`,
        7,
        { ports, middles, groups },
    );
}

const module: AlgorithmModule = {
    id: "clos-network-routing",
    name: "Clos Network Routing",
    category: "graph",
    complexity: { time: "O(n² · r²)", space: "O(n · r)" },
    defaultInput: {
        groups: 3,
        inlets: 2,
        middles: 2,
        permutation: [5, 2, 0, 4, 1, 3],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "build the demand multigraph between input and output switches",
        "each port adds one edge from its input switch to its destination's output switch",
        "every vertex has degree n, so the demand graph is n-regular bipartite",
        "repeat n times: find a perfect matching in the remaining multigraph",
        "assign that matching to the next middle switch",
        "remove the matched edges from the demand graph",
        "connect each port through its assigned middle switch",
        "done: every port reaches its destination with no switch conflict",
    ],
    education: {
        intuition:
            "Ignore the middle stage first: each port is just a demand connecting an input switch to an output switch. Because every switch has exactly n demands, that bipartite graph is n-regular and can be peeled into n perfect matchings. Give each matching its own middle switch and every path becomes conflict-free.",
        invariants: [
            "Before round k the remaining demand graph is still regular of degree n − k.",
            "Every matched pair uses a distinct input switch and a distinct output switch.",
            "After round k, each port handled so far owns a unique middle switch.",
        ],
        correctness:
            "A regular bipartite multigraph always has a perfect matching (Hall's condition follows from regularity), so each round succeeds. Assigning matching k to middle switch k gives each input switch at most one use of that middle switch and the same for each output switch. After n rounds every port is routed, which is exactly a valid Clos routing.",
        complexityRationale:
            "There are n rounds. In each round Kuhn's algorithm runs on r + r vertices and at most n·r demand edges, costing O(n · r²), for O(n² · r²) overall. Storing demands and routing tables takes O(n · r).",
        uses: [
            "Telephone switching systems",
            "Data-center fabrics and packet switches",
            "Load-balanced interconnects in parallel computers",
        ],
        references: [
            "Clos, A Study of Non-Blocking Switching Networks, Bell System Technical Journal, 1953",
            "Beneš, Mathematical Theory of Connecting Networks and Telephone Traffic, 1965",
        ],
        workedExample:
            "With 3 switches of 2 ports and 2 middle switches, a permutation of 6 ports produces a 2-regular bipartite demand graph. Two perfect matchings color the demands; the first goes through middle switch 0 and the second through middle switch 1.",
    },
};

export default module;
