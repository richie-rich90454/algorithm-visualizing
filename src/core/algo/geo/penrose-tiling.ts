/**
 * penrose-tiling.ts – Penrose Tiling by Robinson Triangle Inflation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A Penrose tiling covers the plane aperiodically with two prototiles. The
 * P3 rhombus tiling can be generated from two half-rhombi called Robinson
 * triangles: an obtuse one (angles 36, 36, 108) and an acute one (angles
 * 36, 72, 72). Deflating a triangle means marking golden-ratio points on its
 * sides and replacing it with smaller Robinson triangles. The obtuse tile
 * becomes two obtuse and one acute tile; the acute tile becomes one acute
 * and one obtuse tile. Repeating the deflation produces larger and larger
 * valid patches of a Penrose tiling.
 *
 * The golden ratio is phi = (1 + sqrt(5)) / 2 and psi = 1 / phi.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T) – one pass over the triangles per round
 *   Space: O(T) – T grows like phi^(2k) after k rounds
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Obtuse triangles are drawn with GREEN edges (path).
 *   - Acute triangles are drawn with PINK edges (highlight).
 *   - Marker nodes D and E show the golden-ratio split during a round.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Counts follow (L, S) -> (2L + S, L + S), the matrix [[2,1],[1,1]].
 *   - Every round preserves the total area of the patch.
 *   - The limit is aperiodic: no nonzero translation maps it to itself.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

interface Tri {
    kind: "L" | "S";
    A: Pt;
    B: Pt;
    C: Pt;
}

const PHI = (1 + Math.sqrt(5)) / 2;
const PSI = 1 / PHI;
const PSI2 = PSI * PSI;

function add(a: Pt, b: Pt): Pt {
    return [a[0] + b[0], a[1] + b[1]];
}

function scale(a: Pt, s: number): Pt {
    return [a[0] * s, a[1] * s];
}

function cross(a: Pt, b: Pt, c: Pt): number {
    return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

function area(t: Tri): number {
    return Math.abs(cross(t.A, t.B, t.C)) / 2;
}

/** One deflation round: split every triangle by the golden ratio. */
function deflate(triangles: Tri[]): Tri[] {
    const next: Tri[] = [];
    for (const t of triangles) {
        if (t.kind === "L") {
            const D = add(scale(t.A, PSI2), scale(t.B, PSI));
            const E = add(scale(t.A, PSI2), scale(t.C, PSI));
            next.push({ kind: "L", A: E, B: D, C: t.A });
            next.push({ kind: "S", A: D, B: E, C: t.B });
            next.push({ kind: "L", A: t.C, B: E, C: t.B });
        } else {
            const D = add(scale(t.A, PSI), scale(t.B, PSI2));
            next.push({ kind: "S", A: D, B: t.C, C: t.A });
            next.push({ kind: "L", A: t.C, B: D, C: t.B });
        }
    }
    return next;
}

/** Unique vertices rounded to a stable key. */
function vertexKey(p: Pt): string {
    return `${p[0].toFixed(6)},${p[1].toFixed(6)}`;
}

/**
 * Build nodes and edges for a triangle patch.
 *
 * @param triangles Current triangles.
 * @param markers Extra labeled points to draw.
 * @returns Entities and edges in normalized display coordinates.
 */
