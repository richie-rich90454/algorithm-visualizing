/**
 * truchet-tiling.ts – Truchet arc tiling
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Fill an N×N grid with square tiles whose decoration is two quarter circles.
 * Each tile has two orientations:
 *
 *   A: top midpoint → left midpoint, bottom midpoint → right midpoint
 *   B: top midpoint → right midpoint, bottom midpoint → left midpoint
 *
 * A seeded linear congruential generator picks the orientation. Because every
 * arc ends at an edge midpoint, arcs of neighboring tiles meet, so the whole
 * grid reads as a family of continuous curves.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(N² · segments)
 *   Space: O(N² · segments)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Arc samples are nodes; consecutive samples are joined by edges.
 *   - The tile being drawn is YELLOW (active), finished tiles GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Deterministic for a fixed seed.
 *   - Every arc has radius T/2 around a tile corner.
 *   - Arc endpoints lie exactly on tile edge midpoints and match across tiles.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

const SEGMENTS = 6;

/** Sample a quarter circle from angle a0 to a1. */
function arc(cx: number, cy: number, radius: number, a0: number, a1: number): Pt[] {
    const points: Pt[] = [];
    for (let k = 0; k <= SEGMENTS; k += 1) {
        const angle = a0 + ((a1 - a0) * k) / SEGMENTS;
        points.push([cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)]);
    }
    return points;
}

