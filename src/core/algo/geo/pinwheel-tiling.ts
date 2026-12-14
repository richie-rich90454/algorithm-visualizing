/**
 * pinwheel-tiling.ts - Pinwheel Tiling by Right-Triangle Substitution
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The pinwheel tiling is built from a right triangle with legs in ratio 1:2.
 * Drop the altitude from the right angle to the hypotenuse: the smaller piece
 * is one child at scale 1/sqrt(5), and the larger piece, at scale 2/sqrt(5), is
 * split at its side midpoints into four more children. Each triangle therefore
 * becomes five congruent copies at scale 1/sqrt(5), and repeating the rule
 * produces the aperiodic pinwheel pattern.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(5^d) for depth d, one visit per triangle
 *   Space: O(5^d) for the triangles of the deepest level
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Triangle sides are edges between shared vertices.
 *   - The pieces produced by the current rule are YELLOW; older ones are BLUE.
 *   - The final level is GREEN.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];
type Triangle = [Point, Point, Point];

const SCALE = 140;

function subtract(a: Point, b: Point): Point {
    return [a[0] - b[0], a[1] - b[1]];
}

function dot(a: Point, b: Point): number {
    return a[0] * b[0] + a[1] * b[1];
}

function distance(a: Point, b: Point): number {
    return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function area(triangle: Triangle): number {
    const [a, b, c] = triangle;
    return Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2;
}

/** Perpendicular foot of A on line BC. */
function foot(a: Point, b: Point, c: Point): Point {
    const bc = subtract(c, b);
    const lengthSquared = dot(bc, bc);
    if (lengthSquared === 0) return [b[0], b[1]];
    const t = dot(subtract(a, b), bc) / lengthSquared;
    return [b[0] + bc[0] * t, b[1] + bc[1] * t];
}

function midpoint(a: Point, b: Point): Point {
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
}

/** Split a triangle into four half-size similar triangles. */
function midpointSplit(triangle: Triangle): Triangle[] {
    const [p, q, r] = triangle;
    const pq = midpoint(p, q);
    const qr = midpoint(q, r);
    const rp = midpoint(r, p);
    return [
        [p, pq, rp],
        [pq, q, qr],
        [rp, qr, r],
        [qr, rp, pq],
    ];
}

/** The five pinwheel children of a right triangle whose right angle is at A. */
function subdivide(triangle: Triangle): { small: Triangle; large: Triangle; four: Triangle[] } {
    const [a, b, c] = triangle;
    const d = foot(a, b, c);
    const ab = distance(a, b);
    const ac = distance(a, c);
    const small: Triangle = ab <= ac ? [d, a, b] : [d, a, c];
    const large: Triangle = ab <= ac ? [d, a, c] : [d, a, b];
    return { small, large, four: midpointSplit(large) };
}

function key(point: Point): string {
    return `${point[0].toFixed(9)},${point[1].toFixed(9)}`;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { depth?: number } | null) ?? {};
    const depth =
        typeof task.depth === "number" && Number.isFinite(task.depth)
            ? Math.max(0, Math.min(3, Math.floor(task.depth)))
            : 2;
    const initial: Triangle = [
        [0, 0],
        [2, 0],
        [0, 1],
    ];
    let triangles: Triangle[] = [initial];
    let step = 0;

    const frame = (
        line: number,
        description: string,
        shown: Triangle[],
        highlight: Set<string>,
        meta: Record<string, number | string | string[]> = {},
    ): VisualFrame => {
        const nodes = new Map<string, VisualEntity>();
        const edges = new Map<string, VisualEdge>();
        for (const triangle of shown) {
            const ids = triangle.map((point) => {
                const id = `v-${key(point)}`;
                if (!nodes.has(id)) {
                    nodes.set(id, {
                        id,
                        type: "node" as const,
                        label: "",
                        value: point,
                        state: "unvisited",
                        x: point[0] * SCALE,
                        y: -point[1] * SCALE,
                        width: 0,
                        height: 0,
                        metadata: { x: point[0], y: point[1] },
                    });
                }
                return id;
            });
            for (let i = 0; i < 3; i += 1) {
                const a = ids[i] as string;
                const b = ids[(i + 1) % 3] as string;
                const edgeKey = a < b ? `${a}|${b}` : `${b}|${a}`;
                const state: EntityState = highlight.has(edgeKey) ? "active" : "visited";
                if (!edges.has(edgeKey)) {
                    edges.set(edgeKey, { id: `e-${edgeKey}`, sourceId: a, targetId: b, label: "", state, directed: false });
                } else if (state === "active") {
                    edges.set(edgeKey, { ...(edges.get(edgeKey) as VisualEdge), state });
                }
                if (state === "active") {
                    (nodes.get(a) as VisualEntity).state = "active";
                    (nodes.get(b) as VisualEntity).state = "active";
                }
            }
        }
        return {
            stepNumber: step++,
            entities: [...nodes.values()],
            edges: [...edges.values()],
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: { depth, triangles: shown.length, area: shown.reduce((total, item) => total + area(item), 0), ...meta },
        };
    };

    const edgeKeys = (list: Triangle[]): Set<string> => {
        const keys = new Set<string>();
        for (const triangle of list) {
            const ids = triangle.map((point) => `v-${key(point)}`);
            for (let i = 0; i < 3; i += 1) {
                const a = ids[i] as string;
                const b = ids[(i + 1) % 3] as string;
                keys.add(a < b ? `${a}|${b}` : `${b}|${a}`);
            }
        }
        return keys;
    };

    yield frame(0, `Start from a right triangle with legs 2 and 1; subdivide ${depth} time(s).`, triangles, new Set());

    for (let level = 1; level <= depth; level += 1) {
        yield frame(1, `Level ${level}: apply the pinwheel substitution to ${triangles.length} triangle(s).`, triangles, new Set());

        const smalls: Triangle[] = [];
        const larges: Triangle[] = [];
        const fours: Triangle[] = [];
        const altitudes = new Set<string>();
        const parts = triangles.map((triangle) => subdivide(triangle));
        for (const part of parts) {
            smalls.push(part.small);
            larges.push(part.large);
            fours.push(...part.four);
            const d = part.small[0] as Point;
            const a = part.small[1] as Point;
            const idA = `v-${key(a)}`;
            const idD = `v-${key(d)}`;
            altitudes.add(idA < idD ? `${idA}|${idD}` : `${idD}|${idA}`);
        }

        yield frame(2, "Drop the altitude from each right angle to the hypotenuse.", [...smalls, ...larges], altitudes, {
            level,
            altitudes: altitudes.size,
        });
        yield frame(3, "The smaller piece is one child at scale 1/sqrt(5).", smalls, edgeKeys(smalls), {
            level,
            children: smalls.length,
        });
        yield frame(4, "The larger piece has scale 2/sqrt(5).", larges, edgeKeys(larges), {
            level,
            children: larges.length,
        });
        yield frame(5, "Split each larger piece at its side midpoints into four children.", fours, edgeKeys(fours), {
            level,
            children: fours.length,
        });
        triangles = parts.flatMap((part) => [part.small, ...part.four]);
        yield frame(6, `Level ${level} complete: ${triangles.length} triangles of equal area.`, triangles, edgeKeys(triangles), {
            level,
            children: triangles.length,
        });
    }

    const ratios = triangles.map((triangle) => {
        const [a, b, c] = triangle;
        const sides = [distance(a, b), distance(b, c), distance(c, a)].sort((x, y) => x - y);
        return (sides[1] as number) / (sides[0] as number);
    });
    const totalArea = triangles.reduce((total, item) => total + area(item), 0);
    yield frame(
        7,
        `Done: ${triangles.length} triangle(s), total area ${totalArea.toFixed(6)}.`,
        triangles,
        edgeKeys(triangles),
        {
            triangles: triangles.length,
            area: totalArea,
            ratioMin: Math.min(...ratios),
            ratioMax: Math.max(...ratios),
        },
    );
}

