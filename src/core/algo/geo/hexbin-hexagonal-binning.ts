/**
 * hexbin-hexagonal-binning.ts – Hexagonal binning of planar points
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Groups points into hexagonal cells. Pointy-top hexagons form a honeycomb
 * indexed by axial coordinates (q, r). A point is mapped to fractional axial
 * coordinates, rounded to the nearest hexagon in cube space, and counted in
 * that bin. Hexagonal bins are popular for density plots because every cell
 * has six equidistant neighbors and the same area, unlike square bins whose
 * corners are farther from the center than their edges.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – one constant-time conversion per point
 *   Space: O(n) for the bins and the visual entities
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The point being binned is YELLOW (active).
 *   - Occupied hexagon centers are GREEN (sorted) with their running count.
 *   - An edge connects each point to the center of its bin.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every point belongs to exactly one bin.
 *   - The rounded axial pair is the hexagon whose center is nearest the point.
 */
import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

type Pt = [number, number];
type Bin = { q: number; r: number; count: number; center: Pt; members: number[] };

const SQRT3 = Math.sqrt(3);

const DEFAULT_POINTS: Pt[] = [
    [0.8, 1.1],
    [1.2, 1.6],
    [3.4, 0.7],
    [4.1, 1.3],
    [5.9, 0.9],
    [2.2, 3.4],
    [2.8, 3.9],
    [5.1, 3.1],
    [6.4, 3.6],
    [0.9, 5.2],
    [4.2, 5.4],
    [6.1, 5.8],
];

/** Convert a planar point to fractional axial hex coordinates. */
function pointToAxial(x: number, y: number, size: number): Pt {
    return [((SQRT3 / 3) * x - y / 3) / size, ((2 / 3) * y) / size];
}

/** Round fractional axial coordinates to the nearest hexagon via cube rounding. */
function cubeRound(q: number, r: number): Pt {
    const x = q;
    const z = r;
    const y = -x - z;
    let rx = Math.round(x);
    let ry = Math.round(y);
    let rz = Math.round(z);
    const dx = Math.abs(rx - x);
    const dy = Math.abs(ry - y);
    const dz = Math.abs(rz - z);
    if (dx > dy && dx > dz) {
        rx = -ry - rz;
    } else if (dy > dz) {
        ry = -rx - rz;
    } else {
        rz = -rx - ry;
    }
    return [rx, rz];
}

/** Center of the pointy-top hexagon with axial coordinates (q, r). */
function hexCenter(q: number, r: number, size: number): Pt {
    return [size * SQRT3 * (q + r / 2), size * (3 / 2) * r];
}

