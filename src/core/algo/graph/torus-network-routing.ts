/**
 * torus-network-routing.ts - XY Routing on a 2D Torus
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A two-dimensional torus wraps a grid into a doughnut: every row and column is
 * a ring. Routing a packet from a source to a target uses the shortest offset
 * on each axis, moving along x first (wrapping as needed) and then along y.
 * Because each hop reduces the torus distance by one, the route is shortest,
 * and the choice is deterministic.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(diameter) hops, at most floor(w/2) + floor(h/2)
 *   Space: O(w * h) for the torus and O(diameter) for the route
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The packet's current vertex is YELLOW (comparing).
 *   - Visited vertices are BLUE (visited) and route edges GREEN (path).
 *   - The target is GREEN (sorted).
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface Task {
    width?: number;
    height?: number;
    source?: [number, number];
    target?: [number, number];
}

const DEFAULT_TASK: Task = { width: 4, height: 4, source: [0, 0], target: [3, 2] };

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const width = Math.max(1, Math.floor(task.width ?? DEFAULT_TASK.width ?? 4));
    const height = Math.max(1, Math.floor(task.height ?? DEFAULT_TASK.height ?? 4));
    const wrap = (value: number, size: number): number => {
        const v = Math.floor(value);
        return Number.isFinite(v) ? ((v % size) + size) % size : 0;
    };
    const clamp = (
        pair: [number, number] | undefined,
        fallback: [number, number],
    ): [number, number] => {
        const raw = Array.isArray(pair) ? pair : fallback;
        return [wrap(Number(raw[0]), width), wrap(Number(raw[1]), height)];
    };
    const source = clamp(task.source, DEFAULT_TASK.source as [number, number]);
    const target = clamp(task.target, DEFAULT_TASK.target as [number, number]);

    const key = (x: number, y: number): string => `${x},${y}`;
    const nodes: VisualEntity[] = [];
    for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
            nodes.push({
                id: `node-${x}-${y}`,
                type: "node",
                label: `(${x},${y})`,
                value: key(x, y),
                state: "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { x, y },
            });
        }
    }
    const edgeMap = new Map<string, VisualEdge>();
    const addEdge = (ax: number, ay: number, bx: number, by: number): void => {
        const a = `node-${ax}-${ay}`;
        const b = `node-${bx}-${by}`;
        const id = [a, b].sort().join("|");
        if (edgeMap.has(id)) return;
        edgeMap.set(id, {
            id: `edge-${id}`,
            sourceId: a,
            targetId: b,
            label: "",
            state: "idle",
            directed: false,
        });
    };
    if (width > 1) {
        for (let y = 0; y < height; y += 1) {
            for (let x = 0; x < width; x += 1) addEdge(x, y, (x + 1) % width, y);
        }
    }
    if (height > 1) {
        for (let x = 0; x < width; x += 1) {
            for (let y = 0; y < height; y += 1) addEdge(x, y, x, (y + 1) % height);
        }
    }
    const edges = [...edgeMap.values()];

    const torusDistance = ([ax, ay]: [number, number], [bx, by]: [number, number]): number => {
        const dx = Math.abs(ax - bx);
        const dy = Math.abs(ay - by);
        return Math.min(dx, width - dx) + Math.min(dy, height - dy);
    };
    const distance = torusDistance(source, target);

    const route: Array<[number, number]> = [source];
    let [cx, cy] = source;
    let wraps = 0;
    const steps: Array<{
        axis: "x" | "y";
        from: [number, number];
        to: [number, number];
        wrapped: boolean;
    }> = [];
    while (cx !== target[0] || cy !== target[1]) {
        const dx = (target[0] - cx + width) % width;
        const dy = (target[1] - cy + height) % height;
        if (cx !== target[0]) {
            const forward = dx <= width - dx;
            const next = (cx + (forward ? 1 : -1) + width) % width;
            const wrapped = (forward && next === 0) || (!forward && next === width - 1);
            steps.push({ axis: "x", from: [cx, cy], to: [next, cy], wrapped });
            cx = next;
        } else {
            const forward = dy <= height - dy;
            const next = (cy + (forward ? 1 : -1) + height) % height;
            const wrapped = (forward && next === 0) || (!forward && next === height - 1);
            steps.push({ axis: "y", from: [cx, cy], to: [cx, next], wrapped });
            cy = next;
        }
        if (steps[steps.length - 1]?.wrapped) wraps += 1;
        route.push([cx, cy]);
    }

    const routeEdges = new Set(
        steps.map(({ from, to }) => {
            const a = `node-${from[0]}-${from[1]}`;
            const b = `node-${to[0]}-${to[1]}`;
            return [a, b].sort().join("|");
        }),
    );
    const visited = new Set(route.map(([x, y]) => key(x, y)));

    let step = 0;
    const snap = (
        description: string,
        codeLineNumber: number,
        position: [number, number],
        meta: MetaValue = {},
    ): VisualFrame => {
        const entities = nodes.map((node) => {
            const [x, y] = [Number(node.metadata["x"]), Number(node.metadata["y"])];
            let state: EntityState = "unvisited";
            if (visited.has(key(x, y))) state = "visited";
            if (x === target[0] && y === target[1]) state = "sorted";
            if (x === position[0] && y === position[1]) state = "comparing";
            return { ...node, state };
        });
        const visualEdges = edges.map((edge) => ({
            ...edge,
            state: routeEdges.has(edge.id.replace(/^edge-/, ""))
                ? ("path" as EntityState)
                : ("idle" as EntityState),
        }));
        return {
            stepNumber: step++,
            entities,
            edges: visualEdges,
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                position,
                target,
                source,
                distance,
                routeLength: route.length - 1,
                wraps,
                route: route.map(([x, y]) => `(${x},${y})`),
                ...((meta as Record<string, MetaValue>) ?? {}),
            },
        };
    };

    yield snap(
        `Build a ${width} x ${height} torus and place the packet at (${source[0]},${source[1]}) heading to (${target[0]},${target[1]}).`,
        0,
        source,
    );

    let position = source;
    for (const move of steps) {
        yield snap(
            `Packet at (${position[0]},${position[1]}), target (${target[0]},${target[1]}); keep routing.`,
            1,
            position,
        );
        const dx = (target[0] - position[0] + width) % width;
        const dy = (target[1] - position[1] + height) % height;
        yield snap(
            `Offsets: dx = ${dx}, dy = ${dy} (signed shortest: ${Math.min(dx, width - dx)} on x, ${Math.min(dy, height - dy)} on y).`,
            2,
            position,
            {
                dx,
                dy,
            },
        );
        const direction =
            move.axis === "x"
                ? move.to[0] === (position[0] + 1) % width
                    ? "clockwise"
                    : "counterclockwise"
                : move.to[1] === (position[1] + 1) % height
                  ? "clockwise"
                  : "counterclockwise";
        yield snap(
            `Move along ${move.axis} ${direction}${move.wrapped ? ", wrapping around the torus" : ""}.`,
            3,
            position,
            { axis: move.axis, wrapped: move.wrapped },
        );
        position = move.to;
        yield snap(`Hop to (${position[0]},${position[1]}).`, move.axis === "x" ? 4 : 5, position);
    }

    yield {
        ...snap(
            `Done: shortest route of ${steps.length} hop(s) from (${source[0]},${source[1]}) to (${target[0]},${target[1]}).`,
            6,
            target,
        ),
        entities: nodes.map((node) => {
            const [x, y] = [Number(node.metadata["x"]), Number(node.metadata["y"])];
            return {
                ...node,
                state:
                    x === target[0] && y === target[1]
                        ? ("sorted" as EntityState)
                        : ("visited" as EntityState),
            };
        }),
    };
}

const module: AlgorithmModule = {
    id: "torus-network-routing",
    name: "Torus Network Routing (XY)",
    category: "graph",
    complexity: { time: "O(w + h)", space: "O(w * h)" },
    defaultInput: DEFAULT_TASK,
    visualType: "graph",
    run,
    pseudocode: [
        "read the torus size, source, and target",
        "while the packet is not at the target",
        "compute the signed offset to the target on each axis",
        "choose the shorter direction, wrapping around the torus",
        "move one hop along x until x matches",
        "then move one hop along y until y matches",
        "done: report the route and its length",
    ],
    education: {
        intuition:
            "On a ring the shortest way around is whichever direction is closer, and a torus is just a ring in each axis. XY routing fixes x first, then y, always stepping in the shorter direction. Each hop strictly decreases the remaining torus distance, so the packet never wanders.",
        invariants: [
            "Every consecutive pair of route vertices is adjacent on the torus, including across the wrap edges.",
            "After each hop the torus distance to the target drops by exactly one.",
            "The packet stays at the target once it arrives, because both offsets become zero.",
        ],
        correctness:
            "The offset on an axis is measured modulo the torus size, so stepping toward the smaller of the two directions reduces that axis distance by one and never changes the other axis. Repeating until both offsets are zero reaches the target. Since the initial distance is a lower bound on any route and the produced route has exactly that many hops, the route is shortest.",
        complexityRationale:
            "There are at most floor(w/2) + floor(h/2) hops, each doing O(1) work, so the route costs O(w + h) time. Storing the torus takes O(w * h) space and the route O(w + h).",
        uses: [
            "Interconnection networks in parallel computers",
            "On-chip network routing with wraparound links",
            "Teaching deterministic deadlock-free routing",
        ],
        references: [
            "Dally and Towles, Principles and Practices of Interconnection Networks, 2004",
            "Dally and Seitz, Deadlock-free message routing in multiprocessor interconnection networks, IEEE Transactions on Computers 1987",
        ],
        workedExample:
            "On a 4 x 4 torus from (0,0) to (3,2): dx = 3, so the shorter way is one step backward to x = 3; dy = 2 is a tie, so step forward twice to y = 2. The route (0,0), (3,0), (3,1), (3,2) has 3 hops, exactly the torus distance.",
    },
};

export default module;
