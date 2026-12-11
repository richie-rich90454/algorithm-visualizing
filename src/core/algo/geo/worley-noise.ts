/**
 * worley-noise.ts – Worley (cellular) noise
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Scatters feature points across a grid and, for every pixel, records the
 * distance to the nearest feature F1 and to the second nearest F2. F1 paints
 * smooth cell interiors while F2 - F1 draws bright borders where a pixel is
 * almost equidistant from two features. The result is the classic cellular
 * texture used for stone, water caustics, and organic shading.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(rows * cols * features) – brute force over the feature set
 *   Space: O(rows * cols) for the two distance grids
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Feature points are GREEN (sorted) nodes.
 *   - The pixel being evaluated is YELLOW (active).
 *   - Evaluated pixels are BLUE (visited); pending pixels stay gray.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - 0 <= F1 <= F2 at every pixel.
 *   - F1 is zero exactly at a feature point.
 *   - F2 - F1 vanishes on the boundary between two cells.
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

const DEFAULT_FEATURES: Pt[] = [
    [1.2, 1.6],
    [5.8, 1.1],
    [3.6, 3.9],
    [0.7, 5.9],
    [6.8, 5.2],
    [4.2, 6.6],
];

const ROWS = 8;
const COLS = 8;

function node(id: string, p: Pt, state: EntityState, label: string, metadata: Record<string, number | string | boolean> = {}): VisualEntity {
    return {
        id,
        type: "node" as const,
        label,
        value: [p[0], p[1]],
        state,
        x: p[0] * 40,
        y: p[1] * 40,
        width: 0,
        height: 0,
        metadata,
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { features?: Pt[]; rows?: number; cols?: number } | null) ?? {};
    const features = task.features ?? DEFAULT_FEATURES;
    const rows = typeof task.rows === "number" && task.rows > 0 ? Math.floor(task.rows) : ROWS;
    const cols = typeof task.cols === "number" && task.cols > 0 ? Math.floor(task.cols) : COLS;

    const f1: number[][] = Array.from({ length: rows }, () => Array.from({ length: cols }, () => 0));
    const f2: number[][] = Array.from({ length: rows }, () => Array.from({ length: cols }, () => 0));
    const done: boolean[][] = Array.from({ length: rows }, () => Array.from({ length: cols }, () => false));
    let step = 0;

    const featureEntities = features.map((p, i) => node(`f-${i}`, p, "sorted", String(i), { index: i }));

    const snapshot = (
        current: [number, number] | null,
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = featureEntities.map((e) => ({ ...e, metadata: { ...e.metadata } }));
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                const isCurrent = current !== null && current[0] === r && current[1] === c;
                const finished = done[r]?.[c] ?? false;
                const state: EntityState = isCurrent ? "active" : finished ? "visited" : "unvisited";
                entities.push(
                    node(
                        `px-${r}-${c}`,
                        [c + 0.5, r + 0.5],
                        state,
                        finished || isCurrent ? (f1[r]?.[c] ?? 0).toFixed(2) : "",
                        { row: r, col: c, f1: Number((f1[r]?.[c] ?? 0).toFixed(4)), f2: Number((f2[r]?.[c] ?? 0).toFixed(4)) },
                    ),
                );
            }
        }
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "point",
            meta: { rows, cols, features: features.length, ...meta },
        };
    };

    yield snapshot(null, `Place ${features.length} feature points on a ${rows}x${cols} grid.`, 0, {
        featureList: features.map((p) => [p[0], p[1]] as [number, number]),
    });

    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            const px = c + 0.5;
            const py = r + 0.5;

            const distances = features.map((f) => Math.hypot(f[0] - px, f[1] - py));
            yield snapshot([r, c], `Pixel (${r}, ${c}): measure distance to all ${features.length} features.`, 1, {
                row: r,
                col: c,
                nearest: Number(Math.min(...distances).toFixed(4)),
            });

            const sorted = [...distances].sort((a, b) => a - b);
            const nearest = sorted[0] ?? 0;
            const second = sorted[1] ?? nearest;
            yield snapshot([r, c], `Keep F1 = ${nearest.toFixed(3)} and F2 = ${second.toFixed(3)}.`, 2, {
                row: r,
                col: c,
                f1: Number(nearest.toFixed(4)),
                f2: Number(second.toFixed(4)),
            });

            (f1[r] as number[])[c] = nearest;
            (f2[r] as number[])[c] = second;
            (done[r] as boolean[])[c] = true;
            yield snapshot([r, c], `Record F1 and F2 - F1 = ${(second - nearest).toFixed(3)}.`, 3, {
                row: r,
                col: c,
                border: Number((second - nearest).toFixed(4)),
            });
        }
    }

    yield snapshot(null, "Done: F1 fills the cells and F2 - F1 traces their borders.", 4, {
        f1: f1.map((row) => row.map((v) => Number(v.toFixed(4)))),
        f2: f2.map((row) => row.map((v) => Number(v.toFixed(4)))),
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Worley noise answers a simple question at every pixel: how far is the closest feature point, and how far is the next one? The nearest distance is constant on the interior of a cell and grows toward its rim, while the gap between the two nearest distances collapses to zero exactly on the border between cells. Combining the two fields gives smooth blobs with crisp edges.",
        invariants: [
            "F1 is the minimum distance to any feature, so 0 <= F1 <= F2.",
            "F1 equals zero at a feature point and increases with distance from it.",
            "F2 - F1 is zero whenever a pixel is equidistant from two features.",
        ],
        correctness:
            "For each pixel the full feature list is scanned, so the two smallest distances are exactly F1 and F2. Sorting preserves the multiset of distances, so the first two entries are the two smallest. The border field F2 - F1 is nonnegative because the sorted list is nondecreasing, and it vanishes precisely when the two smallest distances tie, which is the definition of a cell boundary.",
        complexityRationale:
            "Every pixel measures its distance to each of the k features, giving O(rows * cols * k) time, and the two distance grids take O(rows * cols) space. The default grid is small, so brute force is both exact and fast.",
        uses: [
            "Procedural textures for stone, foam, and organic surfaces",
            "Scattering points and sizing footprints in map generation",
            "Approximating a Voronoi diagram without building its edges",
        ],
        references: [
            "Worley, A Cellular Texture Basis Function, SIGGRAPH (1996)",
            "Book of Shaders, Cellular Noise chapter",
        ],
        workedExample:
            "With features at (0, 0) and (2, 0), the pixel (1, 0) has distances 1 and 1, so F1 = 1 and F2 - F1 = 0: it sits on the border. The pixel (0.5, 0) has distances 0.5 and 1.5, so F1 = 0.5 and F2 - F1 = 1: it sits well inside the first cell.",
    },
    id: "worley-noise",
    name: "Worley Noise",
    category: "geometry",
    complexity: { time: "O(rows * cols * features)", space: "O(rows * cols)" },
    defaultInput: { features: DEFAULT_FEATURES, rows: ROWS, cols: COLS },
    visualType: "point",
    run,
    pseudocode: [
        "place the feature points on the grid",
        "for each pixel, measure the distance to every feature",
        "keep the nearest distance F1 and the second nearest F2",
        "write F1 and F2 - F1 into the pixel record",
        "done: F1 fills cell interiors, F2 - F1 traces borders",
    ],
};

export default module;
