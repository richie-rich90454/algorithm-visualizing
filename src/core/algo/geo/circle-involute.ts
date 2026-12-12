/**
 * circle-involute.ts – Involute of a circle
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Imagine a taut string unwinding from a circle of radius r. The free end
 * traces the involute. At unwinding angle t the tangency point is
 *
 *   c(t) = (r cos t, r sin t)
 *
 * and the free end sits r·t further along the tangent:
 *
 *   p(t) = c(t) + r t (sin t, -cos t).
 *
 * The tangent segment has length r·t, so the arc length of the involute from
 * 0 to t is the integral of r·s, namely ½ r t².
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps)
 *   Space: O(steps)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The base circle is a closed polyline of nodes.
 *   - The unwound string is one edge from the tangency point to the free end.
 *   - The involute so far is the chain of free-end positions.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The string is always tangent to the circle: (p - c) · c = 0.
 *   - |p - c| = r t and the involute arc length is ½ r t².
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

const CIRCLE_SEGMENTS = 48;

/** The involute generator. Input: `{ radius, steps }`. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { radius?: number; steps?: number } | null) ?? {};
    const radius = Math.max(0.01, task.radius ?? 1);
    const steps = Math.max(2, Math.min(200, Math.floor(task.steps ?? 28)));
    const tMax = 2 * Math.PI;
    const scale = 60;

    const entities: VisualEntity[] = [];
    for (let i = 0; i < CIRCLE_SEGMENTS; i += 1) {
        const angle = (2 * Math.PI * i) / CIRCLE_SEGMENTS;
        entities.push({
            id: `c-${i}`,
            type: "node",
            label: "",
            value: [radius * Math.cos(angle), radius * Math.sin(angle)],
            state: "idle",
            x: radius * Math.cos(angle) * scale,
            y: -radius * Math.sin(angle) * scale,
            width: 0,
            height: 0,
            metadata: { index: i, angle },
        });
    }
    const tangentNode: VisualEntity = {
        id: "tangent",
        type: "node",
        label: "c",
        value: [radius, 0],
        state: "active",
        x: radius * scale,
        y: 0,
        width: 0,
        height: 0,
        metadata: { t: 0 },
    };
    const freeNode: VisualEntity = {
        id: "free",
        type: "node",
        label: "p",
        value: [radius, 0],
        state: "active",
        x: radius * scale,
        y: 0,
        width: 0,
        height: 0,
        metadata: { t: 0 },
    };
    entities.push(tangentNode, freeNode);

    const circleEdges: VisualEdge[] = [];
    for (let i = 0; i < CIRCLE_SEGMENTS; i += 1) {
        circleEdges.push({
            id: `circle-${i}`,
            sourceId: `c-${i}`,
            targetId: `c-${(i + 1) % CIRCLE_SEGMENTS}`,
            label: "",
            state: "idle",
            directed: false,
        });
    }
    const stringEdge: VisualEdge = {
        id: "string",
        sourceId: "tangent",
        targetId: "free",
        label: "r·t",
        state: "highlight",
        directed: false,
    };
    const involuteEdges: VisualEdge[] = [];
    let previousInvoluteId: string | null = null;
    let step = 0;

    const snapshot = (description: string, codeLineNumber: number, meta: Record<string, number | number[]>) => ({
        stepNumber: step,
        entities: entities.map((entity) => ({ ...entity })),
        edges: [
            ...circleEdges.map((edge) => ({ ...edge })),
            ...involuteEdges.map((edge) => ({ ...edge })),
            { ...stringEdge },
        ],
        description,
        codeLineNumber,
        layout: "point" as const,
        meta,
    });

    yield snapshot(
        `Base circle of radius ${radius}; the string starts fully wound at t = 0.`,
        0,
        { radius, t: 0 },
    );
    step += 1;

    const involutePoints: Array<[number, number]> = [];
    for (let i = 0; i <= steps; i += 1) {
        const t = (tMax * i) / steps;
        const cx = radius * Math.cos(t);
        const cy = radius * Math.sin(t);
        const px = cx + radius * t * Math.sin(t);
        const py = cy - radius * t * Math.cos(t);

        tangentNode.value = [cx, cy];
        tangentNode.x = cx * scale;
        tangentNode.y = -cy * scale;
        tangentNode.metadata = { t, x: cx, y: cy };
        freeNode.value = [px, py];
        freeNode.x = px * scale;
        freeNode.y = -py * scale;
        freeNode.metadata = { t, x: px, y: py, arcLength: 0.5 * radius * t * t };

        if (i > 0) {
            const involuteId = `inv-${i}`;
            entities.push({
                id: involuteId,
                type: "node",
                label: "",
                value: [px, py],
                state: "sorted",
                x: px * scale,
                y: -py * scale,
                width: 0,
                height: 0,
                metadata: { t, x: px, y: py, arcLength: 0.5 * radius * t * t },
            });
            if (previousInvoluteId) {
                involuteEdges.push({
                    id: `inv-edge-${i}`,
                    sourceId: previousInvoluteId,
                    targetId: involuteId,
                    label: "",
                    state: "path",
                    directed: false,
                });
            }
            previousInvoluteId = involuteId;
            involutePoints.push([px, py]);
        }

        if (i === 0) {
            yield snapshot(
                `t = 0: the tangency point c = (r cos t, r sin t) is (${cx.toFixed(4)}, ${cy.toFixed(4)}).`,
                1,
                { t, cx, cy },
            );
            step += 1;
        }
        yield snapshot(
            `t = ${t.toFixed(4)}: free end p = c + r t (sin t, -cos t) = (${px.toFixed(4)}, ${py.toFixed(4)}).`,
            2,
            { t, px, py, stringLength: radius * t },
        );
        step += 1;

        if (i === 1) {
            yield snapshot(
                "The string stays tangent while unwinding, so the free end traces the involute.",
                3,
                { t, px, py },
            );
            step += 1;
        }
        if (i === Math.floor(steps / 2)) {
            yield snapshot(
                `Arc length so far: ½ r t² = ${(0.5 * radius * t * t).toFixed(6)}.`,
                4,
                { t, arcLength: 0.5 * radius * t * t },
            );
            step += 1;
        }
    }

    yield snapshot(
        `Done: the traced chain is the involute of the circle (${involutePoints.length} points).`,
        5,
        { points: involutePoints.flat(), radius, tMax },
    );
}

/** The circle involute module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Unwind a taut string from a circular spool. The free end moves along the tangent line that just left the circle, so its distance from the tangency point equals the length of string released, r·t. The curve it sweeps is the involute, and it spirals outward faster and faster as t grows.",
        invariants: [
            "The released string is tangent to the circle at c(t), so (p - c) · c = 0.",
            "The string length |p - c| equals the released arc r·t.",
            "The speed of the free end is r·t, so the involute arc length is ½ r t².",
        ],
        correctness:
            "The free end is defined by p = c + r t (sin t, -cos t). The vector (sin t, -cos t) is perpendicular to c = r (cos t, sin t), which proves tangency. Its length is 1, so |p - c| = r t. Differentiating p gives p' = r t (cos t, sin t), whose length is r t; integrating from 0 to t gives the arc length ½ r t². Hence the construction is exactly the unwinding-string curve.",
        complexityRationale:
            "Each of the n = steps samples does O(1) trigonometry and appends one node and one edge, so time and space are both O(n). The circle itself is a fixed 48-segment polyline.",
        uses: [
            "Gear tooth profiles, where the involute gives a constant pressure angle",
            "Designing scroll compressors and volute casings",
            "Generating smooth spiral paths in CAD and motion planning",
        ],
        references: [
            "do Carmo, Differential Geometry of Curves and Surfaces, Section 1.5",
            "Weisstein, Involute, MathWorld",
        ],
        workedExample:
            "With r = 1 and t = π/2, the tangency point is (0, 1) and the free end is (0, 1) + (π/2)(1, 0) = (π/2, 1). The string length is π/2 and the arc length is ½ (π/2)² ≈ 1.2337.",
    },

    id: "circle-involute",
    name: "Circle Involute",
    category: "geometry",
    complexity: { time: "O(steps)", space: "O(steps)" },
    defaultInput: { radius: 1, steps: 28 },
    visualType: "point",
    run,
    pseudocode: [
        "start with base circle radius r and unwinding angle t = 0",
        "tangency point c ← (r cos t, r sin t)",
        "free end p ← c + r t (sin t, −cos t)",
        "the string stays tangent, tracing the involute",
        "arc length from 0 to t is ½ r t²",
        "done: the curve is the involute of the circle",
    ],
};

export default module;