function node(
    id: string,
    p: Pt,
    state: EntityState,
    label: string,
    metadata: Record<string, number | string | boolean> = {},
): VisualEntity {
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
    const task = (input as { points?: Pt[]; size?: number } | null) ?? {};
    const points = task.points ?? DEFAULT_POINTS;
    const size = typeof task.size === "number" && task.size > 0 ? task.size : 1;

    const pointEntities = points.map((p, i) =>
        node(`p-${i}`, p, "unvisited", String(i), { index: i }),
    );
    const pointById = new Map(pointEntities.map((e) => [e.id, e]));
    const centerEntities = new Map<string, VisualEntity>();
    const bins = new Map<string, Bin>();
    const edges: VisualEdge[] = [];
    const assignments: Pt[] = [];
    let step = 0;

    const binList = (): Bin[] => [...bins.values()].sort((a, b) => a.q - b.q || a.r - b.r);

    const snapshot = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [
            ...points.map((_, i) => {
                const source = pointById.get(`p-${i}`) as VisualEntity;
                return { ...source, metadata: { ...source.metadata } };
            }),
            ...binList().map((bin) => {
                const source = centerEntities.get(`hex-${bin.q}-${bin.r}`) as VisualEntity;
                return { ...source, metadata: { ...source.metadata } };
            }),
        ];
        return {
            stepNumber: step++,
            entities,
            edges: edges.map((e) => ({ ...e })),
            description,
            codeLineNumber,
            layout: "point",
            meta: {
                size,
                bins: binList().map((b) => ({ q: b.q, r: b.r, count: b.count })),
                ...meta,
            },
        };
    };

    yield snapshot("Hexagonal binning of the point set.", 0, { processed: 0 });

    for (let i = 0; i < points.length; i += 1) {
        const point = points[i] as Pt;
        const entity = pointById.get(`p-${i}`) as VisualEntity;
        entity.state = "active";

        const [qf, rf] = pointToAxial(point[0], point[1], size);
        yield snapshot(
            `Point ${i}: fractional axial coordinates (${qf.toFixed(2)}, ${rf.toFixed(2)}).`,
            1,
            {
                point: i,
                qFractional: Number(qf.toFixed(4)),
                rFractional: Number(rf.toFixed(4)),
            },
        );

        const [q, r] = cubeRound(qf, rf);
        yield snapshot(`Round in cube space to hexagon (${q}, ${r}).`, 2, { point: i, q, r });

        const center = hexCenter(q, r, size);
        const key = `hex-${q}-${r}`;
        if (!centerEntities.has(key)) {
            centerEntities.set(key, node(key, center, "sorted", "0", { q, r, count: 0 }));
        }
        yield snapshot(`Hexagon center at (${center[0].toFixed(2)}, ${center[1].toFixed(2)}).`, 3, {
            point: i,
            q,
            r,
            centerX: Number(center[0].toFixed(4)),
            centerY: Number(center[1].toFixed(4)),
        });

        const bin = bins.get(`${q},${r}`) ?? { q, r, count: 0, center, members: [] };
        bin.count += 1;
        bin.members.push(i);
        bins.set(`${q},${r}`, bin);
        const centerEntity = centerEntities.get(key) as VisualEntity;
        centerEntity.label = String(bin.count);
        centerEntity.metadata = { q, r, count: bin.count };
        edges.push({
            id: `assign-${i}`,
            sourceId: `p-${i}`,
            targetId: key,
            label: "",
            state: "path",
            directed: false,
        });
        assignments.push([q, r]);
        entity.state = "visited";
        yield snapshot(`Point ${i} joins bin (${q}, ${r}) – count ${bin.count}.`, 4, {
            point: i,
            q,
            r,
            count: bin.count,
        });
    }

    yield snapshot(
        `Occupied bins: ${binList()
            .map((b) => `(${b.q},${b.r})=${b.count}`)
            .join(", ")}.`,
        5,
        {
            occupied: bins.size,
        },
    );

    for (const entity of pointEntities) entity.state = "sorted";
    yield snapshot("Done: every point belongs to exactly one hexagon.", 6, {
        occupied: bins.size,
        assignments,
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Hexagons tile the plane with six equal neighbors and equal cell area, so a hexagonal histogram avoids the corner distortion of square bins. Axial coordinates label each hexagon with two integers; converting a point means measuring its position along two slanted axes and rounding to the nearest lattice cell.",
        invariants: [
            "Cube coordinates always satisfy x + y + z = 0.",
            "After cube rounding the largest coordinate error is corrected, leaving the nearest hexagon.",
            "Each point increments exactly one bin count.",
        ],
        correctness:
            "Pointy-top hexagon centers sit on a triangular lattice. The linear map from planar coordinates to axial coordinates inverts the center formula exactly, so a point's fractional axial pair equals the lattice coordinate of its nearest center plus a bounded offset. Cube rounding projects that offset onto the nearest lattice point because the hexagonal Voronoi cell is the region where one coordinate dominates the error; correcting the dominant one returns the true nearest center. Hence each point is counted once, in the hexagon that contains it.",
        complexityRationale:
            "Each point performs a constant amount of arithmetic for the axial conversion, cube rounding, and center lookup, so the total is linear in the number of points. The map of occupied bins and the per-point entities use linear space.",
        uses: [
            "Density plots for scatter data over maps",
            "Aggregating sensor readings into equal-area cells",
            "Spatial hashing for neighbor queries on a hexagonal lattice",
        ],
        references: [
            "Red Blob Games, Hexagonal Grids (Amit Patel)",
            "Carr et al., Hexbin: Hexagonal Binning Routines, R package documentation",
        ],
        workedExample:
            "For size 1 and point (0, 0): q = 0 and r = 0, so it lands in (0, 0). For point (1.7, 0.9): q = sqrt(3)/3 * 1.7 - 0.3 = 0.68 and r = 0.6, which cubes to (1, 0), the hexagon whose center is at (1.73, 0.00).",
    },
    id: "hexbin-hexagonal-binning",
    name: "Hexagonal Binning (Hexbin)",
    category: "geometry",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { points: DEFAULT_POINTS, size: 1 },
    visualType: "point",
    run,
    pseudocode: [
        "start with the point set and the hexagon size",
        "convert each (x, y) to fractional axial coordinates",
        "round the fractional cube coordinates to the nearest hex",
        "compute the hexagon center for the rounded pair",
        "increment the count for that hexagon bin",
        "collect the occupied bins with counts and centers",
        "done: every point belongs to exactly one hexagon",
    ],
};

export default module;
