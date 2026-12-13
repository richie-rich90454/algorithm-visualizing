/**
 * stacker-crane.ts - Stacker Crane Problem (assignment heuristic)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A vehicle at a depot must carry objects along required directed arcs, and
 * between two tasks it drives empty along a shortest path. Linking each
 * task's end to some task's start is an assignment problem; together with the
 * depot it forms cycles. Several cycles are merged by swapping two links at
 * the smallest extra cost, and the resulting deadheads plus the task arcs
 * form an Eulerian multigraph. An Euler circuit of that graph is a valid tour,
 * and shortcutting its deadheads keeps it valid.
 *
 * The problem is NP-hard, so the assignment tour is a heuristic. Its cost is
 * at most twice the optimum when travel times obey the triangle inequality.
 *
 * Time:  O(n³ + 2^n n²) for n tasks
 * Space: O(n² + 2^n)
 *
 * shortcut: the assignment is solved by subset DP, exact but exponential;
 * swap in the Hungarian algorithm when the task batch grows.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Task {
    nodes?: string[];
    travel?: number[][];
    tasks?: Array<[number, number]>;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const nodes = task.nodes ?? ["Depot", "A", "B", "C", "D", "E"];
    const rawTravel = task.travel ?? [
        [0, 2, 3, 5, 6, 8],
        [2, 0, 1, 3, 4, 6],
        [3, 1, 0, 2, 3, 5],
        [5, 3, 2, 0, 1, 3],
        [6, 4, 3, 1, 0, 2],
        [8, 6, 5, 3, 2, 0],
    ];
    const tasks = task.tasks ?? [
        [1, 2],
        [3, 4],
        [2, 5],
    ];
    const n = nodes.length;
    const k = tasks.length;

    const dist = rawTravel.map((row) => row.slice());
    const next: number[][] = rawTravel.map((row, i) =>
        row.map((_, j) => (i === j || !Number.isFinite(rawTravel[i]?.[j]) ? -1 : j)),
    );
    for (let mid = 0; mid < n; mid += 1) {
        for (let i = 0; i < n; i += 1) {
            for (let j = 0; j < n; j += 1) {
                const through = (dist[i]?.[mid] ?? Infinity) + (dist[mid]?.[j] ?? Infinity);
                if (through < (dist[i]?.[j] ?? Infinity)) {
                    dist[i]![j] = through;
                    next[i]![j] = next[i]?.[mid] ?? -1;
                }
            }
        }
    }

    const path = (from: number, to: number): number[] => {
        if (from === to) {
            return [from];
        }
        const out = [from];
        let current = from;
        for (let guard = 0; guard <= n && current !== to; guard += 1) {
            current = next[current]?.[to] ?? to;
            out.push(current);
        }
        return out;
    };

    // Items: 0 is the depot, i+1 is task i.
    const items = k + 1;
    const start = (item: number): number => (item === 0 ? 0 : (tasks[item - 1]?.[0] ?? 0));
    const end = (item: number): number => (item === 0 ? 0 : (tasks[item - 1]?.[1] ?? 0));
    const cost = Array.from({ length: items }, (_, u) =>
        Array.from({ length: items }, (_, v) => dist[end(u)]?.[start(v)] ?? Infinity),
    );

    // Exact assignment by subset DP.
    const full = (1 << items) - 1;
    const dp = new Array<number>(full + 1).fill(Infinity);
    const choice = new Array<number>(full + 1).fill(-1);
    dp[0] = 0;
    for (let mask = 1; mask <= full; mask += 1) {
        const row = popcount(mask) - 1;
        for (let column = 0; column < items; column += 1) {
            if (!(mask & (1 << column))) {
                continue;
            }
            const previous = dp[mask ^ (1 << column)] ?? Infinity;
            const value = previous + (cost[row]?.[column] ?? Infinity);
            if (value < (dp[mask] ?? Infinity)) {
                dp[mask] = value;
                choice[mask] = column;
            }
        }
    }
    const succ = new Array<number>(items).fill(-1);
    for (let mask = full, row = items - 1; row >= 0; row -= 1) {
        const column = choice[mask] ?? -1;
        succ[row] = column;
        mask ^= 1 << column;
    }

    const cycles = (): number[][] => {
        const seen = new Set<number>();
        const out: number[][] = [];
        for (let item = 0; item < items; item += 1) {
            if (seen.has(item)) {
                continue;
            }
            const cycle: number[] = [];
            let current = item;
            while (!seen.has(current)) {
                seen.add(current);
                cycle.push(current);
                current = succ[current] ?? 0;
            }
            out.push(cycle);
        }
        return out;
    };

    let assignment = cost.reduce((sum, row, u) => sum + (row[succ[u]] ?? 0), 0);
    let cycleList = cycles();
    const merges: string[] = [];
    while (cycleList.length > 1) {
        let bestDelta = Infinity;
        let bestI = -1;
        let bestJ = -1;
        for (let a = 0; a < items; a += 1) {
            for (let b = 0; b < items; b += 1) {
                if ((succ[a] ?? 0) === b) {
                    continue;
                }
                const delta =
                    (cost[a]?.[succ[b] ?? 0] ?? 0) +
                    (cost[b]?.[succ[a] ?? 0] ?? 0) -
                    (cost[a]?.[succ[a] ?? 0] ?? 0) -
                    (cost[b]?.[succ[b] ?? 0] ?? 0);
                if (delta < bestDelta && differentCycle(cycleList, a, b)) {
                    bestDelta = delta;
                    bestI = a;
                    bestJ = b;
                }
            }
        }
        if (bestI < 0) {
            break;
        }
        [succ[bestI], succ[bestJ]] = [succ[bestJ], succ[bestI]];
        assignment += bestDelta;
        merges.push(`swap ${bestI}↔${bestJ} (+${bestDelta.toFixed(1)})`);
        cycleList = cycles();
    }

    // Build the Eulerian multigraph: task arcs plus deadhead shortest paths.
    const arcs: Array<{ from: number; to: number; weight: number }> = [];
    for (const [from, to] of tasks) {
        arcs.push({ from, to, weight: rawTravel[from]?.[to] ?? 0 });
    }
    for (let item = 0; item < items; item += 1) {
        const from = end(item);
        const to = start(succ[item] ?? 0);
        const sequence = path(from, to);
        for (let i = 0; i + 1 < sequence.length; i += 1) {
            const a = sequence[i] as number;
            const b = sequence[i + 1] as number;
            arcs.push({ from: a, to: b, weight: rawTravel[a]?.[b] ?? 0 });
        }
    }

    const outgoing = new Map<number, number[]>();
    arcs.forEach((arc, index) => {
        outgoing.set(arc.from, [...(outgoing.get(arc.from) ?? []), index]);
    });
    for (const list of outgoing.values()) {
        list.sort((a, b) => (arcs[a]?.to ?? 0) - (arcs[b]?.to ?? 0) || a - b);
    }
    const used = new Array<boolean>(arcs.length).fill(false);
    const tour: number[] = [];
    const stack: Array<{ node: number; via: number | null }> = [{ node: 0, via: null }];
    while (stack.length > 0) {
        const top = stack[stack.length - 1] as { node: number; via: number | null };
        const list = outgoing.get(top.node) ?? [];
        const arcIndex = list.find((index) => !used[index]);
        if (arcIndex === undefined) {
            const done = stack.pop() as { node: number; via: number | null };
            if (done.via !== null) {
                tour.push(done.node);
            } else {
                tour.push(done.node);
            }
        } else {
            used[arcIndex] = true;
            const arc = arcs[arcIndex] as { from: number; to: number; weight: number };
            stack.push({ node: arc.to, via: arcIndex });
        }
    }
    tour.reverse();
    const tourCost = arcs.reduce((sum, arc) => sum + arc.weight, 0);

    const states = new Map<string, EntityState>();
    let step = 0;
    const snap = (
        message: string,
        line: number,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        tasks.forEach(([from, to], index) => {
            entities.push({
                id: `task-${index}`,
                type: "cell",
                label: `T${index}: ${nodes[from]}→${nodes[to]}`,
                value: index,
                state: states.get(`task-${index}`) ?? "sorted",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: index, from, to },
            });
        });
        for (let item = 0; item < items; item += 1) {
            entities.push({
                id: `link-${item}`,
                type: "cell",
                label: `${item === 0 ? "depot" : `T${item - 1}`}→${(succ[item] ?? 0) === 0 ? "depot" : `T${(succ[item] ?? 0) - 1}`} ${(cost[item]?.[succ[item] ?? 0] ?? 0).toFixed(0)}`,
                value: cost[item]?.[succ[item] ?? 0] ?? 0,
                state: states.get(`link-${item}`) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 1, col: item, cost: cost[item]?.[succ[item] ?? 0] ?? 0 },
            });
        }
        tour.forEach((node, index) => {
            entities.push({
                id: `tour-${index}`,
                type: "cell",
                label: nodes[node] ?? String(node),
                value: node,
                state: "path",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 2, col: index, node },
            });
        });
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges: [],
            description: message,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                assignment: Number(assignment.toFixed(2)),
                cycles: cycleList.length,
                tourCost,
                tour: [...tour],
                ...extra,
            },
        };
        step += 1;
        states.clear();
        return frame;
    };

    yield snap(`Initialize: depot plus ${k} required task arc(s).`, 0);
    yield snap(
        `All-pairs shortest paths ready; for example depot to ${nodes[start(1)]} is ${dist[0]?.[start(1)]}.`,
        1,
    );
    yield snap(`Assignment cost matrix built from every task end to every task start.`, 2);
    yield snap(
        `Assignment solved: links [${succ.map((value, item) => `${item}→${value}`).join(", ")}] at cost ${assignment.toFixed(1)}.`,
        3,
    );
    if (merges.length > 0) {
        for (const merge of merges) {
            yield snap(`Merge two cycles: ${merge}.`, 4);
        }
    } else {
        yield snap("The assignment is already a single cycle through the depot.", 4);
    }
    yield snap(
        `Euler circuit over task arcs and deadheads: ${tour.map((node) => nodes[node]).join(" → ")}.`,
        5,
    );
    yield snap(`Done: tour cost ${tourCost} over ${arcs.length} arcs.`, 6);
}

function popcount(value: number): number {
    let count = 0;
    let x = value;
    while (x > 0) {
        count += x & 1;
        x >>= 1;
    }
    return count;
}

function differentCycle(cycles: number[][], a: number, b: number): boolean {
    const cycleOf = (item: number): number => cycles.findIndex((cycle) => cycle.includes(item));
    const ca = cycleOf(a);
    const cb = cycleOf(b);
    return ca >= 0 && cb >= 0 && ca !== cb;
}

const module: AlgorithmModule = {
    id: "stacker-crane",
    name: "Stacker Crane Problem",
    category: "shortest-path",
    complexity: { time: "O(n³ + 2^n n²)", space: "O(n² + 2^n)" },
    defaultInput: {
        nodes: ["Depot", "A", "B", "C", "D", "E"],
        travel: [
            [0, 2, 3, 5, 6, 8],
            [2, 0, 1, 3, 4, 6],
            [3, 1, 0, 2, 3, 5],
            [5, 3, 2, 0, 1, 3],
            [6, 4, 3, 1, 0, 2],
            [8, 6, 5, 3, 2, 0],
        ],
        tasks: [
            [1, 2],
            [3, 4],
            [2, 5],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize: the depot and the required task arcs",
        "compute all-pairs shortest paths between every endpoint",
        "build the assignment cost from each item's end to each item's start",
        "solve the assignment to link ends to starts, forming cycles through the depot",
        "while several cycles remain, swap two links with the smallest extra cost to merge them",
        "add the task arcs and the shortest-path deadheads, then take an Euler circuit",
        "done: the circuit visits every task and costs the sum of its arcs",
    ],
    education: {
        intuition:
            "Moving an object from A to B is mandatory, but the empty drive between tasks is the part we can optimize. Choosing which task to do next is choosing how to link each task's end to another task's start, which is an assignment. The depot closes the links into cycles, and merging the cycles gives one connected tour.",
        invariants: [
            "Every task arc is traversed exactly once in the multigraph.",
            "Each item has one outgoing link and one incoming link, so degrees stay balanced.",
            "The tour cost equals the task costs plus the deadhead costs.",
        ],
        correctness:
            "The assignment links every end to a start exactly once, so the combined graph is Eulerian; merging cycles makes it connected, so an Euler circuit exists by Euler's theorem. Expanding each link into its shortest path keeps the graph Eulerian, and the circuit therefore traverses every required arc. With the triangle inequality, shortcutting the circuit cannot increase its cost, which gives the two-approximation: the assignment is a lower bound on the deadhead cost of any tour.",
        complexityRationale:
            "Floyd-Warshall is O(n³). The assignment is solved by subset DP in O(2^k k²) for k tasks, and each merge scans O(k²) pairs. The Euler circuit walks each arc once.",
        uses: [
            "Container and gantry crane scheduling",
            "Single-vehicle pickup and delivery with empty repositioning",
            "Teaching assignment relaxations of hard routing problems",
        ],
        references: [
            "Frederickson, Hecht, and Kim, 'Approximation algorithms for some routing problems', SIAM Journal on Computing, 1978",
            "Karp, 'Reducibility among combinatorial problems', 1972 (stacker crane is NP-hard)",
        ],
        workedExample:
            "Three tasks A→B, C→D, B→E with a line metric. Linking each end to the nearest start gives cycles; swapping one pair of links merges them into a single depot cycle, and the Euler circuit visits A→B, then B→E, then deadheads to C, then C→D, and returns to the depot.",
    },
};

export default module;
