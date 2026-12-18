/**
 * shadow-mapping.ts – Shadow Mapping (Light-Space Depth Comparison)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Two passes, exactly like a real shadow map. First the scene is rendered from
 * the light: each occluder is projected along the light direction onto the
 * ground and its depth is kept in a light-space depth map. Then every ground
 * fragment looks up that map: if a nearer occluder was recorded at its texel,
 * the fragment is in shadow, otherwise it is lit.
 *
 *   ground = occluder.xy + light.xy · height
 *   shadowed  ⇔  lightDepth[texel] < fragmentDepth
 *
 * Depths are measured from the light, so a taller occluder has a smaller depth
 * and shadows everything behind it.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(O + W · H) for O occluders on a W×H ground grid
 *   Space: O(W · H) for the light-space depth map
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell is one ground texel; a shadowed texel is marked "S".
 *   - An occluder base is marked "O"; lit texels are marked "L".
 *   - The row being shaded is BLUE (comparing); shadows are RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A texel is shadowed exactly when some occluder projects onto it.
 *   - Taller occluders shadow farther from their base (the projection shifts
 *     with height).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Occluder {
    row: number;
    col: number;
    height: number;
}

interface ShadowInput {
    occluders?: Occluder[];
    width?: number;
    height?: number;
    /** Ground-plane offset per unit of occluder height, as [x, y]. */
    lightShift?: [number, number];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ShadowInput | null) ?? {};
    const occluders: Occluder[] = (
        task.occluders ?? [
            { row: 1, col: 5, height: 0.8 },
            { row: 2, col: 2, height: 0.5 },
            { row: 4, col: 6, height: 1 },
            { row: 3, col: 3, height: 0.3 },
        ]
    ).map((o) => ({ row: Number(o.row), col: Number(o.col), height: Number(o.height) }));
    const rows = Math.max(1, Math.floor(task.height ?? 6));
    const cols = Math.max(1, Math.floor(task.width ?? 8));
    const shiftInput =
        Array.isArray(task.lightShift) && task.lightShift.length >= 2
            ? task.lightShift
            : [0.4, 0.4];
    const shiftX = Number.isFinite(Number(shiftInput[0])) ? Number(shiftInput[0]) : 0.4;
    const shiftY = Number.isFinite(Number(shiftInput[1])) ? Number(shiftInput[1]) : 0.4;
    const lightMap: number[][] = Array.from({ length: rows }, () =>
        new Array<number>(cols).fill(Infinity),
    );
    const shadow: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
    let step = 0;

    const makeCells = (states: Map<string, EntityState>): VisualEntity[] => {
        const cells: VisualEntity[] = [];
        for (let row = 0; row < rows; row += 1) {
            for (let col = 0; col < cols; col += 1) {
                const base = occluders.find((o) => o.row === row && o.col === col);
                const isShadow = shadow[row]?.[col] === 1;
                const label = base ? "O" : isShadow ? "S" : "L";
                cells.push({
                    id: `px-${row}-${col}`,
                    type: "cell",
                    label,
                    value: base ? base.height : isShadow ? 1 : 0,
                    state:
                        states.get(`${row},${col}`) ??
                        (base ? "active" : isShadow ? "error" : "sorted"),
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col },
                });
            }
        }
        return cells;
    };

    const emit = (
        description: string,
        codeLineNumber: number,
        states: Map<string, EntityState> = new Map(),
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(states),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: {
            rows,
            cols,
            lightShift: [shiftX, shiftY],
            lightMap: lightMap.map((line) =>
                line.map((d) => (Number.isFinite(d) ? Number(d.toFixed(4)) : 999)),
            ),
            shadow: shadow.map((line) => [...line]),
            shadowed: shadow.reduce((sum, line) => sum + line.reduce((a, b) => a + b, 0), 0),
            ...meta,
        },
    });

    yield emit("Clear the light-space depth map to +infinity.", 0, new Map(), {
        occluders: occluders.length,
    });

    for (let index = 0; index < occluders.length; index += 1) {
        const occluder = occluders[index]!;
        yield emit(
            `Render occluder ${index} at (${occluder.row}, ${occluder.col}) with height ${occluder.height}.`,
            1,
            new Map(),
            { occluder: index },
        );

        const projectedCol = Math.round(occluder.col + shiftX * occluder.height);
        const projectedRow = Math.round(occluder.row + shiftY * occluder.height);
        yield emit(
            `Project it along the light to texel (${projectedRow}, ${projectedCol}).`,
            2,
            new Map([[`${projectedRow},${projectedCol}`, "comparing"]]),
            { occluder: index, texel: [projectedRow, projectedCol] },
        );

        if (projectedRow >= 0 && projectedRow < rows && projectedCol >= 0 && projectedCol < cols) {
            const depth = 1 - occluder.height;
            const previous = lightMap[projectedRow]![projectedCol]!;
            if (depth < previous) {
                lightMap[projectedRow]![projectedCol] = depth;
            }
            yield emit(
                `Keep the nearest depth at (${projectedRow}, ${projectedCol}): ${Number.isFinite(previous) ? previous.toFixed(3) : "+inf"} → ${lightMap[projectedRow]![projectedCol]!.toFixed(3)}.`,
                3,
                new Map([[`${projectedRow},${projectedCol}`, "active"]]),
                { occluder: index, depth: Number(depth.toFixed(4)) },
            );
        } else {
            yield emit(
                `Texel (${projectedRow}, ${projectedCol}) is off the ground grid – nothing is written.`,
                3,
                new Map(),
                { occluder: index },
            );
        }
    }

    for (let row = 0; row < rows; row += 1) {
        const rowStates = new Map<string, EntityState>();
        for (let col = 0; col < cols; col += 1) {
            rowStates.set(`${row},${col}`, shadow[row]?.[col] === 1 ? "error" : "sorted");
        }
        yield emit(`Shade ground row ${row}.`, 4, rowStates, { row });

        const lookups: number[] = [];
        for (let col = 0; col < cols; col += 1) {
            const stored = lightMap[row]?.[col] ?? Infinity;
            lookups.push(Number.isFinite(stored) ? Number(stored.toFixed(3)) : 999);
        }
        yield emit(
            `Look up the stored light depth for row ${row}: [${lookups.join(", ")}].`,
            5,
            rowStates,
            { row, lookups },
        );

        const shadowedStates = new Map<string, EntityState>();
        const litStates = new Map<string, EntityState>();
        for (let col = 0; col < cols; col += 1) {
            const stored = lightMap[row]?.[col] ?? Infinity;
            if (stored < 1) {
                shadow[row]![col] = 1;
                shadowedStates.set(`${row},${col}`, "error");
            } else {
                shadow[row]![col] = 0;
                litStates.set(`${row},${col}`, "sorted");
            }
        }

        if (shadowedStates.size > 0) {
            yield emit(
                `Row ${row}: ${shadowedStates.size} texels sit behind an occluder – mark them shadowed.`,
                6,
                shadowedStates,
                { row, shadowed: shadowedStates.size },
            );
        }
        if (litStates.size > 0) {
            yield emit(
                `Row ${row}: ${litStates.size} texels are unobstructed – mark them lit.`,
                7,
                litStates,
                { row, lit: litStates.size },
            );
        }
    }

    const total = shadow.reduce((sum, line) => sum + line.reduce((a, b) => a + b, 0), 0);
    yield emit(`Shadow map applied – ${total} ground texels are in shadow.`, 8, new Map(), {
        shadowed: total,
    });
}