function makeScene(
    triangles: Tri[],
    markers: Array<{ label: string; at: Pt }> = [],
): { entities: VisualEntity[]; edges: VisualEdge[] } {
    const allPoints: Pt[] = [];
    for (const t of triangles) {
        allPoints.push(t.A, t.B, t.C);
    }
    for (const m of markers) {
        allPoints.push(m.at);
    }
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const [x, y] of allPoints) {
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
    }
    const span = Math.max(maxX - minX, maxY - minY, 1e-9);
    const unit = 560 / span;

    const idByKey = new Map<string, string>();
    const entities: VisualEntity[] = [];
    const ensure = (p: Pt, label = ""): string => {
        const key = vertexKey(p);
        const existing = idByKey.get(key);
        if (existing) return existing;
        const id = `v-${entities.length}`;
        idByKey.set(key, id);
        entities.push({
            id,
            type: "node",
            label,
            value: [p[0], p[1]],
            state: "unvisited",
            x: (p[0] - minX) * unit,
            y: (maxY - p[1]) * unit,
            width: 0,
            height: 0,
            metadata: { x: p[0], y: p[1] },
        });
        return id;
    };

    const edges: VisualEdge[] = [];
    for (let i = 0; i < triangles.length; i += 1) {
        const t = triangles[i];
        if (!t) continue;
        const a = ensure(t.A);
        const b = ensure(t.B);
        const c = ensure(t.C);
        const state = t.kind === "L" ? "path" : "highlight";
        edges.push(
            { id: `e-${i}-0`, sourceId: a, targetId: b, label: "", state, directed: false },
            { id: `e-${i}-1`, sourceId: b, targetId: c, label: "", state, directed: false },
            { id: `e-${i}-2`, sourceId: c, targetId: a, label: "", state, directed: false },
        );
    }
    for (const m of markers) {
        const id = ensure(m.at, m.label);
        const node = entities.find((e) => e.id === id);
        if (node) node.state = "comparing";
    }
    return { entities, edges };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { rounds?: number } | null) ?? {};
    const requested = Number.isFinite(task.rounds) ? Number(task.rounds) : 6;
    const rounds = Math.max(0, Math.min(8, Math.floor(requested)));

    const apex: Pt = [0, 0];
    const leg: Pt = [1, 0];
    const angle = (108 * Math.PI) / 180;
    const third: Pt = [Math.cos(angle), Math.sin(angle)];

    let triangles: Tri[] = [{ kind: "L", A: apex, B: leg, C: third }];
    let step = 0;

    // Frame 0: the seed triangle.
    {
        const scene = makeScene(triangles);
        yield {
            stepNumber: step,
            entities: scene.entities,
            edges: scene.edges,
            description: "Seed: one obtuse Robinson triangle with angles 36, 36 and 108 degrees.",
            codeLineNumber: 0,
            layout: "point",
            meta: { round: 0, obtuse: 1, acute: 0, area: area(triangles[0] as Tri) },
        };
        step += 1;
    }

    for (let round = 1; round <= rounds; round += 1) {
        const beforeL = triangles.filter((t) => t.kind === "L").length;
        const beforeS = triangles.length - beforeL;

        // Start of the round.
        {
            const scene = makeScene(triangles);
            yield {
                stepNumber: step,
                entities: scene.entities,
                edges: scene.edges,
                description: `Round ${round}: inflate ${beforeL} obtuse and ${beforeS} acute triangles.`,
                codeLineNumber: 1,
                layout: "point",
                meta: { round, obtuse: beforeL, acute: beforeS },
            };
            step += 1;
        }

        // Show the golden-ratio marks on the first obtuse triangle.
        const firstL = triangles.find((t) => t.kind === "L");
        if (round === 1 && firstL) {
            const D = add(scale(firstL.A, PSI2), scale(firstL.B, PSI));
            const E = add(scale(firstL.A, PSI2), scale(firstL.C, PSI));
            const scene = makeScene(triangles, [
                { label: "D", at: D },
                { label: "E", at: E },
            ]);
            yield {
                stepNumber: step,
                entities: scene.entities,
                edges: scene.edges,
                description: "Mark D on AB and E on AC so that AD : DB = AE : EC = phi : 1.",
                codeLineNumber: 2,
                layout: "point",
                meta: { round, AD: PSI, DB: PSI2 },
            };
            step += 1;
        }

        triangles = deflate(triangles);
        const afterL = triangles.filter((t) => t.kind === "L").length;
        const afterS = triangles.length - afterL;

        // Result of splitting the obtuse tiles.
        {
            const scene = makeScene(triangles);
            yield {
                stepNumber: step,
                entities: scene.entities,
                edges: scene.edges,
                description: `Each obtuse tile became two obtuse and one acute tile: now ${afterL} obtuse, ${afterS} acute.`,
                codeLineNumber: 3,
                layout: "point",
                meta: { round, obtuse: afterL, acute: afterS },
            };
            step += 1;
        }

        // Show the golden-ratio mark on the first acute triangle.
        const firstS = triangles.find((t) => t.kind === "S");
        if (round === 1 && firstS) {
            const D = add(scale(firstS.A, PSI), scale(firstS.B, PSI2));
            const scene = makeScene(triangles, [{ label: "D", at: D }]);
            yield {
                stepNumber: step,
                entities: scene.entities,
                edges: scene.edges,
                description: "Mark D on BA of an acute tile so that BD : DA = phi : 1.",
                codeLineNumber: 4,
                layout: "point",
                meta: { round, BD: PSI, DA: PSI2 },
            };
            step += 1;
        }

        {
            const scene = makeScene(triangles);
            yield {
                stepNumber: step,
                entities: scene.entities,
                edges: scene.edges,
                description: `Each acute tile became one acute and one obtuse tile: round ${round} ends with ${triangles.length} triangles.`,
                codeLineNumber: 5,
                layout: "point",
                meta: { round, triangles: triangles.length },
            };
            step += 1;
        }
    }

    const obtuse = triangles.filter((t) => t.kind === "L").length;
    const acute = triangles.length - obtuse;
    const totalArea = triangles.reduce((sum, t) => sum + area(t), 0);
    const scene = makeScene(triangles);

    yield {
        stepNumber: step,
        entities: scene.entities,
        edges: scene.edges,
        description: `Penrose patch after ${rounds} rounds: ${obtuse} obtuse, ${acute} acute, total area ${totalArea.toFixed(4)}.`,
        codeLineNumber: 6,
        layout: "point",
        meta: { round: rounds, obtuse, acute, area: totalArea },
    };
}

