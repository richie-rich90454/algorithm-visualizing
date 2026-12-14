/**
 * minimum-exposure-path.ts - Minimum Exposure Path on a Sensor Grid
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A sensor detects a moving object more strongly the closer it passes. If
 * each cell carries an exposure value that decreases with the squared distance
 * to the sensor, the total exposure of a route is the sum over the cells it
 * visits. Finding the least-exposed route from start to goal is then a
 * shortest path problem with nonnegative node weights, solved exactly by
 * Dijkstra on the four-neighbor grid.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(R * C * log(R * C)) with a heap, O((R * C)^2) with a linear scan
 *   Space: O(R * C) for distances, predecessors, and the settled set
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The settled cell being expanded is YELLOW (comparing).
 *   - Cells with a finite tentative value are ORANGE (highlight).
 *   - Settled cells are GREY (visited) and the final route is CYAN (path).
 *   - The sensor cell is RED (error) so it stands out.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Exposure is additive, so the optimal route has optimal subroutes.
 *   - The route never needs to revisit a cell.
 *   - Ties are broken by row-major order for a deterministic run.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface ExposureInput {
    rows?: number;
    cols?: number;
    start?: [number, number];
    goal?: [number, number];
    sensor?: [number, number];
}

const DEFAULT_INPUT: Required<ExposureInput> = {
    rows: 8,
    cols: 8,
    start: [0, 0],
    goal: [7, 7],
    sensor: [4, 3],
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ExposureInput | null) ?? {};
    const rows = Math.max(2, Math.min(20, Math.floor(task.rows ?? DEFAULT_INPUT.rows)));
    const cols = Math.max(2, Math.min(20, Math.floor(task.cols ?? DEFAULT_INPUT.cols)));
    const clampCell = (
        cell: [number, number] | undefined,
        fallback: [number, number],
    ): [number, number] => {
        const r = Math.max(0, Math.min(rows - 1, Math.floor(cell?.[0] ?? fallback[0])));
        const c = Math.max(0, Math.min(cols - 1, Math.floor(cell?.[1] ?? fallback[1])));
        return [r, c];
    };
    const start = clampCell(task.start, DEFAULT_INPUT.start);
    const goal = clampCell(task.goal, DEFAULT_INPUT.goal);
    const sensor = clampCell(task.sensor, DEFAULT_INPUT.sensor);
    const key = (r: number, c: number): number => r * cols + c;
    const intensity = (r: number, c: number): number =>
        Math.round(100 / (1 + (r - sensor[0]) ** 2 + (c - sensor[1]) ** 2));

    const dist = new Array<number>(rows * cols).fill(Infinity);
    const prev = new Array<number>(rows * cols).fill(-1);
    const settled = new Array<boolean>(rows * cols).fill(false);
    dist[key(start[0], start[1])] = intensity(start[0], start[1]);

    const pathIds: number[] = [];
    let step = 0;

    const snap = (
        description: string,
        line: number,
        currentId: number,
        extra: Record<string, number | number[] | string> = {},
    ): VisualFrame => {
        const pathSet = new Set(pathIds);
        const entities: VisualEntity[] = [];
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                const id = key(r, c);
                let state: EntityState = "unvisited";
                if (r === sensor[0] && c === sensor[1]) state = "error";
                if (pathSet.has(id)) state = "path";
                else if (id === currentId) state = "comparing";
                else if (settled[id]) state = "visited";
                else if ((dist[id] ?? Infinity) < Infinity) state = "highlight";
                entities.push({
                    id: `cell-${r}-${c}`,
                    type: "cell",
                    label: String(intensity(r, c)),
                    value: Number.isFinite(dist[id])
                        ? Number((dist[id] as number).toFixed(1))
                        : intensity(r, c),
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: r, col: c, exposure: intensity(r, c) },
                });
            }
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                exposure: Number.isFinite(dist[key(goal[0], goal[1])])
                    ? Number((dist[key(goal[0], goal[1])] as number).toFixed(1))
                    : -1,
                settled: settled.filter(Boolean).length,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield snap(
        `Sensor at (${sensor[0]},${sensor[1]}); each cell shows its detection intensity, higher near the sensor.`,
        0,
        -1,
    );
    yield snap(
        `Start (${start[0]},${start[1]}) has exposure ${intensity(start[0], start[1])}; every other cell starts at infinity.`,
        1,
        key(start[0], start[1]),
    );

    const directions: Array<[number, number]> = [
        [-1, 0],
        [0, 1],
        [1, 0],
        [0, -1],
    ];

    while (true) {
        let u = -1;
        for (let id = 0; id < rows * cols; id += 1) {
            if (settled[id]) continue;
            if ((dist[id] ?? Infinity) === Infinity) continue;
            if (u === -1 || (dist[id] as number) < (dist[u] as number)) u = id;
        }
        if (u === -1) break;
        settled[u] = true;
        const ur = Math.floor(u / cols);
        const uc = u % cols;
        yield snap(
            `Settle (${ur},${uc}) with exposure ${(dist[u] as number).toFixed(1)}; it cannot improve later.`,
            2,
            u,
        );
        if (u === key(goal[0], goal[1])) break;

        for (const [dr, dc] of directions) {
            const vr = ur + dr;
            const vc = uc + dc;
            if (vr < 0 || vr >= rows || vc < 0 || vc >= cols) continue;
            const v = key(vr, vc);
            if (settled[v]) continue;
            const candidate = (dist[u] as number) + intensity(vr, vc);
            if (candidate < (dist[v] ?? Infinity) - 1e-12) {
                dist[v] = candidate;
                prev[v] = u;
                yield snap(
                    `Relax (${vr},${vc}): ${(dist[u] as number).toFixed(1)} + ${intensity(vr, vc)} = ${candidate.toFixed(1)}.`,
                    3,
                    v,
                );
            }
        }
        yield snap(
            `End of expansion for (${ur},${uc}); ${settled.filter(Boolean).length} cell(s) settled so far.`,
            4,
            u,
        );
    }

    const target = key(goal[0], goal[1]);
    if (Number.isFinite(dist[target])) {
        let cursor = target;
        for (let guard = 0; cursor !== -1 && guard <= rows * cols; guard += 1) {
            pathIds.push(cursor);
            cursor = prev[cursor] ?? -1;
        }
        pathIds.reverse();
    }

    yield snap(
        pathIds.length > 0
            ? `Done: minimum exposure ${(dist[target] as number).toFixed(1)} along ${pathIds.length} cells.`
            : "Done: the goal is unreachable.",
        5,
        -1,
        {
            path: pathIds,
            cost: Number.isFinite(dist[target]) ? Number((dist[target] as number).toFixed(1)) : -1,
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Exposure adds up cell by cell, and moving to a neighbor can only add a nonnegative amount. That is exactly the setting where the cheapest-first expansion is safe: once a cell is settled, every other route to it costs at least as much. The sensor simply shapes the cell costs, so the search naturally bends the route away from it.",
        invariants: [
            "Every settled cell has its final minimum exposure.",
            "Every tentative value equals the exposure of some real path from the start.",
            "The exposure of the sensor cell is the largest on the grid, so the route avoids it unless forced.",
        ],
        correctness:
            "Node weights are nonnegative. Assume the first cell settled with a nonoptimal value is v, and let P be its optimal path with predecessor u on P. Since u is settled before v with the optimal value and the edge to v was relaxed, v's tentative value is at most the optimal cost, contradiction. Hence every settled value is optimal, and the goal is settled with its minimum exposure.",
        complexityRationale:
            "There are R*C cells and each is settled once, scanning all cells for the minimum costs O((R*C)^2); a heap lowers that to O(R*C log(R*C)). Each of the four edge relaxations per cell is O(1). Distances, predecessors, and settled flags each need O(R*C) space.",
        uses: [
            "Routing drones or robots around radar or camera coverage",
            "Siting sensors and evaluating the least-detectable corridor",
            "Teaching shortest paths with node weights instead of edge weights",
        ],
        references: [
            "Dijkstra, A Note on Two Problems in Connexion with Graphs (1959)",
            "Meguerdichian, Koushanfar, Potkonjak, and Srivastava, Coverage Problems in Wireless Ad-hoc Sensor Networks, INFOCOM (2001)",
            "LaValle, Planning Algorithms (2006)",
        ],
        workedExample:
            "On the 8 by 8 grid with the sensor at (4,3), cells near the sensor cost about 100 while far corners cost under 5. The optimal route hugs the border opposite the sensor, trading a longer walk for much lower accumulated exposure. The final exposure is the sum of the intensity labels along that route.",
    },
    id: "minimum-exposure-path",
    name: "Minimum Exposure Path",
    category: "shortest-path",
    complexity: { time: "O(R * C * log(R * C))", space: "O(R * C)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "grid",
    run,
    pseudocode: [
        "mark each cell with its detection intensity from the sensor",
        "set exposure[start] = intensity[start]; all others infinity",
        "remove the cell with the smallest tentative exposure",
        "for each neighbor: relax when exposure[u] + intensity[v] is smaller",
        "repeat until the goal is settled or the queue is empty",
        "done: reconstruct the minimum-exposure path",
    ],
};

export default module;
