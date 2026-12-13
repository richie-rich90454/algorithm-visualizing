/**
 * multiplicatively-weighted-voronoi.ts – Multiplicatively Weighted Voronoi Diagram
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Each site i has a position p_i and a positive weight w_i. A point x belongs
 * to the site minimizing the weighted distance
 *
 *   d_i(x) = ||x - p_i|| / w_i
 *
 * Unlike the power diagram (additively weighted, straight bisectors), the
 * bisector between two multiplicatively weighted sites is an Apollonius
 * circle, so cells can be curved and a light site can even own an island
 * inside a heavier one. The diagram is evaluated here on a regular grid of
 * sample points: every site sweeps the grid once and keeps the points for
 * which it is the closest so far.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k · m · n) – k sites over n grid samples, m cells each
 *   Space: O(n) for the owner and best-distance arrays
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Sites are YELLOW cells labeled S0, S1, ...
 *   - Cells claimed by the current site are BLUE (active).
 *   - Cells claimed by an earlier site stay GREEN (visited).
 *   - Unclaimed samples remain GRAY (unvisited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Scaling every weight by the same constant changes nothing.
 *   - With equal weights the diagram reduces to the ordinary Voronoi diagram.
 *   - The weighted distance is not a metric when weights differ.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

type Site = [number, number, number];

const GRID_COLS = 9;
const GRID_ROWS = 7;

const DEFAULT_SITES: Site[] = [
    [1, 1, 1],
    [7, 1, 2],
    [4, 4, 0.7],
    [2, 5, 1.5],
    [8, 5, 0.9],
];

/**
 * Build the grid of sample cells.
 *
 * @param owner Owner index per cell, or -1 when unclaimed.
 * @param best Best weighted distance per cell.
 * @param siteAt Site index drawn on each cell, or -1.
 * @param changed Cells whose owner changed in this step.
 * @returns Cell entities carrying row/col metadata.
 */
