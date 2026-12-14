/**
 * heft-dag-scheduling.ts – HEFT List Scheduling
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * HEFT (Heterogeneous Earliest Finish Time) schedules a task DAG on a set of
 * identical processors in two phases. First it ranks every task bottom-up:
 * a task's rank is its own cost plus the largest rank among its successors, so
 * tasks on the critical path rise to the top. Then it walks the tasks in
 * decreasing rank and places each one on the processor where it finishes
 * earliest, respecting both processor availability and the finish times of its
 * predecessors. The result is a deterministic, precedence-safe schedule and
 * its makespan.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V + E + P V) – ranks, then P processor probes per task
 *   Space: O(V + E + P) for the graph, ranks, and processor clocks
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The task being ranked or scheduled is ORANGE (comparing).
 *   - Already scheduled tasks are BLUE (visited).
 *   - Precedence edges light up as their source is scheduled.
 */
import type { AlgorithmModule, MetaValue, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

interface Task {
    id: string;
    cost: number;
}

interface Input {
    tasks?: Task[];
    edges?: Array<[string, string]>;
    processors?: number;
}

const FALLBACK_TASKS: Task[] = [
    { id: "A", cost: 3 },
    { id: "B", cost: 2 },
    { id: "C", cost: 4 },
    { id: "D", cost: 2 },
    { id: "E", cost: 5 },
    { id: "F", cost: 1 },
    { id: "G", cost: 3 },
];

const FALLBACK_EDGES: Array<[string, string]> = [
    ["A", "B"], ["A", "C"], ["B", "D"], ["C", "D"],
    ["C", "E"], ["D", "F"], ["E", "G"], ["F", "G"],
];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const rawTasks = Array.isArray(task.tasks) && task.tasks.length > 0 ? task.tasks : FALLBACK_TASKS;
    const tasks: Task[] = [];
    const taskIds = new Set<string>();
    for (const entry of rawTasks) {
        if (!entry || typeof entry.id !== "string" || taskIds.has(entry.id)) continue;
        const cost = typeof entry.cost === "number" && entry.cost > 0 ? entry.cost : 1;
        taskIds.add(entry.id);
        tasks.push({ id: entry.id, cost });
    }
    if (tasks.length === 0) {
        for (const entry of FALLBACK_TASKS) tasks.push({ ...entry });
    }
    const ids = tasks.map((t) => t.id);
    const idSet = new Set(ids);
    const cost = new Map(tasks.map((t) => [t.id, t.cost]));
    const rawEdges = Array.isArray(task.edges) && task.edges.length > 0 ? task.edges : FALLBACK_EDGES;
    const pairs: Array<[string, string]> = [];
    const seen = new Set<string>();
    for (const entry of rawEdges) {
        if (!Array.isArray(entry) || typeof entry[0] !== "string" || typeof entry[1] !== "string") continue;
        const [a, b] = entry;
        if (a === b || !idSet.has(a) || !idSet.has(b)) continue;
        const key = `${a}|${b}`;
        if (seen.has(key)) continue;
        seen.add(key);
        pairs.push([a, b]);
    }
    const processors = Number.isInteger(task.processors) && (task.processors as number) > 0
        ? Math.min(task.processors as number, 4)
        : 2;

    const successors = new Map<string, string[]>(ids.map((id) => [id, []]));
    const predecessors = new Map<string, string[]>(ids.map((id) => [id, []]));
    const simpleAdjacency: Record<string, string[]> = {};
    for (const id of ids) simpleAdjacency[id] = [];
    for (const [a, b] of pairs) {
        successors.get(a)?.push(b);
        predecessors.get(b)?.push(a);
        simpleAdjacency[a]?.push(b);
    }
    const nodes = makeGraphNodes(ids);
    const edges = makeGraphEdges(simpleAdjacency);
    const nodeById = new Map(nodes.map((node) => [node.id, node]));

    let step = 0;
    const assigned = new Map<string, number>();
    const snap = (
        description: string,
        line: number,
        current: string | null,
        meta: Record<string, MetaValue>,
    ): VisualFrame => {
        for (const node of nodes) {
            const id = node.id.replace("node-", "");
            if (id === current) node.state = "comparing";
            else if (assigned.has(id)) node.state = "visited";
            else node.state = "unvisited";
        }
        for (const edge of edges) {
            const source = edge.sourceId.replace("node-", "");
            const target = edge.targetId.replace("node-", "");
            if (target === current && assigned.has(source)) edge.state = "active";
            else if (assigned.has(source) && assigned.has(target)) edge.state = "path";
            else edge.state = "idle";
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta,
        };
        step += 1;
        return frame;
    };

    yield snap(
        `HEFT on ${ids.length} task(s) and ${processors} processor(s).`,
        0,
        null,
        { tasks: ids.length, processors },
    );

    const indegree = new Map<string, number>(ids.map((id) => [id, 0]));
    for (const [, b] of pairs) indegree.set(b, (indegree.get(b) ?? 0) + 1);
    const ready = ids.filter((id) => (indegree.get(id) ?? 0) === 0).sort();
    const topological: string[] = [];
    while (ready.length > 0) {
        const u = ready.shift() as string;
        topological.push(u);
        for (const v of successors.get(u) ?? []) {
            const left = (indegree.get(v) ?? 1) - 1;
            indegree.set(v, left);
            if (left === 0) {
                ready.push(v);
                ready.sort();
            }
        }
    }
    if (topological.length !== ids.length) {
        yield snap(
            `The precedence graph has a cycle, so no valid schedule exists.`,
            0,
            null,
            { error: "cycle" },
        );
        return;
    }

    const rank = new Map<string, number>();
    for (let i = topological.length - 1; i >= 0; i -= 1) {
        const u = topological[i] as string;
        let bestSuccessor = 0;
        for (const v of successors.get(u) ?? []) bestSuccessor = Math.max(bestSuccessor, rank.get(v) ?? 0);
        const value = (cost.get(u) ?? 1) + bestSuccessor;
        rank.set(u, value);
        yield snap(
            `Upward rank of ${u} = cost ${cost.get(u)} + best successor ${bestSuccessor} = ${value}.`,
            1,
            u,
            { rank: value, task: u },
        );
    }

    const order = [...ids].sort((a, b) => (rank.get(b) ?? 0) - (rank.get(a) ?? 0) || a.localeCompare(b));
    yield snap(
        `Priority order by decreasing rank: ${order.join(", ")}.`,
        2,
        null,
        { order: order.join(",") },
    );

    const availability = new Array<number>(processors).fill(0);
    const startTime = new Map<string, number>();
    const finishTime = new Map<string, number>();

    for (const u of order) {
        yield snap(`Schedule task ${u} (cost ${cost.get(u)}).`, 3, u, {
            task: u,
            cost: cost.get(u) ?? 1,
        });
        let bestProcessor = 0;
        let bestStart = 0;
        let bestFinish = Number.POSITIVE_INFINITY;
        for (let p = 0; p < processors; p += 1) {
            let start = availability[p] ?? 0;
            for (const pred of predecessors.get(u) ?? []) {
                start = Math.max(start, finishTime.get(pred) ?? 0);
            }
            const finish = start + (cost.get(u) ?? 1);
            yield snap(
                `Processor ${p}: earliest start ${start}, finish ${finish}.`,
                4,
                u,
                { task: u, processor: p, start, finish },
            );
            if (finish < bestFinish) {
                bestFinish = finish;
                bestStart = start;
                bestProcessor = p;
            }
        }
        assigned.set(u, bestProcessor);
        startTime.set(u, bestStart);
        finishTime.set(u, bestFinish);
        yield snap(
            `Place ${u} on processor ${bestProcessor} from ${bestStart} to ${bestFinish}.`,
            5,
            u,
            { task: u, processor: bestProcessor, start: bestStart, finish: bestFinish },
        );
        availability[bestProcessor] = bestFinish;
        yield snap(
            `Processor ${bestProcessor} is now available at ${bestFinish}.`,
            6,
            u,
            { task: u, processor: bestProcessor, available: bestFinish, availability: [...availability] },
        );
    }

    const makespan = Math.max(0, ...finishTime.values());
    const schedule = order.map(
        (u) => `${u}@${assigned.get(u)}:${startTime.get(u)}-${finishTime.get(u)}`,
    );
    for (const node of nodes) node.state = "sorted";
    yield snap(
        `Done: makespan ${makespan} over ${processors} processor(s).`,
        7,
        null,
        { makespan, availability: [...availability], schedule },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "HEFT prioritizes tasks that sit on long chains and then greedily assigns each one to the processor where it can finish soonest. The bottom-up rank captures how much work still depends on a task, while the earliest-finish rule packs that work onto the least busy machine at the moment.",
        invariants: [
            "Tasks are considered in nonincreasing upward rank, so a task is never scheduled before a successor with a higher rank.",
            "A task starts no earlier than every predecessor has finished and no earlier than the chosen processor is free.",
            "Once a task is placed, its processor clock only moves forward.",
        ],
        correctness:
            "The rank recursion is well defined because the graph is acyclic, and processing in reverse topological order gives every successor a rank before its predecessors. The scheduling loop respects precedence by taking the maximum predecessor finish time, and it respects capacity by starting at the processor availability. Choosing the earliest finishing processor is HEFT's greedy rule, so the produced schedule is feasible and its makespan is exactly the largest finish time.",
        complexityRationale:
            "Computing topological order and ranks costs O(V + E). Scheduling each of the V tasks probes P processors and scans its incoming edges, giving O(P V + E). Storing the graph, ranks, and two clocks per task uses O(V + E + P) space.",
        uses: [
            "Static scheduling of task graphs on parallel machines",
            "Compiling dataflow programs onto multi-core processors",
            "Baseline heuristics for workflow makespan minimization",
        ],
        references: [
            "Topcuoglu, Hariri, and Wu, Performance-Effective and Low-Complexity Task Scheduling for Heterogeneous Computing, 2002",
            "Kwok and Ahmad, Static Scheduling Algorithms for Allocating Directed Task Graphs to Multiprocessors, 1999",
        ],
        workedExample:
            "With A(3) feeding B(2) and C(4), and C feeding E(5), the ranks are A=15, C=12, B=8, E=8, and so on. Scheduling A first on processor 0, then C behind it, B on processor 1, and E back on processor 0 yields a makespan of 15.",
    },
    id: "heft-dag-scheduling",
    name: "HEFT List Scheduling",
    category: "graph",
    complexity: { time: "O(P V + E)", space: "O(V + E + P)" },
    defaultInput: { tasks: FALLBACK_TASKS, edges: FALLBACK_EDGES, processors: 2 },
    visualType: "graph",
    run,
    pseudocode: [
        "read the DAG, task costs, and p processors",
        "rank each task bottom-up: cost plus the largest successor rank",
        "order tasks by decreasing rank",
        "for each task in that order",
        "for each processor compute the earliest start from availability and predecessor finishes",
        "place the task on the processor with the earliest finish",
        "update that processor's availability",
        "done: report the schedule and its makespan",
    ],
};

export default module;
