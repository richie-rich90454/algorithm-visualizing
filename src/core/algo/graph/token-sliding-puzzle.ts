/**
 * token-sliding-puzzle.ts - Token Sliding on a Graph
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Numbered tokens occupy all but one vertex of a graph. A move slides one
 * token into the adjacent empty vertex - the graph version of the fifteen
 * puzzle. Given a start and a goal arrangement, breadth-first search over
 * configurations finds a shortest sequence of slides, or proves that no
 * sequence exists.
 *
 * On a path the relative order of tokens can never change, so many goals are
 * unreachable. On a cycle the tokens can rotate around the hole.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V! * V) in the worst case, much less for small token counts
 *   Space: O(V!) for the visited set and parent pointers
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Node labels are the token numbers; the hole is shown as a dot.
 *   - The hole is YELLOW, tokens are BLUE, the moved token flashes ORANGE.
 *   - The edge used by a slide is highlighted.
 */

import type { AlgorithmModule, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

type Adj = Record<string, string[]>;

function undirectedEdges(adjacency: Adj): Array<[string, string]> {
    const seen = new Set<string>();
    const out: Array<[string, string]> = [];
    for (const a of Object.keys(adjacency).sort()) {
        for (const b of [...(adjacency[a] ?? [])].sort()) {
            if (!adjacency[b] || a === b) continue;
            const key = a < b ? `${a}|${b}` : `${b}|${a}`;
            if (seen.has(key)) continue;
            seen.add(key);
            out.push(a < b ? [a, b] : [b, a]);
        }
    }
    return out;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Adj; start?: number[]; goal?: number[] } | null) ?? {};
    const adjacency: Adj = task.graph ?? {
        A: ["B", "D"],
        B: ["A", "C"],
        C: ["B", "D"],
        D: ["C", "A"],
    };
    const vertices = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const nodes = makeGraphNodes(vertices);
    const pairs = undirectedEdges(adjacency);
    const visualEdges: VisualEdge[] = pairs.map(([a, b]) => ({
        id: `edge-${a}-${b}`,
        sourceId: `node-${a}`,
        targetId: `node-${b}`,
        label: "",
        state: "idle",
        directed: false,
    }));
    const position = new Map(vertices.map((v, i) => [v, i]));
    const neighbors = vertices.map((v) =>
        (adjacency[v] ?? [])
            .filter((w) => position.has(w))
            .map((w) => position.get(w) as number)
            .sort((a, b) => a - b),
    );

    const fallbackStart = vertices.map((_, i) => (i < vertices.length - 1 ? i + 1 : 0));
    const fallbackGoal = vertices.map((_, i) => i);
    const toConfig = (value: unknown, fallback: number[]): number[] => {
        const source = Array.isArray(value) ? value : fallback;
        return vertices.map((_, i) => {
            const x = source[i];
            return typeof x === "number" && Number.isInteger(x) && x >= 0 ? x : (fallback[i] ?? 0);
        });
    };
    const start = toConfig(task.start, fallbackStart);
    const goal = toConfig(task.goal, fallbackGoal);

    let step = 0;
    let explored = 0;
    let frontier = 0;
    let solved = false;
    let depth = 0;
    let current: number[] = [...start];
    let focus: { from: number; to: number } | null = null;
    // shortcut: the configuration space is V!, so cap how many are explored.
    const MAX_EXPLORED = 20000;
    let exhausted = false;

    const paint = (): void => {
        for (const node of nodes) {
            const index = position.get(String(node.value));
            const token = index === undefined ? 0 : (current[index] ?? 0);
            node.label = token === 0 ? "·" : String(token);
            node.value = token;
            node.state = token === 0 ? "comparing" : "visited";
            if (focus && index === focus.from) node.state = "active";
            if (focus && index === focus.to) node.state = "comparing";
        }
        for (const edge of visualEdges) {
            const a = edge.sourceId.slice("node-".length);
            const b = edge.targetId.slice("node-".length);
            const ia = position.get(a);
            const ib = position.get(b);
            edge.state =
                focus &&
                ia !== undefined &&
                ib !== undefined &&
                ((ia === focus.from && ib === focus.to) || (ia === focus.to && ib === focus.from))
                    ? "path"
                    : "idle";
        }
    };

    const snap = (
        description: string,
        line: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        paint();
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: visualEdges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                explored,
                frontier,
                solved,
                depth,
                ...meta,
            },
        };
        step += 1;
        return frame;
    };

    yield snap(
        `Start arrangement ${start.join("")} with the hole at ${vertices[start.indexOf(0)] ?? "?"}.`,
        0,
    );

    const startKey = start.join(",");
    const goalKey = goal.join(",");
    const queue = [startKey];
    const seen = new Set<string>([startKey]);
    const parent = new Map<string, { previous: string; from: number; to: number }>();
    frontier = queue.length;
    yield snap(`Enqueue the start configuration.`, 1, { frontier });
    let goalReached = startKey === goalKey;

    while (queue.length > 0 && !goalReached) {
        if (explored >= MAX_EXPLORED) {
            exhausted = true;
            break;
        }
        const key = queue.shift() as string;
        frontier = queue.length;
        const config = key.split(",").map(Number);
        current = config;
        explored += 1;
        yield snap(`Dequeue ${config.join("")} and look for slides into the hole.`, 2, {
            frontier,
        });
        if (key === goalKey) {
            goalReached = true;
            yield snap(`Reached the goal configuration ${goal.join("")}.`, 4, { frontier });
            break;
        }
        const hole = config.indexOf(0);
        for (const next of neighbors[hole] ?? []) {
            const child = [...config];
            child[hole] = child[next] ?? 0;
            child[next] = 0;
            const childKey = child.join(",");
            if (seen.has(childKey)) continue;
            seen.add(childKey);
            parent.set(childKey, { previous: key, from: next, to: hole });
            queue.push(childKey);
            frontier = queue.length;
            focus = { from: next, to: hole };
            yield snap(
                `Discover ${child.join("")} by sliding ${config[next] ?? 0} into the hole.`,
                3,
                { frontier },
            );
            focus = null;
        }
    }

    if (!goalReached) {
        yield snap(
            exhausted
                ? `Explored ${MAX_EXPLORED} configurations without reaching ${goal.join("")}; search capped.`
                : `Queue exhausted - ${goal.join("")} is unreachable from ${start.join("")}.`,
            7,
            { solved: false, exhausted },
        );
        return;
    }

    solved = true;
    const moves: Array<{ from: number; to: number; config: number[] }> = [];
    let cursor = goalKey;
    while (cursor !== startKey) {
        const link = parent.get(cursor);
        if (!link) break;
        const config = cursor.split(",").map(Number);
        moves.push({ from: link.from, to: link.to, config });
        cursor = link.previous;
    }
    moves.reverse();
    depth = moves.length;
    yield snap(`Walk parent pointers back to the start: ${depth} move(s).`, 5, { solved, depth });

    current = [...start];
    for (const move of moves) {
        focus = { from: move.from, to: move.to };
        const token = current[move.from] ?? 0;
        current = [...move.config];
        yield snap(`Slide token ${token} from ${vertices[move.from]} to ${vertices[move.to]}.`, 6, {
            solved,
            depth,
        });
    }
    focus = null;

    yield snap(`Done: shortest solution uses ${depth} slide(s) to reach ${goal.join("")}.`, 7, {
        solved,
        depth,
        solution: moves.map((move) => `${vertices[move.from]}>${vertices[move.to]}`).join(","),
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Treat every arrangement of tokens as a node of a huge implicit graph and connect two arrangements when one slide turns the first into the second. Breadth-first search from the start therefore finds the fewest slides to the goal, and running out of arrangements proves the goal impossible.",
        invariants: [
            "Every configuration keeps exactly one empty vertex.",
            "A move swaps the hole with an adjacent token.",
            "BFS visits configurations in nondecreasing number of moves.",
        ],
        correctness:
            "BFS explores the configuration graph in layers, so the first time the goal is dequeued its stored parent chain has minimum length. Each parent link records the exact slide that produced the child, so replaying the chain in reverse transforms the start into the goal. If the queue empties first, every reachable configuration was explored and the goal is unreachable.",
        complexityRationale:
            "There are at most V! configurations. Each is dequeued once and examines the degree of the hole, so the total work is O(V! * V) in the worst case. The visited set and parent map each hold O(V!) entries.",
        uses: [
            "Generalizations of the fifteen puzzle",
            "Robot rearrangement and warehouse slotting",
            "Reconfiguration problems in combinatorial optimization",
        ],
        references: [
            "Wilson, Graph Puzzles, Homotopy, and the Alternating Group, 1974",
            "Kornhauser, Miller, and Spirakis, Coordinating Pebble Motion on Graphs, 1984",
        ],
        workedExample:
            "On a four-cycle with tokens 1,2,3 and one hole, the start 1-2-3-hole reaches hole-1-2-3 in three slides: 3 into the hole, then 2, then 1. On a path the same goal is unreachable because tokens cannot pass one another.",
    },
    id: "token-sliding-puzzle",
    name: "Token Sliding on a Graph",
    category: "graph",
    complexity: { time: "O(V! * V)", space: "O(V!)" },
    defaultInput: {
        graph: {
            A: ["B", "D"],
            B: ["A", "C"],
            C: ["B", "D"],
            D: ["C", "A"],
        },
        start: [1, 2, 3, 0],
        goal: [0, 1, 2, 3],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "place the numbered tokens and one empty vertex",
        "enqueue the start configuration",
        "dequeue a configuration and try sliding each adjacent token into the hole",
        "enqueue each unseen configuration with its parent move",
        "stop when the goal configuration is dequeued",
        "walk parent pointers back to reconstruct the shortest move list",
        "replay the moves: slide a token into the hole one step at a time",
        "done: shortest solution, or unreachable if the queue empties",
    ],
};

export default module;
