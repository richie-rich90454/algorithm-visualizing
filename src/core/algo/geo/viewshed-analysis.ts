/**
 * viewshed-analysis.ts – Terrain viewshed (line of sight)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given a height grid, an observer cell, and an eye height, decide for every
 * cell within range whether the observer can see it. For a target cell the
 * line of sight rises linearly from the observer's eye to the target's ground
 * height. The target is visible only if the terrain stays below that line at
 * every intermediate sample.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(cells · samples) – samples per ray grow with the distance
 *   Space: O(cells)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Every terrain cell is a grid cell.
 *   - Observer: HIGHLIGHT; visible: GREEN; hidden: RED; pending: idle.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - On flat terrain every cell is visible.
 *   - A tall wall hides the cells behind it.
 *   - Raising the eye height can only add visible cells, never remove them.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

type Grid = number[][];

/** Nearest-cell height lookup with clamped coordinates. */
function sampleHeight(heights: Grid, r: number, c: number): number {
    const rows = heights.length;
    const cols = heights[0]?.length ?? 0;
    const ri = Math.max(0, Math.min(rows - 1, Math.floor(r)));
    const ci = Math.max(0, Math.min(cols - 1, Math.floor(c)));
    return heights[ri]?.[ci] ?? 0;
}

/** Is the target visible from the observer? */
function visible(
    heights: Grid,
    obsR: number,
    obsC: number,
    targetR: number,
    targetC: number,
    eye: number,
): { ok: boolean; blocker: [number, number] | null } {
    const ar = obsR + 0.5;
    const ac = obsC + 0.5;
    const br = targetR + 0.5;
    const bc = targetC + 0.5;
    const h0 = (heights[obsR]?.[obsC] ?? 0) + eye;
    const h1 = heights[targetR]?.[targetC] ?? 0;
    const distance = Math.hypot(br - ar, bc - ac);
    const samples = Math.max(2, Math.ceil(distance * 8));
    for (let s = 1; s < samples; s += 1) {
        const t = s / samples;
        const r = ar + t * (br - ar);
        const c = ac + t * (bc - ac);
        const ri = Math.floor(r);
        const ci = Math.floor(c);
        // Nearest-cell sampling can land in the observer's or target's own
        // cell; those are the segment endpoints, not occluders.
        if ((ri === obsR && ci === obsC) || (ri === targetR && ci === targetC)) continue;
        const line = h0 + t * (h1 - h0);
        if (sampleHeight(heights, r, c) > line + 1e-9) {
            return { ok: false, blocker: [ri, ci] };
        }
    }
    return { ok: true, blocker: null };
}

