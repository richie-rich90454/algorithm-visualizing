/**
 * kaleidoscope.ts - Kaleidoscope Symmetry
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A real kaleidoscope shows a handful of shards through two mirrors, yet the
 * eye sees a full symmetric rosette. Mathematically that rosette is the orbit
 * of one wedge-shaped motif under the dihedral group D_n: n rotations plus n
 * reflections. This module draws a seeded polyline inside a single wedge of
 * angle pi/n, then copies it with every rotation and every mirror image. The
 * result is invariant under a rotation of 2pi/n and under reflection, which is
 * exactly what the mirrors enforce.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * m) for n rotations and m motif points
 *   Space: O(n * m)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Every copied motif point is a node; consecutive motif points are edges.
 *   - Even sectors are GREEN (sorted), mirrored odd sectors are YELLOW.
 *   - meta carries the order, the motif, and the total point count.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every point has the same radius as one motif point.
 *   - The point set is invariant under rotation by 2pi/n.
 *   - The point set is invariant under reflection across the x-axis.
 *   - The motif is a pure function of the seed.
 */

import type { AlgorithmModule, MetaValue, VisualEntity, VisualEdge, VisualFrame } from "@/types";

interface Task {
    order: number;
    points: number;
    seed: number;
}

const DEFAULT_TASK: Task = { order: 6, points: 9, seed: 20240607 };

function normalize(input: unknown): Task {
    const task = (input as Partial<Task> | null) ?? {};
    const order = Number.isFinite(Number(task.order))
        ? Math.max(3, Math.min(10, Math.trunc(Number(task.order))))
        : DEFAULT_TASK.order;
    const points = Number.isFinite(Number(task.points))
        ? Math.max(3, Math.min(16, Math.trunc(Number(task.points))))
        : DEFAULT_TASK.points;
    const seed = Number.isFinite(Number(task.seed)) ? Number(task.seed) >>> 0 : DEFAULT_TASK.seed;
    return { order, points, seed };
}

const round3 = (value: number): number => Number(value.toFixed(3));

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { order, points, seed } = normalize(input);
    const wedge = Math.PI / order;
    let state = seed;
    const next = (): number => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return state / 0x100000000;
    };

    const motif: Array<[number, number]> = [];
    for (let i = 0; i < points; i += 1) {
        const angle = (wedge * i) / (points - 1);
        const radius = 40 + next() * 120;
        motif.push([radius * Math.cos(angle), radius * Math.sin(angle)]);
    }

    const entities: VisualEntity[] = [];
    const edges: VisualEdge[] = [];
    let step = 0;

    const snapshot = (description: string, line: number, extra: Record<string, MetaValue> = {}): VisualFrame => ({
        stepNumber: step++,
        entities: entities.map((entity) => ({ ...entity })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "point",
        meta: {
            order,
            wedgeDegrees: round3((wedge * 180) / Math.PI),
            motif: motif.map(([x, y]) => [round3(x), round3(y)]),
            pointCount: entities.length,
            ...extra,
        },
    });

    yield snapshot(`Order ${order}: one wedge spans ${round3((wedge * 180) / Math.PI)} degrees.`, 0);
    yield snapshot(`Grow a ${points}-point motif inside the wedge from seed ${seed}.`, 1);

    const addSector = (sector: number, mirror: boolean): void => {
        const rotation = Math.floor(sector / 2) * ((2 * Math.PI) / order);
        let previous: string | null = null;
        motif.forEach(([mx, my], index) => {
            const y = mirror ? -my : my;
            const x = mx * Math.cos(rotation) - y * Math.sin(rotation);
            const yy = mx * Math.sin(rotation) + y * Math.cos(rotation);
            const id = `p-${sector}-${index}`;
            entities.push({
                id,
                type: "node",
                label: "",
                value: [round3(x), round3(yy)],
                state: mirror ? "highlight" : "sorted",
                x: round3(x),
                y: round3(-yy),
                width: 4,
                height: 4,
                metadata: { sector, mirror, index, radius: round3(Math.hypot(x, yy)) },
            });
            if (previous) {
                edges.push({
                    id: `e-${sector}-${index}`,
                    sourceId: previous,
                    targetId: id,
                    label: "",
                    state: "path",
                    directed: false,
                });
            }
            previous = id;
        });
    };

    for (let i = 0; i < order; i += 1) {
        addSector(2 * i, false);
        yield snapshot(`Rotation ${i}: copy the motif by ${round3((360 * i) / order)} degrees.`, 2);
        addSector(2 * i + 1, true);
        yield snapshot(`Mirror ${i}: reflect the copy across the wedge boundary.`, 3);
    }

    yield snapshot("Draw all points and connect consecutive motif points in each sector.", 4);
    yield snapshot(
        `Done: ${entities.length} points in ${2 * order} sectors form a ${order}-fold kaleidoscope.`,
        5,
    );
}

const module: AlgorithmModule = {
    id: "kaleidoscope",
    name: "Kaleidoscope Symmetry",
    category: "geometry",
    complexity: { time: "O(n * m)", space: "O(n * m)" },
    defaultInput: { ...DEFAULT_TASK },
    visualType: "point",
    run,
    pseudocode: [
        "choose symmetry order n and a seeded motif inside one wedge",
        "a wedge spans the angle from 0 to π/n",
        "for each rotation i = 0 … n-1: rotate the motif by 2πi/n",
        "also rotate its mirror image across the wedge boundary",
        "draw the points and the segments between them",
        "done: the copies form an n-fold kaleidoscope",
    ],
    education: {
        intuition:
            "Two mirrors set at an angle of pi/n show n reflections, and each reflection is paired with a rotation, so a single shard appears 2n times. Generating that orbit directly is the same as simulating the mirrors: take one motif, rotate it around, and mirror every copy.",
        invariants: [
            "Every generated point has the radius of some motif point.",
            "Rotating the whole figure by 2pi/n leaves the point set unchanged.",
            "Reflecting the figure across the x-axis leaves the point set unchanged.",
            "Sector k is the motif rotated by pi*k/n, mirrored when k is odd.",
        ],
        correctness:
            "The dihedral group D_n is generated by one rotation r of order n and one reflection f with f r f = r^-1. Enumerating r_i(m) and r_i(f(m)) for every i visits each group element once, so the output is exactly the orbit of the motif. Because the orbit is closed under the generators, the figure is invariant under r and f, which is the defining symmetry of a kaleidoscope with mirror angle pi/n.",
        complexityRationale:
            "Each of the n rotations contributes one direct copy and one mirrored copy of m points, so there are 2nm nodes and 2n(m-1) edges. Building each frame copies the accumulated lists, giving O(n*m) time and space for the final frame.",
        uses: [
            "Generative art, wallpapers, and mandala design",
            "Teaching group actions and dihedral symmetry",
            "Shader and vector-graphics decoration",
            "Understanding mirror cabinets and optical instruments",
        ],
        references: [
            "D. Coxeter and W. Moser, Generators and Relations for Discrete Groups, Springer, 1980",
            "D. Brewster, A Treatise on the Kaleidoscope, Constable, 1819",
            "M. Field and M. Golubitsky, Symmetry in Chaos, Oxford University Press, 1992",
        ],
        workedExample:
            "With n = 6 the wedge is 30 degrees. A motif point at radius 100 and angle 10 degrees appears at 10, 70, 130, ... degrees from the six rotations, and at -10, 50, 110, ... degrees from the six mirrors, for 12 points on the same circle.",
    },
};

export default module;
