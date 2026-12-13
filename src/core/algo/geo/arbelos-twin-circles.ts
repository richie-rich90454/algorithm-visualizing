/**
 * arbelos-twin-circles.ts – Archimedes' Twin Circles in an Arbelos
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An arbelos is the region between a large semicircle on diameter AC and two
 * smaller semicircles on AB and BC, where B lies between A and C. Archimedes'
 * twin circles are the two circles that fit in the region, each tangent to the
 * large arc, one small arc, and the perpendicular to AC at B.
 *
 * With a = AB/2 and b = BC/2:
 *
 *   large radius R = a + b
 *   twin radius  r = a*b / (a + b)
 *
 * The left twin has center (2a - r, 2*sqrt(a*r)) and the right twin has center
 * (2a + r, 2*sqrt(b*r)). Both are tangent to the vertical line at B, to the
 * large arc from the inside, and to their small arc from the outside.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) – closed-form positions
 *   Space: O(1)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The base line and the three semicircular arcs are the arbelos outline.
 *   - The perpendicular at B is BLUE (active).
 *   - The twin circles are GREEN (sorted) once placed.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The twins are congruent for every choice of a and b.
 *   - As a or b tends to zero the twin radius tends to zero.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

/**
 * The arbelos generator.
 *
 * @param input `{ leftRadius, rightRadius }` – the two inner semicircle radii.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { leftRadius?: number; rightRadius?: number } | null) ?? {};
    const a = Math.min(Math.max(task.leftRadius ?? 2, 0.5), 4);
    const b = Math.min(Math.max(task.rightRadius ?? 1, 0.5), 4);
    const R = a + b;
    const r = (a * b) / (a + b);
    const scalePx = 55;

    const A: Pt = [0, 0];
    const B: Pt = [2 * a, 0];
    const C: Pt = [2 * a + 2 * b, 0];
    const bigCenter: Pt = [a + b, 0];
    const leftCenter: Pt = [a, 0];
    const rightCenter: Pt = [2 * a + b, 0];
    const twinLeft: Pt = [2 * a - r, 2 * Math.sqrt(a * r)];
    const twinRight: Pt = [2 * a + r, 2 * Math.sqrt(b * r)];

    const nodes: VisualEntity[] = [];
    const edges: VisualEdge[] = [];
    let step = 0;

    const nodeOf = (id: string, label: string, point: Pt, state: EntityState): VisualEntity => ({
        id,
        type: "node" as const,
        label,
        value: point,
        state,
        x: point[0] * scalePx,
        y: -point[1] * scalePx,
        width: 0,
        height: 0,
        metadata: { px: Number(point[0].toFixed(6)), py: Number(point[1].toFixed(6)) },
    });
    const edgeOf = (
        id: string,
        source: string,
        target: string,
        state: EntityState,
    ): VisualEdge => ({
        id,
        sourceId: source,
        targetId: target,
        label: "",
        state,
        directed: false,
    });
    const snapshot = (
        line: number,
        description: string,
        meta: Record<string, number | string | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "point",
        meta,
    });

    nodes.push(nodeOf("v-A", "A", A, "idle"));
    nodes.push(nodeOf("v-B", "B", B, "idle"));
    nodes.push(nodeOf("v-C", "C", C, "idle"));
    edges.push(edgeOf("e-base", "v-A", "v-C", "idle"));
    yield snapshot(
        0,
        `Arbelos with inner radii a = ${a} and b = ${b}; A, B, C satisfy AB = 2a and BC = 2b.`,
        {
            a,
            b,
        },
    );

    const addArc = (prefix: string, center: Pt, radius: number, line: number): VisualFrame => {
        const segments = 16;
        for (let index = 0; index <= segments; index += 1) {
            const angle = (Math.PI * index) / segments;
            const point: Pt = [
                center[0] + radius * Math.cos(angle),
                center[1] + radius * Math.sin(angle),
            ];
            nodes.push(nodeOf(`${prefix}-${index}`, "", point, "visited"));
            if (index > 0) {
                edges.push(
                    edgeOf(
                        `${prefix}-e-${index}`,
                        `${prefix}-${index - 1}`,
                        `${prefix}-${index}`,
                        "idle",
                    ),
                );
            }
        }
        return snapshot(
            line,
            `Semicircle ${prefix} centered at (${center[0]}, ${center[1]}) with radius ${radius}.`,
            {
                radius,
            },
        );
    };

    yield addArc("big", bigCenter, R, 1);
    yield addArc("left", leftCenter, a, 2);
    yield addArc("right", rightCenter, b, 2);

    nodes.push(nodeOf("perp-top", "", [B[0], R + 0.4], "active"));
    edges.push(edgeOf("e-perp", "v-B", "perp-top", "active"));
    yield snapshot(3, `Perpendicular to the base at B = (${B[0]}, 0).`, { at: B[0] });

    const addTwin = (id: string, label: string, center: Pt, line: number): VisualFrame => {
        nodes.push({
            ...nodeOf(id, label, center, "sorted"),
            width: 2 * r * scalePx,
            height: 2 * r * scalePx,
            metadata: {
                cx: Number(center[0].toFixed(6)),
                cy: Number(center[1].toFixed(6)),
                radius: Number(r.toFixed(6)),
            },
        });
        return snapshot(
            line,
            `Twin ${label} at (${center[0].toFixed(3)}, ${center[1].toFixed(3)}) with radius ${r.toFixed(4)}.`,
            {
                center: label,
            },
        );
    };

    yield addTwin("twin-L", "L", twinLeft, 4);
    yield addTwin("twin-R", "R", twinRight, 5);

    yield snapshot(
        6,
        `Done: both twins have radius a*b/(a+b) = ${r.toFixed(4)}, so they are congruent.`,
        {
            radius: Number(r.toFixed(6)),
            left: Number(r.toFixed(6)),
            right: Number(r.toFixed(6)),
        },
    );
}

/** The arbelos twin circles module, registered with the engine. */
const module: AlgorithmModule = {
    id: "arbelos-twin-circles",
    name: "Arbelos Twin Circles",
    category: "geometry",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: { leftRadius: 2, rightRadius: 1 },
    visualType: "point",
    run,
    pseudocode: [
        "given the two inner radii a and b, place A, B, C on a line with AB = 2a and BC = 2b",
        "draw the large semicircle on diameter AC with radius a + b",
        "draw the left semicircle on AB and the right semicircle on BC",
        "draw the perpendicular to the base at B",
        "the left twin circle is tangent to the large arc, the left arc, and that perpendicular",
        "the right twin circle is tangent to the large arc, the right arc, and that perpendicular",
        "both twins have radius a*b/(a+b): the two are congruent",
    ],
    education: {
        intuition:
            "The arbelos looks like a curved wedge, yet the two circles squeezed into it are always the same size. Each twin is pinned by three tangencies, and the algebra of the two small radii collapses to the symmetric expression ab/(a+b), which is unchanged when a and b are swapped.",
        invariants: [
            "The large radius equals the sum of the two small radii.",
            "Each twin has center at distance r from the perpendicular at B.",
            "Each twin touches the large circle internally and its small circle externally.",
        ],
        correctness:
            "For the left twin at (2a - r, y), tangency to the left circle gives (a - r)^2 + y^2 = (a + r)^2, so y^2 = 4ar. Tangency to the large circle gives (b - a + r)^2 + y^2 = (a + b - r)^2. Subtracting the two relations leaves 4(a + b)r = 4ab, hence r = ab/(a+b). The same argument with a and b exchanged gives the right twin, so both radii agree.",
        complexityRationale:
            "Every quantity is a closed-form expression in a and b, so the algorithm does constant arithmetic work and constant storage. Drawing an arc samples a fixed number of points.",
        uses: [
            "Classical geometry and the history of Archimedes' work",
            "Teaching tangency conditions and circle inversion",
            "Gasket and packing constructions built from arbelos chains",
        ],
        references: [
            "Archimedes, Book of Lemmas, Proposition 5",
            "Sondow, 'The parbelos, a parabolic analog of the arbelos', American Mathematical Monthly (2013)",
            "Weisstein, MathWorld entries on the arbelos and Archimedes' twin circles",
        ],
        workedExample:
            "With a = 2 and b = 1 the twin radius is 2/3. The left twin sits at (3.333, 2.309): it is 2/3 from the line x = 4, 8/3 from the left small center, and 7/3 from the large center. The right twin at (4.667, 1.633) is 2/3 from the line, 5/3 from the right small center, and 7/3 from the large center.",
    },
};

export default module;