/** The viewshed generator. Input: `{ heights, observer, eyeHeight, radius }`. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            heights?: Grid;
            observer?: [number, number];
            eyeHeight?: number;
            radius?: number;
        } | null) ?? {};
    const heights: Grid = task.heights ?? [
        [0, 1, 1, 1, 1, 1, 1],
        [0, 1, 2, 2, 2, 2, 2],
        [0, 1, 2, 3, 3, 3, 3],
        [0, 1, 2, 3, 4, 4, 4],
        [0, 1, 2, 3, 4, 5, 5],
        [0, 1, 2, 3, 4, 5, 6],
        [0, 1, 2, 3, 4, 5, 6],
    ];
    const rows = heights.length;
    const cols = heights[0]?.length ?? 0;
    const observer: [number, number] = task.observer ?? [0, 0];
    const [obsR, obsC] = observer;
    const eye = task.eyeHeight ?? 1;
    const radius = task.radius ?? 6;
    const cell = 40;

    const entities: VisualEntity[] = [];
    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            entities.push({
                id: `cell-${r}-${c}`,
                type: "cell",
                label: String(heights[r]?.[c] ?? 0),
                value: heights[r]?.[c] ?? 0,
                state: "idle",
                x: c * cell,
                y: r * cell,
                width: cell - 2,
                height: cell - 2,
                metadata: { row: r, col: c, height: heights[r]?.[c] ?? 0, visible: -1 },
            });
        }
    }
    const observerEntity = entities[obsR * cols + obsC];
    if (observerEntity) observerEntity.state = "highlight";

    const targets: Array<[number, number]> = [];
    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            if (r === obsR && c === obsC) continue;
            if (Math.max(Math.abs(r - obsR), Math.abs(c - obsC)) > radius) continue;
            targets.push([r, c]);
        }
    }
    targets.sort(
        (a, b) =>
            Math.hypot(a[0] - obsR, a[1] - obsC) - Math.hypot(b[0] - obsR, b[1] - obsC) ||
            a[0] - b[0] ||
            a[1] - b[1],
    );

    let step = 0;
    let visibleCount = 0;
    const snapshot = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean | number[]>,
    ) => ({
        stepNumber: step,
        entities: entities.map((entity) => ({ ...entity })),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid" as const,
        meta,
    });

    yield snapshot(
        `Observer at (${obsR}, ${obsC}) with eye height ${eye}; ${targets.length} cells in range.`,
        0,
        { observer: [obsR, obsC], eye, targets: targets.length },
    );
    step += 1;

    let firstRay = true;
    for (const [r, c] of targets) {
        if (firstRay) {
            firstRay = false;
            yield snapshot(`Trace the line of sight from the observer to (${r}, ${c}).`, 1, {
                target: [r, c],
            });
            step += 1;
            yield snapshot(`Compare terrain height with the rising sight line at each sample.`, 2, {
                target: [r, c],
            });
            step += 1;
        }
        const result = visible(heights, obsR, obsC, r, c, eye);
        const entity = entities[r * cols + c];
        if (entity) {
            entity.state = result.ok ? "sorted" : "error";
            entity.metadata = {
                ...entity.metadata,
                visible: result.ok ? 1 : 0,
                blockerRow: result.blocker?.[0] ?? -1,
                blockerCol: result.blocker?.[1] ?? -1,
            };
        }
        if (result.ok) {
            visibleCount += 1;
            yield snapshot(`(${r}, ${c}) is visible: the sight line clears the terrain.`, 4, {
                target: [r, c],
                visible: true,
            });
        } else {
            const [br, bc] = result.blocker ?? [r, c];
            yield snapshot(
                `(${r}, ${c}) is hidden: terrain at (${br}, ${bc}) rises above the sight line.`,
                3,
                { target: [r, c], visible: false, blocker: [br, bc] },
            );
        }
        step += 1;
        yield snapshot(`Mark (${r}, ${c}) and continue; ${visibleCount} visible so far.`, 5, {
            target: [r, c],
            visibleCount,
        });
        step += 1;
    }

    yield snapshot(`Done: ${visibleCount} of ${targets.length} cells are visible.`, 6, {
        visibleCount,
        targets: targets.length,
    });
}

/** The viewshed module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Standing on a hill, you can see a point only if nothing in between rises above the straight line from your eye to that point. The algorithm draws that line for every nearby cell and checks the terrain underneath it, collecting all cells that pass.",
        invariants: [
            "The sight line is the straight segment from the observer's eye to the target's ground point.",
            "A target is visible exactly when every intermediate terrain sample lies strictly below the line.",
            "Raising the eye height raises the line, so it can only turn hidden cells visible.",
        ],
        correctness:
            "Line of sight in a height field is exactly the condition that the segment between the two endpoints lies above the terrain graph. Sampling that segment densely and comparing with the nearest-cell terrain height tests the condition up to sampling resolution. The monotonicity claim follows because increasing the eye height raises the line at every interior point while the terrain is unchanged.",
        complexityRationale:
            "Each of the O(cells) targets is tested with a number of samples proportional to its distance, so the total work is O(cells · samples). The grid and its per-cell flags take O(cells) space.",
        uses: [
            "Siting towers, antennas, and watchtowers in GIS",
            "Line-of-sight planning for radios and drones",
            "Visibility analysis for games and terrain rendering",
        ],
        references: [
            "Nagy, Terrain visibility, Computers & Graphics, 1994",
            "de Berg et al., Computational Geometry: Algorithms and Applications",
        ],
        workedExample:
            "With a flat grid every sample lies on the ground while the sight line starts at eye height and ends at ground, so it stays above the terrain and every cell is visible. A wall of height 10 between observer and target pushes terrain above the line, so the target becomes hidden.",
    },

    id: "viewshed-analysis",
    name: "Viewshed Analysis",
    category: "geometry",
    complexity: { time: "O(cells · samples)", space: "O(cells)" },
    defaultInput: {
        heights: [
            [0, 1, 1, 1, 1, 1, 1],
            [0, 1, 2, 2, 2, 2, 2],
            [0, 1, 2, 3, 3, 3, 3],
            [0, 1, 2, 3, 4, 4, 4],
            [0, 1, 2, 3, 4, 5, 5],
            [0, 1, 2, 3, 4, 5, 6],
            [0, 1, 2, 3, 4, 5, 6],
        ],
        observer: [0, 0],
        eyeHeight: 1,
        radius: 6,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "start with terrain heights, observer, and eye height",
        "for each target cell in range, trace the line of sight",
        "compare terrain height with the line height at each step",
        "if terrain rises above the line, the target is hidden",
        "otherwise the target is visible",
        "mark the cell and continue with the next target",
        "done: the viewshed is the set of visible cells",
    ],
};

export default module;
