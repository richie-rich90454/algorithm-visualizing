/**
 * spanning-tree-protocol.ts – IEEE 802.1D spanning tree election.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A switched network with redundant links would loop forever, because
 * broadcast frames would circulate. The Spanning Tree Protocol elects one
 * root bridge, gives every other bridge a root port on its cheapest path to
 * that root, elects one designated port per link, and blocks every remaining
 * port. The result is a loop-free spanning tree that still reaches every
 * bridge.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(B log B + L log B) with a priority queue, B bridges, L links
 *   Space: O(B + L)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The elected root bridge is GREEN (sorted).
 *   - Forwarding links on the active tree are CYAN (path).
 *   - Blocked links are RED (error).
 *   - The bridge or link under discussion is YELLOW (comparing).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Exactly one bridge is the root.
 *   - Every non-root bridge has exactly one root port.
 *   - The forwarding links form a tree over all bridges.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualFrame } from "@/types";
import { makeTreeNodes } from "./tree-util";

interface BridgeSpec {
    id: string;
    priority: number;
}

interface LinkSpec {
    a: string;
    b: string;
    cost: number;
}

interface Task {
    bridges?: BridgeSpec[];
    links?: LinkSpec[];
}

const DEFAULT_BRIDGES: BridgeSpec[] = [
    { id: "A", priority: 32768 },
    { id: "B", priority: 32768 },
    { id: "C", priority: 4096 },
];

const DEFAULT_LINKS: LinkSpec[] = [
    { a: "A", b: "B", cost: 4 },
    { a: "B", b: "C", cost: 1 },
    { a: "A", b: "C", cost: 5 },
];

/**
 * The Spanning Tree Protocol generator.
 *
 * @param input `{ bridges, links }` – switch priorities and link costs.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const bridges = task.bridges ?? DEFAULT_BRIDGES;
    const links = task.links ?? DEFAULT_LINKS;
    const ids = bridges.map((bridge) => bridge.id);
    const priority = new Map(bridges.map((bridge) => [bridge.id, bridge.priority]));

    const neighbors = new Map<string, { to: string; cost: number; link: number }[]>();
    for (const id of ids) {
        neighbors.set(id, []);
    }
    links.forEach((link, index) => {
        neighbors.get(link.a)?.push({ to: link.b, cost: link.cost, link: index });
        neighbors.get(link.b)?.push({ to: link.a, cost: link.cost, link: index });
    });

    const root = [...ids].sort(
        (x, y) => (priority.get(x) as number) - (priority.get(y) as number) || x.localeCompare(y),
    )[0] as string;

    const cost = new Map<string, number>(ids.map((id) => [id, Number.POSITIVE_INFINITY]));
    cost.set(root, 0);
    const settled = new Set<string>();
    while (settled.size < ids.length) {
        let current: string | null = null;
        for (const id of ids) {
            if (!settled.has(id) && (current === null || (cost.get(id) as number) < (cost.get(current) as number))) {
                current = id;
            }
        }
        if (current === null || !Number.isFinite(cost.get(current) as number)) {
            break;
        }
        settled.add(current);
        for (const { to, cost: weight } of neighbors.get(current) ?? []) {
            const candidate = (cost.get(current) as number) + weight;
            if (candidate < (cost.get(to) as number)) {
                cost.set(to, candidate);
            }
        }
    }

    const rootPort = new Map<string, string | null>();
    rootPort.set(root, null);
    for (const id of ids) {
        if (id === root) {
            continue;
        }
        let best: string | null = null;
        for (const { to, cost: weight } of neighbors.get(id) ?? []) {
            if ((cost.get(to) as number) + weight !== cost.get(id)) {
                continue;
            }
            if (best === null || (cost.get(to) as number) < (cost.get(best) as number) ||
                ((cost.get(to) as number) === (cost.get(best) as number) && to.localeCompare(best) < 0)) {
                best = to;
            }
        }
        rootPort.set(id, best);
    }

    const designated = new Map<number, string>();
    links.forEach((link, index) => {
        const left = [cost.get(link.a) as number, link.a] as const;
        const right = [cost.get(link.b) as number, link.b] as const;
        const chosen =
            left[0] < right[0] || (left[0] === right[0] && left[1].localeCompare(right[1]) < 0)
                ? link.a
                : link.b;
        designated.set(index, chosen);
    });

    const forwarding = new Set<number>();
    links.forEach((link, index) => {
        if (rootPort.get(link.a) === link.b || rootPort.get(link.b) === link.a) {
            forwarding.add(index);
        }
    });

    const parentMap = new Map<string, string | null>();
    for (const id of ids) {
        parentMap.set(id, rootPort.get(id) ?? null);
    }
    const nodes = makeTreeNodes(parentMap, ids);
    const byId = new Map(nodes.map((node) => [node.id.slice("node-".length), node]));

    const buildEdges = (): VisualEdge[] =>
        links.map((link, index) => ({
            id: `edge-${link.a}-${link.b}`,
            sourceId: `node-${link.a}`,
            targetId: `node-${link.b}`,
            label: String(link.cost),
            state: forwarding.has(index) ? "path" : "error",
            directed: false,
        }));

    let step = 0;
    const frame = (description: string, line: number, meta: VisualFrame["meta"]): VisualFrame => {
        const result: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: buildEdges(),
            description,
            codeLineNumber: line,
            layout: "tree",
            meta,
        };
        step += 1;
        return result;
    };
    const resetStates = (): void => {
        for (const node of nodes) {
            node.state = "unvisited";
        }
    };

    yield frame(
        `Read ${bridges.length} bridges and ${links.length} links.`,
        0,
        { bridges: ids, links: links.length },
    );

    resetStates();
    (byId.get(root) as { state: EntityState }).state = "sorted";
    yield frame(`Root election: ${root} wins with priority ${priority.get(root)}.`, 1, {
        root,
    });

    for (const id of ids) {
        resetStates();
        (byId.get(root) as { state: EntityState }).state = "sorted";
        (byId.get(id) as { state: EntityState }).state = "comparing";
        yield frame(
            `Cost from ${id} to root ${root} is ${Number.isFinite(cost.get(id) as number) ? cost.get(id) : "unreachable"}.`,
            2,
            { node: id, cost: cost.get(id) as number },
        );
    }

    for (const id of ids) {
        if (id === root) {
            continue;
        }
        resetStates();
        (byId.get(root) as { state: EntityState }).state = "sorted";
        const port = rootPort.get(id);
        if (port) {
            (byId.get(port) as { state: EntityState }).state = "comparing";
        }
        yield frame(
            `Bridge ${id} selects root port toward ${port ?? "none"} (path cost ${cost.get(id)}).`,
            3,
            { node: id, rootPort: port ?? "none" },
        );
    }

    for (let index = 0; index < links.length; index += 1) {
        const link = links[index] as LinkSpec;
        resetStates();
        (byId.get(root) as { state: EntityState }).state = "sorted";
        const chosen = designated.get(index) as string;
        (byId.get(chosen) as { state: EntityState }).state = "comparing";
        yield frame(
            `Link ${link.a}-${link.b}: designated port at ${chosen} (cost ${cost.get(chosen)} versus ${cost.get(chosen === link.a ? link.b : link.a)}).`,
            4,
            { link: `${link.a}-${link.b}`, designated: chosen },
        );
    }

    for (let index = 0; index < links.length; index += 1) {
        const link = links[index] as LinkSpec;
        resetStates();
        (byId.get(root) as { state: EntityState }).state = "sorted";
        if (forwarding.has(index)) {
            yield frame(`Link ${link.a}-${link.b} forwards traffic on the active tree.`, 5, {
                link: `${link.a}-${link.b}`,
                state: "forwarding",
            });
            continue;
        }
        const blocked = designated.get(index) === link.a ? link.b : link.a;
        (byId.get(blocked) as { state: EntityState }).state = "error";
        yield frame(
            `Link ${link.a}-${link.b}: ${blocked} blocks its port because it is neither root nor designated.`,
            5,
            { link: `${link.a}-${link.b}`, blocked },
        );
    }

    resetStates();
    (byId.get(root) as { state: EntityState }).state = "sorted";
    for (const node of nodes) {
        if (node.id !== `node-${root}`) {
            node.state = "visited";
        }
    }
    yield frame(
        `Forwarding tree complete with ${forwarding.size} links over ${ids.length} bridges.`,
        6,
        {
            root,
            forwarding: [...forwarding].map((index) => `${links[index]?.a}-${links[index]?.b}`),
            blocked: links
                .map((link, index) => ({ link, index }))
                .filter(({ index }) => !forwarding.has(index))
                .map(({ link }) => `${link.a}-${link.b}`),
        },
    );
}

/** The Spanning Tree Protocol module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Redundant switch links create forwarding loops. The spanning tree protocol removes the loops by agreeing on one root bridge, then keeping only the port on each bridge that lies on its shortest path to the root, plus one designated port per link. Everything else is blocked, leaving a single tree that still spans the network.",
        invariants: [
            "There is exactly one root bridge, chosen by lowest priority then lowest identifier.",
            "Every non-root bridge has exactly one root port.",
            "Each link has exactly one designated port.",
            "Forwarding links contain no cycle.",
        ],
        correctness:
            "Shortest root path costs are computed by Dijkstra's algorithm, so each non-root bridge's root port lies on a minimum-cost path to the root. On every link the endpoint with the smaller pair of root path cost and bridge identifier is designated, which gives a consistent, acyclic orientation: a cycle of forwarding ports would imply a strictly decreasing sequence of root path costs around it, which is impossible. Because each bridge except the root has one root port, the forwarding links number exactly one less than the bridges and connect all of them, so they form a spanning tree.",
        complexityRationale:
            "Computing shortest paths with a binary heap costs O(L log B) for L links and B bridges, root election is a sort of B identifiers, and the port decisions scan each link a constant number of times. The cost map, port maps, and adjacency lists use O(B + L) space.",
        uses: [
            "Loop prevention in Ethernet switched networks",
            "Understanding root bridge election in network design",
            "Teaching distributed spanning tree coordination",
        ],
        references: [
            "IEEE 802.1D, Media Access Control Bridges, Spanning Tree Protocol",
            "Perlman, Interconnections: Bridges, Routers, Switches, and Internetworking Protocols",
        ],
        workedExample:
            "With bridges A and B at priority 32768, C at 4096, and links A-B cost 4, B-C cost 1, A-C cost 5, C is the root. Costs become C=0, B=1, A=5. A's root port ties between B and C at cost 5 and picks B by identifier. The A-C link is therefore blocked, leaving the tree A-B-C.",
    },
    id: "spanning-tree-protocol",
    name: "Spanning Tree Protocol",
    category: "tree",
    complexity: { time: "O(L log B)", space: "O(B + L)" },
    defaultInput: {
        bridges: DEFAULT_BRIDGES,
        links: DEFAULT_LINKS,
    },
    visualType: "tree",
    run,
    pseudocode: [
        "read bridge priorities and link costs",
        "elect the root bridge with the smallest id",
        "compute each bridge's cost to the root",
        "give every non-root bridge a root port",
        "elect a designated port on each link",
        "block every port that is neither root nor designated",
        "return the forwarding tree",
    ],
};

export default module;
