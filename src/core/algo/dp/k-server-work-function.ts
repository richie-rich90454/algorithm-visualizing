/**
 * k-server-work-function.ts – Work Function DP for the k-Server Problem
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * k servers occupy points of a metric space and one request arrives at a time;
 * a request is served by moving some server to it, paying the distance moved.
 * The work function cost[c] is the minimum total movement needed to serve the
 * requests seen so far and finish with the servers at configuration c:
 *
 *   next[c] = min over c' and p in c' of cost[c'] + dist(p, request)
 *
 * where c is c' with the server at p replaced by the request point. Filling a
 * new column for each request is a DP over the finite set of configurations.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(R·S·k) with R requests, S configurations, k servers
 *   Space: O(R·S)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows are configurations and columns are requests.
 *   - The source column is BLUE (active) and the column being filled is
 *     YELLOW (comparing).
 *   - An improved target cell is PINK (highlight).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The minimum final work function equals the offline optimal cost.
 *   - Configurations are sorted k-tuples, so servers may share a point.
 *   - Every transition serves exactly one request.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface KServerInput {
    distances?: number[][];
    servers?: number;
    start?: number[];
    requests?: number[];
}

const DEFAULT_DISTANCES: number[][] = [
    [0, 1, 2, 3],
    [1, 0, 1, 2],
    [2, 1, 0, 1],
    [3, 2, 1, 0],
];

/** Every non-decreasing k-tuple over 0..m-1. */
function makeConfigurations(m: number, k: number): number[][] {
    const result: number[][] = [];
    const build = (prefix: number[], start: number): void => {
        if (prefix.length === k) {
            result.push(prefix.slice());
            return;
        }
        for (let value = start; value < m; value += 1) {
            prefix.push(value);
            build(prefix, value);
            prefix.pop();
        }
    };
    build([], 0);
    return result;
}

function keyOf(config: number[]): string {
    return config.join("-");
}

function formatCost(value: number): string {
    return Number.isFinite(value) ? String(value) : "∞";
}

/** Build cell entities for the work function table. */
function makeCells(
    matrix: number[][],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < matrix.length; row += 1) {
        const matrixRow = matrix[row];
        if (!matrixRow) {
            continue;
        }
        for (let col = 0; col < matrixRow.length; col += 1) {
            const value = matrixRow[col];
            if (value === undefined) {
                continue;
            }
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: formatCost(value),
                value,
                state: states.get(`${row},${col}`) ?? "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        }
    }
    return cells;
}

