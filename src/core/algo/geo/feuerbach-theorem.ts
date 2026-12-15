/**
 * feuerbach-theorem.ts - Feuerbach's Theorem
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Builds the incircle, the three excircles, and the nine-point circle of a
 * triangle. The nine-point circle is internally tangent to the incircle and
 * externally tangent to every excircle, so the distance between centers must
 * equal the sum or difference of the radii.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1)
 *   Space: O(1)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Triangle vertices, centers, and tangency points are nodes.
 *   - Triangle sides and center-to-center segments are edges.
 *   - The object being checked is YELLOW (comparing); a confirmed tangency is
 *     BLUE (path) and the finished configuration is GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];

const A: Point = [0, 0];
const B: Point = [6, 0];
const C: Point = [2, 4];

function sub(a: Point, b: Point): Point {
    return [a[0] - b[0], a[1] - b[1]];
}

function add(a: Point, b: Point): Point {
    return [a[0] + b[0], a[1] + b[1]];
}

function scale(a: Point, factor: number): Point {
    return [a[0] * factor, a[1] * factor];
}

function length(a: Point): number {
    return Math.hypot(a[0], a[1]);
}

function cross(a: Point, b: Point): number {
    return a[0] * b[1] - a[1] * b[0];
}

function circumcenter(a: Point, b: Point, c: Point): Point {
    const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
    if (Math.abs(d) < 1e-12) return scale(add(a, b), 0.5);
    const a2 = a[0] ** 2 + a[1] ** 2;
    const b2 = b[0] ** 2 + b[1] ** 2;
    const c2 = c[0] ** 2 + c[1] ** 2;
    return [
        (a2 * (b[1] - c[1]) + b2 * (c[1] - a[1]) + c2 * (a[1] - b[1])) / d,
        (a2 * (c[0] - b[0]) + b2 * (a[0] - c[0]) + c2 * (b[0] - a[0])) / d,
    ];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { triangle?: Point[] } | null) ?? {};
    const vertices =
        Array.isArray(task.triangle) && task.triangle.length === 3
            ? (task.triangle.map((point) => [Number(point[0]) || 0, Number(point[1]) || 0] as Point) as [
                  Point,
                  Point,
                  Point,
              ])
            : ([A, B, C] as [Point, Point, Point]);
    const [va, vb, vc] = vertices;
    let step = 0;

    const sideA = length(sub(vb, vc));
    const sideB = length(sub(vc, va));
    const sideC = length(sub(va, vb));
    const perimeter = sideA + sideB + sideC;
    const semiperimeter = perimeter / 2;
    const area = Math.max(1e-9, Math.abs(cross(sub(vb, va), sub(vc, va))) / 2);

    const inradius = area / semiperimeter;
    const incenter = scale(
        add(add(scale(va, sideA), scale(vb, sideB)), scale(vc, sideC)),
        1 / perimeter,
    );

    const circumcenterPoint = circumcenter(va, vb, vc);
    const circumradius = (sideA * sideB * sideC) / (4 * area);
    const orthocenter = sub(
        add(add(va, vb), vc),
        scale(circumcenterPoint, 2),
    );
    const ninePointCenter = scale(add(circumcenterPoint, orthocenter), 0.5);
    const ninePointRadius = circumradius / 2;

    const excenters: Point[] = [];
    const exradii: number[] = [];
    const opposite = [sideA, sideB, sideC];
    const signs: Array<[number, number, number]> = [
        [-1, 1, 1],
        [1, -1, 1],
        [1, 1, -1],
    ];
    for (let i = 0; i < 3; i += 1) {
        const [sa, sb, sc] = signs[i] as [number, number, number];
        const denominator = sa * sideA + sb * sideB + sc * sideC;
        const safe = Math.abs(denominator) < 1e-9 ? 1e-9 : denominator;
        const excenter = scale(
            add(
                add(scale(va, sa * sideA), scale(vb, sb * sideB)),
                scale(vc, sc * sideC),
            ),
            1 / safe,
        );
        excenters.push(excenter);
        exradii.push(area / Math.max(1e-9, semiperimeter - (opposite[i] as number)));
    }

    const toward = (from: Point, to: Point, radius: number): Point => {
        const delta = sub(to, from);
        const span = length(delta);
        return span < 1e-12 ? from : add(from, scale(delta, radius / span));
    };

    const incircleTouch = toward(ninePointCenter, incenter, ninePointRadius);
    const excircleTouch = excenters.map((center) =>
        toward(ninePointCenter, center, ninePointRadius),
    );

    const definitions: Array<{ id: string; point: Point; label: string }> = [
        { id: "v-A", point: va, label: "A" },
        { id: "v-B", point: vb, label: "B" },
        { id: "v-C", point: vc, label: "C" },
        { id: "incenter", point: incenter, label: "I" },
        { id: "circumcenter", point: circumcenterPoint, label: "O" },
        { id: "orthocenter", point: orthocenter, label: "H" },
        { id: "nine-point", point: ninePointCenter, label: "N" },
        { id: "excenter-a", point: excenters[0] as Point, label: "Ia" },
        { id: "excenter-b", point: excenters[1] as Point, label: "Ib" },
        { id: "excenter-c", point: excenters[2] as Point, label: "Ic" },
        { id: "touch-in", point: incircleTouch, label: "T" },
        { id: "touch-a", point: excircleTouch[0] as Point, label: "Ta" },
        { id: "touch-b", point: excircleTouch[1] as Point, label: "Tb" },
        { id: "touch-c", point: excircleTouch[2] as Point, label: "Tc" },
    ];

    const entity = (id: string, state: EntityState): VisualEntity => {
        const definition = definitions.find((entry) => entry.id === id) as {
            id: string;
            point: Point;
            label: string;
        };
        return {
            id: definition.id,
            type: "node" as const,
            label: definition.label,
            value: definition.point,
            state,
            x: definition.point[0] * 60,
            y: -definition.point[1] * 60,
            width: 0,
            height: 0,
            metadata: { x: definition.point[0], y: definition.point[1] },
        };
    };

    const edge = (
        id: string,
        sourceId: string,
        targetId: string,
        label: string,
        state: EntityState,
    ): VisualEdge => ({ id, sourceId, targetId, label, state, directed: false });

    const frame = (
        line: number,
        description: string,
        states: Map<string, EntityState> = new Map(),
        edges: VisualEdge[] = [],
        meta: Record<string, number | string | string[] | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: definitions.map((entry) =>
            entity(entry.id, states.get(entry.id) ?? "unvisited"),
        ),
        edges,
        description,
        codeLineNumber: line,
        layout: "point",
        meta,
    });

    const triangleEdges = (state: EntityState): VisualEdge[] => [
        edge("side-ab", "v-A", "v-B", sideC.toFixed(3), state),
        edge("side-bc", "v-B", "v-C", sideA.toFixed(3), state),
        edge("side-ca", "v-C", "v-A", sideB.toFixed(3), state),
    ];

    yield frame(
        0,
        `Triangle with vertices A, B, and C.`,
        new Map([
            ["v-A", "active"],
            ["v-B", "active"],
            ["v-C", "active"],
        ]),
        triangleEdges("idle"),
    );

    yield frame(
        1,
        `Sides a = ${sideA.toFixed(3)}, b = ${sideB.toFixed(3)}, c = ${sideC.toFixed(3)}; semiperimeter s = ${semiperimeter.toFixed(3)}.`,
        new Map([
            ["v-A", "comparing"],
            ["v-B", "comparing"],
            ["v-C", "comparing"],
        ]),
        triangleEdges("comparing"),
        { semiperimeter, area },
    );

    yield frame(
        2,
        `Incenter I with inradius r = ${inradius.toFixed(3)}.`,
        new Map([
            ["incenter", "highlight"],
            ["v-A", "idle"],
            ["v-B", "idle"],
            ["v-C", "idle"],
        ]),
        [
            ...triangleEdges("idle"),
            edge("r-in-a", "incenter", "v-A", "", "highlight"),
            edge("r-in-b", "incenter", "v-B", "", "highlight"),
            edge("r-in-c", "incenter", "v-C", "", "highlight"),
        ],
        { inradius },
    );

    yield frame(
        3,
        `Circumcenter O, orthocenter H, and nine-point center N with radius R/2 = ${ninePointRadius.toFixed(3)}.`,
        new Map([
            ["circumcenter", "highlight"],
            ["orthocenter", "highlight"],
            ["nine-point", "highlight"],
        ]),
        [
            ...triangleEdges("idle"),
            edge("nine-o", "nine-point", "circumcenter", "", "idle"),
            edge("nine-h", "nine-point", "orthocenter", "", "idle"),
        ],
        { circumradius, ninePointRadius },
    );

    const internalDistance = length(sub(ninePointCenter, incenter));
    const internalExpected = ninePointRadius - inradius;
    yield frame(
        4,
        `|N − I| = ${internalDistance.toFixed(6)} and R/2 − r = ${internalExpected.toFixed(6)}: ${Math.abs(internalDistance - internalExpected) < 1e-6 ? "internal tangency" : "mismatch"}.`,
        new Map([
            ["nine-point", "comparing"],
            ["incenter", "comparing"],
        ]),
        [
            ...triangleEdges("idle"),
            edge("nine-in", "nine-point", "incenter", internalDistance.toFixed(4), "comparing"),
        ],
        { distance: internalDistance, expected: internalExpected, inradius, ninePointRadius },
    );

    for (let i = 0; i < 3; i += 1) {
        const excenterId = `excenter-${["a", "b", "c"][i] as string}`;
        const distance = length(sub(ninePointCenter, excenters[i] as Point));
        const expected = ninePointRadius + (exradii[i] as number);
        yield frame(
            5,
            `Excircle ${i + 1}: |N − I| = ${distance.toFixed(6)} and R/2 + r = ${expected.toFixed(6)}: ${Math.abs(distance - expected) < 1e-6 ? "external tangency" : "mismatch"}.`,
            new Map([
                ["nine-point", "comparing"],
                [excenterId, "comparing"],
            ]),
            [
                ...triangleEdges("idle"),
                edge(`nine-ex-${i}`, "nine-point", excenterId, distance.toFixed(4), "comparing"),
            ],
            { excenter: i, distance, expected, exradius: exradii[i] as number },
        );
    }

    yield frame(
        6,
        `Mark the four tangency points on the nine-point circle.`,
        new Map([
            ["touch-in", "path"],
            ["touch-a", "path"],
            ["touch-b", "path"],
            ["touch-c", "path"],
        ]),
        [
            ...triangleEdges("idle"),
            edge("t-in", "nine-point", "touch-in", "", "path"),
            edge("t-a", "nine-point", "touch-a", "", "path"),
            edge("t-b", "nine-point", "touch-b", "", "path"),
            edge("t-c", "nine-point", "touch-c", "", "path"),
        ],
        { ninePointRadius },
    );

    yield frame(
        7,
        `Done: the nine-point circle touches the incircle and all three excircles.`,
        new Map(definitions.map((entry) => [entry.id, "sorted" as EntityState])),
        [
            ...triangleEdges("sorted"),
            edge("nine-in", "nine-point", "incenter", "", "sorted"),
            edge("nine-ex-0", "nine-point", "excenter-a", "", "sorted"),
            edge("nine-ex-1", "nine-point", "excenter-b", "", "sorted"),
            edge("nine-ex-2", "nine-point", "excenter-c", "", "sorted"),
        ],
        { inradius, ninePointRadius },
    );
}

const module: AlgorithmModule = {
    id: "feuerbach-theorem",
    name: "Feuerbach Theorem",
    category: "geometry",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: { triangle: [A, B, C] },
    visualType: "point",
    run,
    pseudocode: [
        "read the triangle vertices A, B, C",
        "compute the side lengths a, b, c and the semiperimeter s",
        "find the incenter I and the inradius r",
        "find the circumcenter O, the orthocenter H, and the nine-point center N with radius R/2",
        "check |N − I| = R/2 − r for internal tangency",
        "for each excenter Ix check |N − Ix| = R/2 + rx",
        "mark the four tangency points on the nine-point circle",
        "done: the nine-point circle touches the incircle and all three excircles",
    ],
    education: {
        intuition:
            "The nine-point circle passes through the three side midpoints, the three altitude feet, and the three midpoints from the orthocenter to the vertices. Feuerbach observed that this same circle just touches the incircle from the inside and each excircle from the outside, which turns a triangle into a configuration of four mutually tangent circles.",
        invariants: [
            "The nine-point radius is half the circumradius.",
            "The distance from the nine-point center to the incenter equals R/2 − r.",
            "The distance from the nine-point center to an excenter equals R/2 + rx.",
        ],
        correctness:
            "Euler's relation gives |OI|² = R² − 2Rr, and the nine-point center lies at the midpoint of O and H. Substituting the vector identity H = A + B + C − 2O and expanding the side-length relations yields |NI| = R/2 − r exactly, which is the condition for internal tangency. The same expansion with an excenter, whose distance from O satisfies |OIx|² = R² + 2Rrx, gives |NIx| = R/2 + rx, the condition for external tangency. Since the distances equal the sum or difference of the radii, the circles touch at exactly one point.",
        complexityRationale:
            "Every quantity is a closed-form expression in the three vertex coordinates: side lengths, area, centers, and radii. Only a fixed number of arithmetic operations is performed, so time and space are constant.",
        uses: [
            "Classical triangle geometry and circle tangency problems",
            "Computing incircle and excircle contacts for offset curves",
            "A benchmark configuration for exact geometric predicates",
        ],
        references: [
            "Feuerbach, Eigenschaften einiger merkwürdigen Punkte des geradlinigen Dreiecks, 1822",
            "Coxeter and Greitzer, Geometry Revisited, Mathematical Association of America",
            "Hartshorne, Geometry: Euclid and Beyond, Springer",
        ],
        workedExample:
            "For the right triangle with legs 4 and 3 the sides are 3, 4, 5, the semiperimeter is 6, the area is 6, and the inradius is 1. The circumradius is 2.5, so the nine-point radius is 1.25. The incenter is (1,1) and the nine-point center is (1,0.75), whose distance is 0.25, exactly 1.25 − 1.",
    },
};

export default module;