function makeCells(
    owner: number[][],
    best: number[][],
    siteAt: Map<string, number>,
    changed: Set<string>,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < GRID_ROWS; row += 1) {
        for (let col = 0; col < GRID_COLS; col += 1) {
            const ownerIndex = owner[row]?.[col] ?? -1;
            const distance = best[row]?.[col] ?? Infinity;
            const siteIndex = siteAt.get(`${row},${col}`) ?? -1;
            const key = `${row},${col}`;
            let state: VisualEntity["state"] = "unvisited";
            let label = "";
            if (ownerIndex >= 0) {
                state = "visited";
                label = String(ownerIndex);
            }
            if (changed.has(key)) {
                state = "active";
            }
            if (siteIndex >= 0) {
                state = "pivot";
                label = `S${siteIndex}`;
            }
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label,
                value: ownerIndex,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    row,
                    col,
                    owner: ownerIndex,
                    distance: Number.isFinite(distance) ? Number(distance.toFixed(4)) : -1,
                },
            });
        }
    }
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { sites?: Site[]; cols?: number; rows?: number } | null) ?? {};
    const sites: Site[] = Array.isArray(task.sites) && task.sites.length > 0 ? task.sites : DEFAULT_SITES;

    let step = 0;
    const owner: number[][] = Array.from({ length: GRID_ROWS }, () =>
        new Array<number>(GRID_COLS).fill(-1),
    );
    const best: number[][] = Array.from({ length: GRID_ROWS }, () =>
        new Array<number>(GRID_COLS).fill(Infinity),
    );
    const siteAt = new Map<string, number>();
    for (let s = 0; s < sites.length; s += 1) {
        const site = sites[s];
        if (!site) continue;
        const col = Math.max(0, Math.min(GRID_COLS - 1, Math.round(site[0])));
        const row = Math.max(0, Math.min(GRID_ROWS - 1, Math.round(site[1])));
        siteAt.set(`${row},${col}`, s);
    }

    // Frame 0: the weighted sites.
    yield {
        stepNumber: step,
        entities: makeCells(owner, best, siteAt, new Set()),
        edges: [],
        description: `Weighted sites: ${sites.map((s, i) => `S${i}(${s[0]}, ${s[1]}, w=${s[2]})`).join(", ")}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { rows: GRID_ROWS, cols: GRID_COLS, sites: sites.length },
    };
    step += 1;

    // Frame 1: initialize the best distances.
    yield {
        stepNumber: step,
        entities: makeCells(owner, best, siteAt, new Set()),
        edges: [],
        description: "Initialize every sample with an infinite best weighted distance.",
        codeLineNumber: 1,
        layout: "grid",
        meta: { rows: GRID_ROWS, cols: GRID_COLS },
    };
    step += 1;

    for (let s = 0; s < sites.length; s += 1) {
        const site = sites[s];
        if (!site) continue;
        const [sx, sy, rawWeight] = site;
        const weight = rawWeight > 0 ? rawWeight : 1;

        yield {
            stepNumber: step,
            entities: makeCells(owner, best, siteAt, new Set()),
            edges: [],
            description: `Consider site S${s} at (${sx}, ${sy}) with weight ${weight}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { rows: GRID_ROWS, cols: GRID_COLS, site: s, weight },
        };
        step += 1;

        // Compute the weighted distance of every sample to this site.
        const changed = new Set<string>();
        for (let row = 0; row < GRID_ROWS; row += 1) {
            for (let col = 0; col < GRID_COLS; col += 1) {
                const d = Math.hypot(col - sx, row - sy) / weight;
                if (d < (best[row]?.[col] ?? Infinity)) {
                    best[row]![col] = d;
                    owner[row]![col] = s;
                    changed.add(`${row},${col}`);
                }
            }
        }

        yield {
            stepNumber: step,
            entities: makeCells(owner, best, siteAt, changed),
            edges: [],
            description: `Distances ||x - S${s}|| / ${weight} computed for all ${GRID_ROWS * GRID_COLS} samples.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { rows: GRID_ROWS, cols: GRID_COLS, site: s },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeCells(owner, best, siteAt, changed),
            edges: [],
            description: `${changed.size} sample(s) now belong to S${s} because their weighted distance improved.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { rows: GRID_ROWS, cols: GRID_COLS, site: s, changed: changed.size },
        };
        step += 1;
    }

    // Final frame: the completed diagram.
    const counts = new Map<number, number>();
    for (let row = 0; row < GRID_ROWS; row += 1) {
        for (let col = 0; col < GRID_COLS; col += 1) {
            const o = owner[row]?.[col] ?? -1;
            counts.set(o, (counts.get(o) ?? 0) + 1);
        }
    }
    const summary = sites.map((_, i) => `S${i}: ${counts.get(i) ?? 0}`).join(", ");

    yield {
        stepNumber: step,
        entities: makeCells(owner, best, siteAt, new Set()),
        edges: [],
        description: `Multiplicatively weighted Voronoi diagram complete – ${summary}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: {
            rows: GRID_ROWS,
            cols: GRID_COLS,
            owner: owner.map((r) => [...r]),
        },
    };
}

/** The Multiplicatively Weighted Voronoi module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A multiplicatively weighted Voronoi diagram assigns every point of the plane to the site with the smallest distance divided by that site's weight. A large weight means a site reaches far, so cells have different sizes and their boundaries can curve. The grid evaluation simply lets each site claim the samples it is closest to, which makes the weight's effect easy to see.",
        invariants: [
            "A sample belongs to the site minimizing ||x - p_i|| / w_i.",
            "Scaling all weights by the same positive constant leaves every owner unchanged.",
            "With all weights equal to one the diagram is the ordinary Voronoi diagram.",
            "A claim is only replaced when the new weighted distance is strictly smaller.",
        ],
        correctness:
            "Each sample stores the smallest weighted distance seen so far together with its owner. Processing every site exactly once and replacing the stored value only on a strict improvement leaves, at the end, the global minimum over all sites. Ties keep the earlier site, which makes the result deterministic. Grid sampling approximates the continuous diagram; the approximation improves as the grid is refined.",
        complexityRationale:
            "There are k sites and n grid samples. Each site scans all n samples with constant work, so the total is O(k*n) time. The owner and distance arrays need O(n) space, and each frame rebuilds O(n) cells.",
        uses: [
            "Market and service-area analysis where a store's reach grows with its size",
            "Modeling wireless transmitter coverage with different powers",
            "Facility location and territory design with unequal importance",
        ],
        references: [
            "Aurenhammer, Voronoi Diagrams: A Survey of a Fundamental Geometric Data Structure, ACM Computing Surveys 23 (1991)",
            "Okabe, Boots, Sugihara, and Chiu, Spatial Tessellations: Concepts and Applications of Voronoi Diagrams",
        ],
        workedExample:
            "With sites S0 at (1,1) with weight 1 and S1 at (7,1) with weight 2, the bisector satisfies ||x-S0|| = ||x-S1||/2, an Apollonius circle centered near (9,1). Samples far to the right still belong to S1 even though S1 is farther in plain Euclidean distance.",
    },
    id: "multiplicatively-weighted-voronoi",
    name: "Multiplicatively Weighted Voronoi",
    category: "geometry",
    complexity: { time: "O(k·n)", space: "O(n)" },
    defaultInput: { sites: DEFAULT_SITES, cols: GRID_COLS, rows: GRID_ROWS },
    visualType: "grid",
    run,
    pseudocode: [
        "set up the weighted sites and an empty grid of samples",
        "for every sample keep the smallest weighted distance seen so far",
        "for each site S with weight w:",
        "  compute ||x - S|| / w for every sample x",
        "  if it beats the stored distance, assign x to S",
        "done: each sample belongs to its nearest weighted site",
    ],
};

export default module;
