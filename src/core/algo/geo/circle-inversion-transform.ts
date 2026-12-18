/**
 * circle-inversion-transform.ts - Inversion in a circle
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Inversion in a circle centered at O with radius r sends a point P to the
 * point P' on the ray OP that satisfies |OP| * |OP'| = r^2:
 *
 *   P' = O + (r^2 / |P - O|^2) * (P - O)
 *
 * The map is its own inverse, fixes every point on the circle, exchanges the
 * inside and the outside of the circle, and sends circles or lines that pass
 * through O to lines and all others to circles. It is the geometric engine
 * behind stereographic projection, Peaucellier linkages, and the classical
 * proofs of the Apollonius problem.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n points
 *   Space: O(n) for the images
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The center O is the PINK pivot.
 *   - The point being inverted is YELLOW (comparing).
 *   - Its image is PINK (highlight) and earlier images are GREEN (sorted).
 *   - Each segment P-P' is a CYAN path.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Applying the inversion twice is the identity.
 *   - Points on the inversion circle do not move.
 *   - |OP| * |OP'| = r^2 for every point and its image.
 */

import type { AlgorithmModule, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

interface Task {
    center?: Pt;
    radius?: number;
    points?: Pt[];
}

/**
 * Build a node entity for a point.
 *
 * @param id Stable entity id.
 * @param label Text drawn next to the node.
 * @param point Logical point coordinates.
 * @param state Visual state.
 * @param metadata Extra flags for the tooltip.
 * @returns The node entity.
 */
function node(
    id: string,
    label: string,
    point: Pt,
    state: VisualEntity["state"],
    metadata: Record<string, number | string | boolean>,
): VisualEntity {
    return {
        id,
        type: "node" as const,
        label,
        value: [point[0], point[1]],
        state,
        x: point[0] * 40,
        y: -point[1] * 40,
        width: 0,
        height: 0,
        metadata,
    };
}

/**
 * The circle-inversion generator.
 *
 * @param input `{ center, radius, points }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const center: Pt = [task.center?.[0] ?? 0, task.center?.[1] ?? 0];
    const radius = typeof task.radius === "number" && task.radius > 0 ? task.radius : 3;
    const points: Pt[] = (
        task.points ?? [
            [1, 1],
            [2, -0.5],
            [-1.5, 2],
            [3, 0],
            [0.5, -2.5],
        ]
    ).map(([x, y]) => [Number(x), Number(y)] as Pt);

    const images: Array<Pt | null> = points.map(() => null);
    const degenerate = new Set<number>();
    let step = 0;
    let active = -1;

    const makeEntities = (): VisualEntity[] => {
        const entities: VisualEntity[] = [
            node("o", "O", center, "pivot", {
                kind: "center",
                x: center[0],
                y: center[1],
            }),
        ];
        points.forEach((point, index) => {
            entities.push(
                node(
                    `p-${index}`,
                    `P${index}`,
                    point,
                    active === index ? "comparing" : degenerate.has(index) ? "error" : "idle",
                    {
                        kind: "point",
                        index,
                        x: point[0],
                        y: point[1],
                    },
                ),
            );
        });
        images.forEach((image, index) => {
            if (image) {
                entities.push(
                    node(
                        `q-${index}`,
                        `P${index}'`,
                        image,
                        active === index ? "highlight" : "sorted",
                        {
                            kind: "image",
                            index,
                            x: image[0],
                            y: image[1],
                        },
                    ),
                );
            }
        });
        return entities;
    };

    const makeEdges = (): VisualEdge[] =>
        images.flatMap((image, index) =>
            image
                ? [
                      {
                          id: `ray-${index}`,
                          sourceId: `p-${index}`,
                          targetId: `q-${index}`,
                          label: "",
                          state: active === index ? ("active" as const) : ("path" as const),
                          directed: false,
                      },
                  ]
                : [],
        );

    const frame = (
        line: number,
        description: string,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeEntities(),
        edges: makeEdges(),
        description,
        codeLineNumber: line,
        layout: "point",
        meta: {
            radius,
            pointCount: points.length,
            imageCount: images.filter((image) => image !== null).length,
            ...extra,
        },
    });

    yield frame(0, `Invert sample points in the circle centered at O with radius ${radius}.`);

    for (let index = 0; index < points.length; index += 1) {
        active = index;
        const point = points[index] as Pt;
        yield frame(1, `Process P${index} = (${point[0]}, ${point[1]}).`);

        const dx = point[0] - center[0];
        const dy = point[1] - center[1];
        const distance = Math.hypot(dx, dy);
        yield frame(2, `d = |P${index} - O| = ${distance.toFixed(4)}.`, {
            index,
            distance,
        });

        if (distance === 0) {
            degenerate.add(index);
            yield frame(
                2,
                `P${index} coincides with O, so its image is at infinity and is skipped.`,
                { index, distance, degenerate: true },
            );
            continue;
        }

        const scale = (radius * radius) / (distance * distance);
        yield frame(3, `k = r^2 / d^2 = ${scale.toFixed(4)}.`, {
            index,
            distance,
            scale,
        });

        const image: Pt = [center[0] + scale * dx, center[1] + scale * dy];
        images[index] = image;
        yield frame(
            4,
            `P${index}' = O + k (P${index} - O) = (${image[0].toFixed(3)}, ${image[1].toFixed(3)}).`,
            { index, imageX: image[0], imageY: image[1] },
        );

        const imageDistance = Math.hypot(image[0] - center[0], image[1] - center[1]);
        yield frame(
            5,
            `|OP${index}| |OP${index}'| = ${(distance * imageDistance).toFixed(4)} = r^2.`,
            { index, product: distance * imageDistance },
        );
    }

    active = -1;
    yield frame(6, "All images computed. Inverting each image again returns the original point.", {
        imagesFinal: images.map((image) => (image ? [image[0], image[1]] : null)),
    });
}

/** The circle-inversion module, registered with the engine. */
const module: AlgorithmModule = {
    id: "circle-inversion-transform",
    name: "Circle Inversion",
    category: "geometry",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: {
        center: [0, 0],
        radius: 3,
        points: [
            [1, 1],
            [2, -0.5],
            [-1.5, 2],
            [3, 0],
            [0.5, -2.5],
        ],
    },
    visualType: "point",
    run,
    pseudocode: [
        "place the inversion circle with center O and radius r",
        "for each sample point P",
        "measure d <- |P - O|",
        "scale k <- r^2 / d^2",
        "image P' <- O + k (P - O)",
        "link P to P' and note |OP| |OP'| = r^2",
        "done - applying the inversion twice returns every point",
    ],
    education: {
        intuition:
            "Inversion trades distance for its reciprocal. A point close to the center is pushed far away, a point far away is pulled close, and the product of the two distances is always the square of the circle's radius. Points on the circle keep their distance, so they stay put. The map bends straight lines into circles and circles into lines, which is why it turns hard tangency problems into easy ones.",
        invariants: [
            "Every image lies on the ray from O through its original point.",
            "The product |OP| * |OP'| equals r^2 after each image is computed.",
            "Points on the inversion circle are fixed, and the inside and outside are exchanged.",
        ],
        correctness:
            "For a point at distance d from O, the image is placed at distance k*d = r^2/d along the same ray, so the product of distances is exactly r^2. Applying the map again uses distance r^2/d and scale r^2/(r^2/d)^2 = d^2/r^2, which returns the original point: the map is an involution. If d equals r then k equals 1 and the point does not move. The formula is undefined only at O, which is reported as the point at infinity.",
        complexityRationale:
            "Each point needs one distance, one scale, and one vector update, a constant amount of work, so n points cost O(n) time. Storing every image costs O(n) space. No sorting or pairwise comparisons are involved.",
        uses: [
            "Solving Apollonius tangency problems by mapping circles to lines",
            "Stereographic projection between the plane and the sphere",
            "Designing straight-line linkages such as the Peaucellier cell",
            "Conformal mapping steps in mesh generation and fluid flow",
        ],
        references: [
            "Coxeter, H. S. M. and Greitzer, S. L., Geometry Revisited, Mathematical Association of America, 1967",
            "Needham, T., Visual Complex Analysis, Oxford University Press, 1997",
            "Pedoe, D., Geometry: A Comprehensive Course, Dover, 1988",
        ],
        workedExample:
            "With O at the origin, r = 2, and P = (1, 0): d = 1 and k = 4, so P' = (4, 0) and 1 * 4 = 4 = r^2. Inverting (4, 0) gives d = 4, k = 1/4, and the image (1, 0), the original point. The point (2, 0) lies on the circle, has k = 1, and does not move.",
    },
};

export default module;
