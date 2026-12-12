/**
 * uniform-grid.ts – Uniform Grid (spatial hash).
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A uniform grid partitions space into fixed square cells and buckets every
 * point by the cell that contains it. A radius query only has to inspect the
 * cells overlapping the query circle instead of every point, because any point
 * within distance r must lie in one of those cells. With a good cell size the
 * average bucket stays small, so queries approach linear in the number of
 * reported points rather than in the whole data set.
 *
 * This is distinct from a quadtree or k-d tree: those split space adaptively
 * along a hierarchy, while a uniform grid has one flat, fixed-resolution
 * subdivision addressed by a hash of integer cell coordinates.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   insert: O(1) expected
 *   query:  O(k + c) for c probed cells and k candidate points
 *   space:  O(n) points plus O(cells) buckets
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One CELL per occupied bucket, labeled with its point indices.
 *   - The bucket being touched is COMPARING; matching points are SORTED.
 *   - Probed cells and exact matches are echoed in the metadata.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every point sits in exactly one bucket.
 *   - A query examines every cell that could contain a point within r.
 *   - The reported set is exact, never approximate.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface GridQuery {
    x: number;
    y: number;
    r: number;
}

const cellKey = (cx: number, cy: number): string => `${cx},${cy}`;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: number[][]; queries?: GridQuery[]; cellSize?: number } | null) ?? {};
    const points = Array.isArray(task.points)
        ? task.points.slice(0, 40).map((pair) => [Number(pair[0] ?? 0), Number(pair[1] ?? 0)])
        : [
              [1, 1],
              [1, 2],
              [2, 1],
              [5, 5],
              [5, 6],
              [6, 5],
              [8, 2],
              [2, 8],
          ];
    const queries: GridQuery[] = Array.isArray(task.queries)
        ? task.queries.slice(0, 8)
        : [
              { x: 3, y: 3, r: 2.5 },
              { x: 5, y: 5, r: 1.5 },
          ];
    const size = Math.max(1, Math.trunc(task.cellSize ?? 2));

    const buckets = new Map<string, number[]>();
    let step = 0;

    const snap = (
        description: string,
        codeLineNumber: number,
        highlight: Set<string>,
        meta: VisualFrame["meta"],
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        const keys = [...buckets.keys()].sort();
        keys.forEach((key, order) => {
            const [cx, cy] = key.split(",").map(Number);
            const members = buckets.get(key) ?? [];
            const state: EntityState = highlight.has(key)
                ? "comparing"
                : members.length > 0
                  ? "visited"
                  : "unvisited";
            entities.push({
                id: `cell-${key}`,
                type: "cell",
                label: `${members.join("/")}`,
                value: members.length,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: cy, col: cx, count: members.length, order },
            });
        });
        if (entities.length === 0) {
            entities.push({
                id: "empty",
                type: "cell",
                label: "(no points)",
                value: 0,
                state: "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: 0, count: 0, order: -1 },
            });
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: { cellSize: size, occupied: buckets.size, ...meta },
        };
        step += 1;
        return frame;
    };

    yield snap(`Empty uniform grid with cell size ${size}.`, 0, new Set(), { inserted: 0 });

    for (let index = 0; index < points.length; index += 1) {
        const point = points[index];
        const cx = Math.floor(point[0] / size);
        const cy = Math.floor(point[1] / size);
        const key = cellKey(cx, cy);
        const members = buckets.get(key) ?? [];
        members.push(index);
        buckets.set(key, members);
        yield snap(
            `Insert point ${index} (${point[0]},${point[1]}) into cell (${cx},${cy}).`,
            1,
            new Set([key]),
            { inserted: index + 1, point: index },
        );
    }

    for (const query of queries) {
        const r2 = query.r * query.r;
        const minCX = Math.floor((query.x - query.r) / size);
        const maxCX = Math.floor((query.x + query.r) / size);
        const minCY = Math.floor((query.y - query.r) / size);
        const maxCY = Math.floor((query.y + query.r) / size);
        const range: string[] = [];
        for (let cx = minCX; cx <= maxCX; cx += 1) {
            for (let cy = minCY; cy <= maxCY; cy += 1) range.push(cellKey(cx, cy));
        }
        yield snap(
            `Query around (${query.x},${query.y}) radius ${query.r}: cells x ${minCX}..${maxCX}, y ${minCY}..${maxCY}.`,
            2,
            new Set(range),
            { query: `${query.x},${query.y},${query.r}`, probe: range.length, scanned: 0 },
        );
        const candidates: number[] = [];
        for (const key of range) {
            const members = buckets.get(key) ?? [];
            candidates.push(...members);
            yield snap(
                members.length === 0
                    ? `Cell ${key} is empty; nothing to test.`
                    : `Scan cell ${key}: test points ${members.join(", ")}.`,
                3,
                new Set([key]),
                { query: `${query.x},${query.y},${query.r}`, probe: range.length, scanned: candidates.length },
            );
        }
        const matches = candidates
            .filter((index) => {
                const dx = points[index][0] - query.x;
                const dy = points[index][1] - query.y;
                return dx * dx + dy * dy <= r2;
            })
            .sort((a, b) => a - b);
        yield snap(
            `Exact matches within ${query.r}: ${matches.length > 0 ? matches.join(", ") : "none"}.`,
            4,
            new Set(range),
            {
                query: `${query.x},${query.y},${query.r}`,
                probe: range.length,
                scanned: candidates.length,
                candidates: candidates.join(","),
                matches: matches.join(","),
            },
        );
    }

    yield snap(
        `Done: ${points.length} points in ${buckets.size} cells; each query touched only its cell range.`,
        5,
        new Set(),
        { inserted: points.length },
    );
}

const module: AlgorithmModule = {
    id: "uniform-grid",
    name: "Uniform Grid",
    category: "data-structures",
    complexity: { time: "O(1) insert, O(k + c) query", space: "O(n + cells)" },
    defaultInput: {
        cellSize: 2,
        points: [
            [1, 1],
            [1, 2],
            [2, 1],
            [5, 5],
            [5, 6],
            [6, 5],
            [8, 2],
            [2, 8],
        ],
        queries: [
            { x: 3, y: 3, r: 2.5 },
            { x: 5, y: 5, r: 1.5 },
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "start with an empty hash grid of cell size s",
        "insert p: map p to cell (floor(x/s), floor(y/s)) and append",
        "query(q, r): compute the cell range covering the circle",
        "for each cell in that range, scan its points",
        "keep points whose squared distance to q is at most r squared",
        "done: only nearby cells were touched, not every point",
    ],
    education: {
        intuition:
            "A uniform grid chops the plane into equal squares and keeps a bucket per square. Inserting a point is one hash of its integer cell coordinates. A radius query then only looks at the squares that the query circle can reach, and checks exact distances inside those squares. When points are spread out, most squares are skipped entirely, so the query cost tracks the local neighborhood instead of the whole data set.",
        invariants: [
            "Every inserted point appears in exactly one bucket.",
            "Any point within distance r of the query lies in a cell overlapping the circle.",
            "The reported matches satisfy the exact squared-distance test.",
        ],
        correctness:
            "If a point p is within distance r of q, then both coordinates of p differ from q by at most r, so p's cell lies between the floor of q-r and q+r in each axis, which is exactly the probed range. Every candidate from that range is tested with the squared distance, and the comparison is equivalent to the plain distance test because both sides are nonnegative. Points outside the range cannot qualify, so the result is complete and sound.",
        complexityRationale:
            "Insertion hashes one cell key, O(1) expected. A query touches c cells and k candidate points, each with a constant-time distance test, so it is O(k + c). Space is one bucket entry per point plus the occupied cells, O(n + cells).",
        uses: [
            "Particle collision detection and molecular dynamics cell lists",
            "Broad-phase collision in 2D games",
            "Spatial hashing for neighbor searches on roughly uniform data",
        ],
        references: [
            "Thomas, H. and Torras, C., \"A Projector Algorithm for the Simulation of Incompressible Fluids\", 1991",
            "Tessendorf, J., Simulating spatial hashing for particle systems (course notes)",
        ],
        workedExample:
            "With cell size 2, point (1,2) lands in cell (0,1) and point (5,5) in cell (2,2). Query (3,3) with r = 2.5 spans cells x 0..2 and y 0..2. Scanning those buckets finds the three points near the origin and (5,5), and the exact distance test keeps only those within 2.5, discarding (5,5) at distance about 2.83.",
    },
};

export default module;