/** The Truchet tiling generator. Input: `{ size, seed }`. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { size?: number; seed?: number } | null) ?? {};
    const size = Math.max(2, Math.min(12, Math.floor(task.size ?? 5)));
    const seed = (task.seed ?? 12345) >>> 0;
    const tile = 40;
    const radius = tile / 2;

    let state = seed;
    const nextBit = (): number => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return state & 1;
    };

    const entities: VisualEntity[] = [];
    const edges: VisualEdge[] = [];
    const orientations: number[] = [];
    let step = 0;

    const snapshot = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | number[] | string>,
    ) => ({
        stepNumber: step,
        entities: entities.map((entity) => ({ ...entity })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber,
        layout: "point" as const,
        meta,
    });

    yield snapshot(`Truchet tiling on a ${size}×${size} grid with seed ${seed}.`, 0, {
        size,
        seed,
    });
    step += 1;

    let sawA = false;
    let sawB = false;
    for (let row = 0; row < size; row += 1) {
        for (let col = 0; col < size; col += 1) {
            const orientation = nextBit();
            orientations.push(orientation);
            const x0 = col * tile;
            const y0 = row * tile;

            for (const entity of entities) entity.state = "sorted";
            yield snapshot(
                `Cell (${row}, ${col}): seeded bit ${orientation} → orientation ${orientation === 0 ? "A" : "B"}.`,
                1,
                { row, col, orientation },
            );
            step += 1;

            const arcs: Array<[number, number, number, number, number]> =
                orientation === 0
                    ? [
                          [x0, y0 + tile, 0, -Math.PI / 2, 0],
                          [x0 + tile, y0, Math.PI, Math.PI / 2, 1],
                      ]
                    : [
                          [x0 + tile, y0 + tile, Math.PI, (3 * Math.PI) / 2, 0],
                          [x0, y0, 0, Math.PI / 2, 1],
                      ];

            for (const [cx, cy, a0, a1, arcIndex] of arcs) {
                const points = arc(cx, cy, radius, a0, a1);
                let previousId: string | null = null;
                points.forEach(([x, y], k) => {
                    const id = `n-${row}-${col}-${arcIndex}-${k}`;
                    entities.push({
                        id,
                        type: "node",
                        label: "",
                        value: [x, y],
                        state: "active",
                        x,
                        y: -y,
                        width: 0,
                        height: 0,
                        metadata: {
                            row,
                            col,
                            arc: arcIndex,
                            k,
                            radius,
                            centerX: cx,
                            centerY: cy,
                        },
                    });
                    if (previousId) {
                        edges.push({
                            id: `e-${previousId}-${id}`,
                            sourceId: previousId,
                            targetId: id,
                            label: "",
                            state: "path",
                            directed: false,
                        });
                    }
                    previousId = id;
                });
            }

            yield snapshot(
                `Draw the two quarter arcs of orientation ${orientation === 0 ? "A" : "B"}.`,
                2,
                { row, col, orientation, arcs: 2 },
            );
            step += 1;

            if (orientation === 0 && !sawA) {
                sawA = true;
                yield snapshot(
                    "Orientation A: top→left and bottom→right, both centered on tile corners.",
                    3,
                    { row, col, orientation },
                );
                step += 1;
            }
            if (orientation === 1 && !sawB) {
                sawB = true;
                yield snapshot(
                    "Orientation B: top→right and bottom→left, the mirror choice.",
                    4,
                    { row, col, orientation },
                );
                step += 1;
            }
        }
    }

    const finalEntities: VisualEntity[] = entities.map((entity) => ({
        ...entity,
        state: "sorted" as const,
    }));
    yield {
        stepNumber: step,
        entities: finalEntities,
        edges: edges.map((edge) => ({ ...edge, state: "sorted" as const })),
        description: `Every shared edge midpoint is an endpoint of one arc per adjacent tile (${orientations.filter((o) => o === 0).length} A, ${orientations.filter((o) => o === 1).length} B).`,
        codeLineNumber: 5,
        layout: "point",
        meta: { orientations },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: finalEntities,
        edges: edges.map((edge) => ({ ...edge, state: "sorted" as const })),
        description: `Done: ${size * size * 2} arcs join across cell borders into continuous curves.`,
        codeLineNumber: 6,
        layout: "point",
        meta: { arcs: size * size * 2, orientations },
    };
}

/** The Truchet tiling module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A Truchet tile is a square decorated so that its drawing always ends at the middle of an edge. Two quarter-circle choices give two tiles, and because neighbors share edge midpoints, any arrangement automatically joins into continuous curves. A seeded generator makes the arrangement reproducible.",
        invariants: [
            "Every arc endpoint is the midpoint of a tile edge.",
            "Each tile contributes exactly two quarter arcs of radius T/2.",
            "The orientation sequence is fully determined by the seed.",
        ],
        correctness:
            "Within a tile the two arcs are quarter circles centered on opposite corners, so each starts and ends at an edge midpoint. Adjacent tiles share an edge, and the same midpoint is an endpoint for one arc in each tile; hence the union of arcs forms a set of curves with no loose interior endpoints. The linear congruential generator is a pure function of the seed, so the layout is deterministic.",
        complexityRationale:
            "There are N² tiles, each with two arcs sampled at a fixed number of segments, so both time and space grow as O(N² · segments). The frame snapshots copy the accumulated entities, which is quadratic in the grid for a fixed segment count.",
        uses: [
            "Generating maze-like textures and decorative patterns",
            "Teaching how local rules create global structure",
            "Procedural background art in games and shaders",
        ],
        references: [
            "Truchet, Mémoire sur les combinaisons, 1704",
            "Smith, The tiling patterns of Sébastien Truchet and the topology of structural hierarchy, Leonardo, 1987",
        ],
        workedExample:
            "On a 2×2 grid with orientations A, B, A, A, the top-left arc ends at the midpoint between cells (0,0) and (0,1), where the top-right tile also ends an arc, so the curve continues into the next cell instead of stopping.",
    },

    id: "truchet-tiling",
    name: "Truchet Tiling",
    category: "geometry",
    complexity: { time: "O(N² · segments)", space: "O(N² · segments)" },
    defaultInput: { size: 5, seed: 12345 },
    visualType: "point",
    run,
    pseudocode: [
        "start with an N×N grid and a fixed seed",
        "for each cell choose orientation from the seeded generator",
        "draw the two quarter arcs of the chosen orientation",
        "orientation A: top→left and bottom→right",
        "orientation B: top→right and bottom→left",
        "arcs meet at edge midpoints across cells",
        "done: the arcs join into continuous curves",
    ],
};

export default module;