/** The k-server work function generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as KServerInput | null) ?? {};
    const distances =
        Array.isArray(task.distances) && task.distances.length > 0
            ? task.distances
            : DEFAULT_DISTANCES;
    const m = distances.length;
    const k = Math.max(1, Math.min(m, Math.floor(task.servers ?? 2)));
    const start = (Array.isArray(task.start) ? task.start.slice(0, k) : Array.from({ length: k }, (_, i) => i % m))
        .map((value) => Math.max(0, Math.min(m - 1, Math.floor(value))))
        .sort((a, b) => a - b);
    const requests = (Array.isArray(task.requests) ? task.requests : [1, 2, 0, 3])
        .map((value) => Math.max(0, Math.min(m - 1, Math.floor(value))));

    const configurations = makeConfigurations(m, k);
    const indexByKey = new Map(configurations.map((config, index) => [keyOf(config), index]));
    const history: number[][] = [new Array<number>(configurations.length).fill(Infinity)];
    const startIndex = indexByKey.get(keyOf(start)) ?? 0;
    history[0]![startIndex] = 0;
    let step = 0;

    const emit = (
        line: number,
        description: string,
        states: Map<string, EntityState> = new Map(),
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const matrix: number[][] = configurations.map((_, configIndex) =>
            history.map((column) => column[configIndex] ?? Infinity),
        );
        return {
            stepNumber: step++,
            entities: makeCells(matrix, states),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: { configurations: configurations.length, requests: requests.length, ...extra },
        };
    };

    yield emit(
        0,
        `Start with cost 0 at configuration [${start.join(", ")}] and ∞ everywhere else.`,
        new Map<string, EntityState>([[`${startIndex},0`, "sorted"]]),
    );

    for (let requestStep = 0; requestStep < requests.length; requestStep += 1) {
        const request = requests[requestStep] ?? 0;
        const column = requestStep + 1;
        const previous = history[requestStep]!;
        const next = new Array<number>(configurations.length).fill(Infinity);
        yield emit(1, `Serve request ${requestStep + 1}: point ${request}.`);

        for (let configIndex = 0; configIndex < configurations.length; configIndex += 1) {
            const base = previous[configIndex] ?? Infinity;
            if (!Number.isFinite(base)) {
                continue;
            }
            const config = configurations[configIndex] ?? [];
            yield emit(
                2,
                `Source configuration [${config.join(", ")}] has cost ${base}.`,
                new Map<string, EntityState>([[`${configIndex},${column - 1}`, "comparing"]]),
            );
            yield emit(3, `Try moving each of the ${k} servers to ${request}.`);
            for (let server = 0; server < config.length; server += 1) {
                const from = config[server] ?? 0;
                const moved = config.slice();
                moved[server] = request;
                moved.sort((a, b) => a - b);
                const targetIndex = indexByKey.get(keyOf(moved)) ?? 0;
                yield emit(
                    4,
                    `Move the server at ${from} to ${request}: configuration [${moved.join(", ")}].`,
                    new Map<string, EntityState>([
                        [`${configIndex},${column - 1}`, "comparing"],
                        [`${targetIndex},${column}`, "active"],
                    ]),
                );
                const candidate = base + (distances[from]?.[request] ?? 0);
                yield emit(
                    5,
                    `Candidate = ${base} + ${distances[from]?.[request] ?? 0} = ${candidate}.`,
                    new Map<string, EntityState>([
                        [`${targetIndex},${column}`, "active"],
                    ]),
                );
                if (candidate < (next[targetIndex] ?? Infinity)) {
                    next[targetIndex] = candidate;
                }
                yield emit(
                    6,
                    `cost[${targetIndex}] <- min(cost, ${candidate}) = ${formatCost(next[targetIndex] ?? Infinity)}.`,
                    new Map<string, EntityState>([
                        [`${targetIndex},${column}`, "highlight"],
                    ]),
                );
            }
        }
        history.push(next);
    }

    const finalColumn = history[history.length - 1] ?? [];
    const answer = finalColumn.reduce(
        (best, value) => Math.min(best, value),
        Infinity,
    );
    const bestIndex = finalColumn.findIndex((value) => value === answer);
    yield emit(
        7,
        `Offline optimal cost is ${formatCost(answer)}, reached at configuration [${(configurations[bestIndex] ?? []).join(", ")}].`,
        new Map<string, EntityState>([[`${Math.max(0, bestIndex)},${requests.length}`, "sorted"]]),
        { answer: Number.isFinite(answer) ? answer : 0 },
    );
}

const module: AlgorithmModule = {
    id: "k-server-work-function",
    name: "k-Server Work Function",
    category: "dynamic-programming",
    complexity: { time: "O(R·S·k)", space: "O(R·S)" },
    defaultInput: {
        distances: DEFAULT_DISTANCES,
        servers: 2,
        start: [0, 3],
        requests: [1, 2, 0, 3],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "set up the work function with cost 0 at the start configuration",
        "for each request r in order",
        "for every configuration c' with a finite cost",
        "for every server p in c'",
        "move p to r and let c be the resulting configuration",
        "candidate <- cost[c'] + distance(p, r)",
        "cost[c] <- min(cost[c], candidate)",
        "answer <- min over final configurations of cost",
    ],
    education: {
        intuition:
            "After a set of requests, all that matters about the past is where the servers are and the cheapest way to have gotten them there. That cheapest cost is the work function. Serving a new request extends every configuration by moving one server to the request, and keeping the cheapest cost for each resulting configuration is a shortest-path relaxation on a layered graph.",
        invariants: [
            "cost[c] is the minimum movement serving all processed requests and ending at configuration c.",
            "Configurations are sorted k-tuples, so the state does not depend on server labels.",
            "Every transition moves exactly one server to the current request.",
        ],
        correctness:
            "Any solution for the processed requests plus the new one ends at some configuration c containing the request. Remove the last move: it came from a configuration c' that differed by one server p, and the cost before it was at least cost[c']. The DP considers exactly that move, so its candidate is no larger. Conversely every DP candidate is a feasible solution. Taking the minimum over all c' and p therefore gives the true optimum for each c, and induction on the number of requests proves the table.",
        complexityRationale:
            "There are S = C(m+k-1, k) configurations and each request examines every configuration and each of its k servers, for O(R·S·k) time. Keeping one column per request costs O(R·S) space.",
        uses: [
            "Online server and caching problems",
            "Foundations of competitive analysis for metrical services",
            "Teaching state-space dynamic programming on configurations"
        ],
        references: [
            "Koutsoupias and Papadimitriou, On the k-Server Conjecture, Journal of the ACM, 1995",
            "Borodin and El-Yaniv, Online Computation and Competitive Analysis, Cambridge University Press, 1998"
        ],
        workedExample:
            "With two servers at 0 and 3 on a line and request 1, the work function moves the server at 0 (cost 1) or the one at 3 (cost 2), so configuration [1,3] gets cost 1. Request 2 then extends [1,3] by moving 1 (cost 2 total) or 3 (cost 3), and also extends other reachable configurations. After all requests the smallest final entry is the offline optimum.",
    },
};

export default module;
