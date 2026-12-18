/**
 * poncelet-porism.ts - Poncelet porism for two circles
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A Poncelet polygon is inscribed in one circle and circumscribed about
 * another. Starting from a point P on the outer circle, draw a tangent to the
 * inner circle and let Q be the other intersection of that tangent with the
 * outer circle. Repeating this n times gives a polygon. Poncelet's porism says
 * that if it closes for one starting point, it closes for every starting point.
 *
 * For a triangle the two circles must satisfy Euler's relation
 * d^2 = R(R - 2r), where d is the distance between the centers. The default
 * radii meet it exactly.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(starts * sides)
 *   Space: O(starts * sides)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The tangent point on the inner circle is YELLOW (comparing).
 *   - Polygon sides are PURPLE (path); the closing side turns GREEN (sorted).
 *   - Later starting points reuse other colors to show the poristic family.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every vertex stays on the outer circle.
 *   - Every side is tangent to the inner circle.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

function clampNumber(value: number, lo: number, hi: number, fallback: number): number {
    if (!Number.isFinite(value)) {
        return fallback;
    }
    return Math.min(hi, Math.max(lo, value));
}

function rotate(vector: Pt, angle: number): Pt {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    return [c * vector[0] - s * vector[1], s * vector[0] + c * vector[1]];
}

function trace(startAngle: number, sides: number, outer: number, inner: number, center: Pt): Pt[] {
    const vertices: Pt[] = [[outer * Math.cos(startAngle), outer * Math.sin(startAngle)]];
    let current = vertices[0] as Pt;
    for (let step = 0; step < sides; step += 1) {
        const v: Pt = [current[0] - center[0], current[1] - center[1]];
        const length = Math.hypot(v[0], v[1]);
        const delta = Math.asin(Math.min(1, inner / Math.max(length, 1e-12)));
        const direction = rotate([v[0] / length, v[1] / length], delta);
        const dot = current[0] * direction[0] + current[1] * direction[1];
        const next: Pt = [current[0] - 2 * dot * direction[0], current[1] - 2 * dot * direction[1]];
        vertices.push(next);
        current = next;
    }
    return vertices;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            outerRadius?: number;
            innerRadius?: number;
            sides?: number;
            starts?: number;
        } | null) ?? {};
    const outer = clampNumber(Number(task.outerRadius), 2, 10, 5);
    const inner = clampNumber(Number(task.innerRadius), 0.2, outer - 0.5, Math.min(2, outer - 1));
    const sides = Math.round(clampNumber(Number(task.sides), 3, 8, 3));
    const starts = Math.round(clampNumber(Number(task.starts), 1, 3, 2));
    const center: Pt = [Math.sqrt(Math.max(0, outer * (outer - 2 * inner))), 0];

    const scale = 50;
    const nodes: VisualEntity[] = [];
    const edges: VisualEdge[] = [];
    let step = 0;

    const circleOf = (
        id: string,
        label: string,
        at: Pt,
        radius: number,
        state: EntityState,
    ): VisualEntity => ({
        id,
        type: "node",
        label,
        value: radius,
        state,
        x: at[0] * scale,
        y: -at[1] * scale,
        width: 2 * radius * scale,
        height: 2 * radius * scale,
        metadata: {
            cx: Number(at[0].toFixed(6)),
            cy: Number(at[1].toFixed(6)),
            radius: Number(radius.toFixed(6)),
        },
    });
    const pointOf = (
        id: string,
        label: string,
        at: Pt,
        state: EntityState,
        extra: Record<string, number | string> = {},
    ): VisualEntity => ({
        id,
        type: "node",
        label,
        value: at,
        state,
        x: at[0] * scale,
        y: -at[1] * scale,
        width: 0,
        height: 0,
        metadata: { px: Number(at[0].toFixed(9)), py: Number(at[1].toFixed(9)), ...extra },
    });
    const edgeOf = (
        id: string,
        source: string,
        target: string,
        state: EntityState,
        label = "",
    ): VisualEdge => ({
        id,
        sourceId: source,
        targetId: target,
        label,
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

    nodes.push(circleOf("outer", "R", [0, 0], outer, "idle"));
    nodes.push(circleOf("inner", "r", center, inner, "idle"));
    yield snapshot(0, `Outer circle R = ${outer} and inner circle r = ${inner}.`, { outer, inner });

    edges.push(edgeOf("center-distance", "outer", "inner", "active", center[0].toFixed(4)));
    const eulerGap = Math.abs(center[0] * center[0] - outer * (outer - 2 * inner));
    yield snapshot(
        1,
        `Center distance d = ${center[0].toFixed(4)}; d^2 = ${(center[0] * center[0]).toFixed(4)} and R(R - 2r) = ${(outer * (outer - 2 * inner)).toFixed(4)} (gap ${eulerGap.toFixed(6)}).`,
        { d: Number(center[0].toFixed(6)), eulerGap: Number(eulerGap.toFixed(9)) },
    );

    const palette: EntityState[] = ["path", "highlight", "active"];
    for (let startIndex = 0; startIndex < starts; startIndex += 1) {
        const startAngle = 0.4 + startIndex * 1.2;
        const vertices = trace(startAngle, sides, outer, inner, center);
        const color = palette[startIndex % palette.length] as EntityState;

        if (startIndex === 0) {
            nodes.push(
                pointOf("v-0-0", "P0", vertices[0] as Pt, "comparing", { start: 0, index: 0 }),
            );
            yield snapshot(
                2,
                `Start at P0 on the outer circle at angle ${startAngle.toFixed(3)}.`,
                {
                    start: 0,
                    x: Number((vertices[0] as Pt)[0].toFixed(6)),
                    y: Number((vertices[0] as Pt)[1].toFixed(6)),
                },
            );

            for (let index = 0; index < sides; index += 1) {
                const from = vertices[index] as Pt;
                const to = vertices[index + 1] as Pt;
                const v: Pt = [from[0] - center[0], from[1] - center[1]];
                const length = Math.hypot(v[0], v[1]);
                const direction = rotate(
                    [v[0] / length, v[1] / length],
                    Math.asin(Math.min(1, inner / length)),
                );
                const along =
                    (center[0] - from[0]) * direction[0] + (center[1] - from[1]) * direction[1];
                const tangentPoint: Pt = [
                    from[0] + along * direction[0],
                    from[1] + along * direction[1],
                ];
                nodes.push(
                    pointOf(`t-0-${index}`, `T${index}`, tangentPoint, "comparing", {
                        start: 0,
                        index,
                    }),
                );
                edges.push(
                    edgeOf(`tangent-0-${index}`, `v-0-${index}`, `t-0-${index}`, "comparing"),
                );
                yield snapshot(
                    3,
                    `Step ${index}: draw the tangent from P${index} to the inner circle at T${index}.`,
                    {
                        start: 0,
                        index,
                    },
                );

                nodes.push(
                    pointOf(`v-0-${index + 1}`, `P${index + 1}`, to, "path", {
                        start: 0,
                        index: index + 1,
                    }),
                );
                edges.push(edgeOf(`side-0-${index}`, `v-0-${index}`, `v-0-${index + 1}`, "path"));
                yield snapshot(4, `The tangent meets the outer circle again at P${index + 1}.`, {
                    start: 0,
                    index,
                    x: Number(to[0].toFixed(6)),
                    y: Number(to[1].toFixed(6)),
                });
            }

            const first = vertices[0] as Pt;
            const last = vertices[sides] as Pt;
            const closure = Math.hypot(last[0] - first[0], last[1] - first[1]);
            edges.push(edgeOf("closing-0", `v-0-${sides}`, "v-0-0", "sorted"));
            yield snapshot(
                5,
                `After ${sides} steps the gap back to P0 is ${closure.toExponential(3)}.`,
                {
                    closure: Number(closure.toExponential(6)),
                },
            );
            continue;
        }

        const prefix = `v-${startIndex}`;
        const startNode = pointOf(`${prefix}-0`, `S${startIndex}`, vertices[0] as Pt, "highlight", {
            start: startIndex,
            index: 0,
        });
        nodes.push(startNode);
        for (let index = 0; index < sides; index += 1) {
            const to = vertices[index + 1] as Pt;
            nodes.push(
                pointOf(`${prefix}-${index + 1}`, `Q${index + 1}`, to, color, {
                    start: startIndex,
                    index: index + 1,
                }),
            );
            edges.push(
                edgeOf(
                    `side-${startIndex}-${index}`,
                    `${prefix}-${index}`,
                    `${prefix}-${index + 1}`,
                    color,
                ),
            );
        }
        const closure = Math.hypot(
            (vertices[sides] as Pt)[0] - (vertices[0] as Pt)[0],
            (vertices[sides] as Pt)[1] - (vertices[0] as Pt)[1],
        );
        yield snapshot(
            6,
            `Start ${startIndex} elsewhere: it also closes, with gap ${closure.toExponential(3)}.`,
            {
                start: startIndex,
                closure: Number(closure.toExponential(6)),
            },
        );
    }

    yield snapshot(
        7,
        `Done: every starting point on the outer circle generates a closing polygon, the Poncelet porism.`,
        {
            sides,
            starts,
        },
    );
}

const module: AlgorithmModule = {
    id: "poncelet-porism",
    name: "Poncelet Porism",
    category: "geometry",
    complexity: { time: "O(starts\u00b7sides)", space: "O(starts\u00b7sides)" },
    defaultInput: { outerRadius: 5, innerRadius: 2, sides: 3, starts: 2 },
    visualType: "point",
    run,
    pseudocode: [
        "set up the outer circle (O, R) and the inner circle (I, r)",
        "choose d so that d^2 = R(R - 2r): a triangle porism",
        "start at any point P on the outer circle",
        "draw the tangent from P to the inner circle",
        "let Q be the other intersection of that tangent with the outer circle",
        "repeat n times; the polygon closes at P",
        "start elsewhere: it closes again (Poncelet porism)",
        "done: closure is independent of the starting point",
    ],
    education: {
        intuition:
            "Slide a point around the outer circle while always turning onto a tangent of the inner circle. You might expect the polygon to close only for special starting points, but for two circles it either closes for all of them or for none. The construction is like a perfectly tuned billiard: the same orbit length appears from every launch angle.",
        invariants: [
            "Every vertex lies on the outer circle.",
            "Every side is tangent to the inner circle.",
            "After n steps the map returns to the start whenever the porism holds.",
        ],
        correctness:
            "The tangent step defines a continuous map T of the outer circle to itself. In a suitable elliptic coordinate the map is a translation by a fixed amount, so its n-th iterate is the identity exactly when n times that amount is a full period. If one starting point closes, the translation amount is a period, and every starting point closes. For a triangle the existence is equivalent to Euler's relation d^2 = R(R-2r), which the default radii satisfy.",
        complexityRationale:
            "Each polygon needs n tangent steps, each a constant amount of arithmetic, for each of the starts. Storing every vertex gives O(starts*sides) space.",
        uses: [
            "Poristic triangles and the Euler triangle formula",
            "Elliptic billiards and integrable dynamical systems",
            "A gateway to the general Poncelet closure theorem for conics",
        ],
        references: [
            "Poncelet, Traite des proprietes projectives des figures (1822)",
            "Flatto, Poncelet's Theorem, American Mathematical Society (2009)",
            "Bos, Kers, Oort, and Raven, 'Poncelet's closure theorem', Expositiones Mathematicae (1987)",
        ],
        workedExample:
            "With R = 5 and r = 2, Euler's relation gives d^2 = 5(5-4) = 5, so d = 2.236. Starting at (5, 0) and taking three tangent steps returns to (5, 0); starting at any other angle also returns after three steps.",
    },
};

export default module;
