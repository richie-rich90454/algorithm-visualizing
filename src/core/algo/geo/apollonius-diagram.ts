/**
 * apollonius-diagram.ts – Additively weighted Voronoi diagram
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Apollonius diagram is the Voronoi diagram of sites whose distance is
 * measured additively: d_i(p) = |p − c_i| − r_i. A large radius r_i makes a
 * site reach farther, and the bisector between two sites with different radii
 * is a branch of a hyperbola instead of a straight line. The diagram is the
 * natural model for growth from seeds of different sizes and for nearest-site
 * queries with additive weights.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(rows · cols · sites) – every cell tests every site
 *   Space: O(rows · cols + sites) – the labeled grid
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Sites are BLUE nodes labeled with their index and radius.
 *   - The row being classified is YELLOW (comparing).
 *   - Committed cells are GREEN (visited) and carry their site index.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Every cell is assigned to the site with the smallest weighted distance.
 *   - Equal weights reduce the diagram to the ordinary Voronoi diagram.
 *   - Ties are broken by the lowest site index.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

type Site = { center: [number, number]; radius: number };

const ROWS = 20;
const COLS = 20;
const CELL_PX = 20;

const DEFAULT_SITES: Site[] = [
    { center: [5, 5], radius: 1.2 },
    { center: [14, 7], radius: 3.0 },
    { center: [10, 15], radius: 0.5 },
];

function siteNode(site: Site, index: number): VisualEntity {
    return {
        id: `site-${index}`,
        type: "node",
        label: `${index}:r${site.radius}`,
        value: [site.center[0], site.center[1], site.radius],
        state: "active",
        x: site.center[0] * CELL_PX,
        y: -site.center[1] * CELL_PX,
        width: 0,
        height: 0,
        metadata: { index, cx: site.center[0], cy: site.center[1], radius: site.radius },
    };
}

function cellEntity(
    row: number,
    col: number,
    site: number,
    state: VisualEntity["state"],
): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell",
        label: site >= 0 ? String(site) : "",
        value: site,
        state,
        x: col * CELL_PX,
        y: -row * CELL_PX,
        width: 0,
        height: 0,
        metadata: { row, col, site },
    };
}

/** Nearest site under additive weights, ties to the lowest index. */
function nearest(sites: Site[], x: number, y: number): { index: number; distances: number[] } {
    const distances = sites.map(
        (site) => Math.hypot(x - site.center[0], y - site.center[1]) - site.radius,
    );
    let index = 0;
    for (let i = 1; i < distances.length; i += 1) {
        if (distances[i]! < distances[index]!) index = i;
    }
    return { index, distances };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { sites?: Site[] } | null) ?? {};
    const sites = Array.isArray(task.sites) && task.sites.length > 0 ? task.sites : DEFAULT_SITES;

    let step = 0;
    const committed: VisualEntity[] = [];

    const snapshot = (extra: VisualEntity[] = []) => ({
        entities: [...sites.map(siteNode), ...committed.map((cell) => ({ ...cell })), ...extra],
        edges: [],
    });

    yield {
        stepNumber: step,
        ...snapshot(),
        description: `Three weighted sites, each drawn with its additive radius.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { sites: sites.length },
    };
    step += 1;

    yield {
        stepNumber: step,
        ...snapshot(),
        description: `Cover the ${ROWS} by ${COLS} bounding box with unit cells.`,
        codeLineNumber: 1,
        layout: "point",
        meta: { rows: ROWS, cols: COLS },
    };
    step += 1;

    for (let row = 0; row < ROWS; row += 1) {
        const rowCells: VisualEntity[] = [];
        for (let col = 0; col < COLS; col += 1) {
            rowCells.push(cellEntity(row, col, -1, "comparing"));
        }

        yield {
            stepNumber: step,
            ...snapshot(rowCells),
            description: `Row ${row}: take the centers of the ${COLS} cells.`,
            codeLineNumber: 2,
            layout: "point",
            meta: { row, cols: COLS },
        };
        step += 1;

        const probe = nearest(sites, 0.5, row + 0.5);

        yield {
            stepNumber: step,
            ...snapshot(rowCells),
            description: `Row ${row}, first cell: weighted distances [${probe.distances.map((d) => d.toFixed(3)).join(", ")}].`,
            codeLineNumber: 3,
            layout: "point",
            meta: { row, distances: probe.distances.map((d) => Number(d.toFixed(6))) },
        };
        step += 1;

        const winners: number[] = [];
        const classified: VisualEntity[] = [];
        for (let col = 0; col < COLS; col += 1) {
            const { index } = nearest(sites, col + 0.5, row + 0.5);
            winners.push(index);
            classified.push(cellEntity(row, col, index, "active"));
        }

        yield {
            stepNumber: step,
            ...snapshot(classified),
            description: `Row ${row}: keep the nearest site for every cell.`,
            codeLineNumber: 4,
            layout: "point",
            meta: { row, winners },
        };
        step += 1;

        for (const cell of classified) {
            committed.push({ ...cell, state: "visited" });
        }

        yield {
            stepNumber: step,
            ...snapshot(),
            description: `Row ${row}: colored ${COLS} cells and committed them.`,
            codeLineNumber: 5,
            layout: "point",
            meta: { row, assigned: committed.length },
        };
        step += 1;

        if (row + 1 < ROWS) {
            yield {
                stepNumber: step,
                ...snapshot(),
                description: `Advance to row ${row + 1}.`,
                codeLineNumber: 2,
                layout: "point",
                meta: { row: row + 1 },
            };
            step += 1;
        }
    }

    yield {
        stepNumber: step,
        ...snapshot(),
        description: "Done: advancing row by row filled the whole Apollonius diagram.",
        codeLineNumber: 6,
        layout: "point",
        meta: { cells: committed.length },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Ordinary Voronoi cells grow at the same speed from every seed. Give each seed a head start, its radius, and the meeting lines bend: a big seed reaches farther, and the boundary between two seeds becomes a hyperbola. Assigning every grid cell to the seed that arrives first is exactly the additively weighted nearest-site rule.",
        invariants: [
            "A cell's label is the index of a site with minimal |p − c_i| − r_i.",
            "Committed cells never change label.",
            "With equal radii the boundaries are perpendicular bisectors.",
        ],
        correctness:
            "For each cell center p the algorithm evaluates the weighted distance to every site and keeps the strict minimum, breaking ties by index. That is the defining rule of the Apollonius diagram, so the final labeling is correct by construction. The row-by-row order only affects when a cell is colored, never which site wins.",
        complexityRationale:
            "There are rows · cols cells and each one tests all s sites, so the time is O(rows · cols · s). The grid plus the site list is O(rows · cols + s) space, and the emitted frames copy the committed prefix.",
        uses: [
            "Market-area analysis where stores have different reach",
            "Growth models for crystals and biological cells",
            "Nearest-facility queries with additive service weights",
        ],
        references: [
            "Apollonius of Perga, Conics (c. 200 BC) – the underlying hyperbola",
            "Aurenhammer, Voronoi Diagrams: A Survey of a Fundamental Geometric Data Structure, ACM Computing Surveys 23 (1991)",
        ],
        workedExample:
            "Two sites on the x-axis at (0,0) with radius 0 and (4,0) with radius 2. The boundary solves |p| = |p − (4,0)| − 2, which is one branch of a hyperbola focused at the two sites. Along the x-axis the crossing is at x = 3, because the weighted distances 3 and 1 + 2 are equal there.",
    },

    id: "apollonius-diagram",
    name: "Apollonius Diagram",
    category: "geometry",
    complexity: { time: "O(rows · cols · sites)", space: "O(rows · cols + sites)" },
    defaultInput: { sites: DEFAULT_SITES },
    visualType: "point",
    run,
    pseudocode: [
        "start from the weighted sites (center, radius)",
        "cover the bounding box with a square grid",
        "for each row of grid cells, take the center points",
        "for each site, compute |p − c_i| − r_i",
        "keep the site with the smallest weighted distance",
        "color the cell by that site",
        "done: the cells form the Apollonius diagram",
    ],
};

export default module;