const module: AlgorithmModule = {
    id: "pinwheel-tiling",
    name: "Pinwheel Tiling",
    category: "geometry",
    complexity: { time: "O(5^d)", space: "O(5^d)" },
    defaultInput: { depth: 2 },
    visualType: "graph",
    run,
    pseudocode: [
        "read the starting right triangle and the subdivision depth",
        "repeat for each level",
        "for every triangle, drop the altitude from the right angle to the hypotenuse",
        "the smaller piece is one child, similar with scale 1/sqrt(5)",
        "the larger piece has scale 2/sqrt(5)",
        "split the larger piece at the midpoints of its sides into four children",
        "replace each triangle by its five children",
        "done: the triangles form the pinwheel tiling approximation",
    ],
    education: {
        intuition:
            "A right triangle with legs 1 and 2 has hypotenuse sqrt(5), so the altitude to the hypotenuse cuts it into pieces at scale 1/sqrt(5) and 2/sqrt(5). The small piece is already a child, and the large piece is similar to the parent, so halving it at the midpoints yields four more children of the same size. Five equal children per parent is the substitution rule behind the pinwheel tiling.",
        invariants: [
            "Every child has area equal to one fifth of its parent.",
            "Every triangle stays similar to the original 1:2:sqrt(5) triangle.",
            "The total area of the level equals the area of the starting triangle.",
        ],
        correctness:
            "The altitude theorem gives the two pieces areas in ratio 1:4 and similarity scales 1/sqrt(5) and 2/sqrt(5). The midpoint split of any triangle produces four congruent copies at half scale, so the large piece becomes four copies at scale (2/sqrt(5))*(1/2) = 1/sqrt(5). Thus all five children are congruent to each other and similar to the parent, and area is conserved at every level. Repeating a valid substitution yields a valid tiling of the original region.",
        complexityRationale:
            "Each level multiplies the triangle count by five, so after d levels there are 5^d triangles and the total work is proportional to that geometric sum. Storing the deepest level dominates the memory.",
        uses: [
            "Generating aperiodic test patterns for rendering",
            "Studying substitution tilings with statistical circular symmetry",
            "Teaching rep-tiles and self-similar decompositions",
        ],
        references: [
            "Radin, The pinwheel tilings of the plane, Annals of Mathematics 139 (1994)",
            "Conway, Burgiel, and Goodman-Strauss, The Symmetries of Things, A K Peters, 2008",
            "Grunbaum and Shephard, Tilings and Patterns, W. H. Freeman, 1987",
        ],
        workedExample:
            "Start with area 1. After one level the five children each have area 1/5. After two levels there are 25 triangles of area 1/25, and their total area is again 1. The long-to-short side ratio of every triangle stays 2, which the final frame reports as ratioMin and ratioMax.",
    },
};

export default module;