const module: AlgorithmModule = {
    id: "shadow-mapping",
    name: "Shadow Mapping",
    category: "computer-graphics",
    complexity: { time: "O(O + W·H)", space: "O(W·H)" },
    defaultInput: {
        width: 8,
        height: 6,
        lightShift: [0.4, 0.4],
        occluders: [
            { row: 1, col: 5, height: 0.8 },
            { row: 2, col: 2, height: 0.5 },
            { row: 4, col: 6, height: 1 },
            { row: 3, col: 3, height: 0.3 },
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "clear the light-space depth map",
        "for each occluder",
        "project it along the light onto the ground",
        "keep the nearest depth per light texel",
        "for each ground fragment",
        "look up the stored light depth",
        "if the occluder depth is nearer, mark it shadowed",
        "otherwise mark it lit",
        "return the shadow image",
    ],
    education: {
        intuition:
            "A shadow is just hidden geometry as seen from the light. Render the scene once from the light and keep the nearest depth per texel; then, from the camera, a fragment is lit only if nothing was closer to the light along the same direction. It is the same depth test as a z-buffer, with the light as the eye.",
        invariants: [
            "lightMap[r][c] is the minimum light-space depth of any occluder projecting to that texel.",
            "A ground texel is shadowed exactly when lightMap[r][c] < 1 (the ground's own depth).",
        ],
        correctness:
            "Projection along the light is a straight line, so an occluder at height h covers every ground texel (x + sx·h, y + sy·h) that its ray passes through. Because depth decreases with height, storing the minimum per texel keeps the closest occluder to the light. A fragment at depth 1 is occluded precisely when that stored minimum is below 1, which is the shadow test. Hence the marked set equals the set of texels lying behind some occluder.",
        complexityRationale:
            "Each occluder performs one projection and one write, O(O). The second pass touches every ground texel once for lookup and once for classification, O(W·H). The light-space map is the only extra storage.",
        uses: [
            "Real-time shadows in game engines",
            "Offline preview renders",
            "Comparative teaching of shadow-map aliasing and bias",
        ],
        references: [
            "Williams, 'Casting Curved Shadows on Curved Surfaces', SIGGRAPH 1978",
            "Akenine-Möller, Haines, and Hoffman, Real-Time Rendering",
            "Reeves, Salesin, and Cook, 'Rendering Antialiased Shadows with Depth Maps', 1987",
        ],
        workedExample:
            "An occluder at (2, 2) with height 0.5 and light shift (0.4, 0.4) projects to (round(2.2), round(2.2)) = (2, 2), only one texel away. Raise it to height 1 and it projects to (2.4, 2.4) → (2, 2) still, but shift the light more and the shadow slides away from the base, which is why tall objects cast long, offset shadows.",
    },
};

export default module;