/** The Penrose Tiling module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A Penrose tiling uses two shapes to cover the plane without gaps or overlaps but never repeats periodically. Cutting each rhombus in half gives two Robinson triangles, one obtuse and one acute. Deflating a triangle means splitting it at golden-ratio points into smaller triangles of the same two shapes. Repeating the deflation grows a valid patch, and the golden ratio is exactly what makes the pieces fit back together.",
        invariants: [
            "Every round replaces triangles by a non-overlapping set of smaller triangles covering the same region.",
            "The counts satisfy L' = 2L + S and S' = L + S.",
            "The total area of the patch is unchanged by a round.",
            "Every triangle keeps one of the two Robinson shapes up to scale.",
        ],
        correctness:
            "The split points divide the equal sides in the golden ratio, and the identity phi^2 = phi + 1 guarantees that each child has side lengths matching a scaled Robinson triangle. Because each parent is exactly partitioned by its children, induction shows that every round is a valid tiling of the original region. The substitution matrix has eigenvalues phi^2 and phi^-2, so the patch grows aperiodically and the area is preserved.",
        complexityRationale:
            "A round visits each triangle once and produces a constant number of children, so the work is linear in the triangle count. After k rounds the count grows like phi^(2k), giving O(phi^(2k)) time and space.",
        uses: [
            "Quasicrystal and aperiodic tiling models",
            "Decorative and architectural patterns",
            "Teaching substitution systems and the golden ratio",
        ],
        references: [
            "Grünbaum and Shephard, Tilings and Patterns, Chapter 10",
            "Penrose, The role of aesthetics in pure and applied mathematical research, Bulletin of the Institute of Mathematics and its Applications 10 (1974)",
            "Senechal, Quasicrystals and Geometry",
        ],
        workedExample:
            "Start with one obtuse triangle. After one round it becomes two obtuse and one acute, after two rounds five obtuse and three acute, and after three rounds thirteen obtuse and eight acute. The counts are consecutive Fibonacci numbers, and the total area stays equal to the seed area.",
    },
    id: "penrose-tiling",
    name: "Penrose Tiling (Robinson Inflation)",
    category: "geometry",
    complexity: { time: "O(φ^(2k))", space: "O(φ^(2k))" },
    defaultInput: { rounds: 6 },
    visualType: "point",
    run,
    pseudocode: [
        "start with one obtuse Robinson triangle (angles 36, 36, 108)",
        "repeat the inflation for a fixed number of rounds",
        "in each obtuse triangle, mark D and E at the golden ratio on AB and AC",
        "replace the obtuse parent with two obtuse and one acute triangle",
        "in each acute triangle, mark D at the golden ratio on BA",
        "replace the acute parent with one acute and one obtuse triangle",
        "done: the union of all triangles is a Penrose patch",
    ],
};

export default module;
