/**
 * mser-region-detection.ts - Maximally Stable Extremal Regions
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * MSER finds blobs by sweeping a threshold from dark to bright. At each level
 * the pixels below the threshold form connected components. As the threshold
 * rises a component is born, grows, and eventually merges into a larger one;
 * recording its area over its whole life gives a "component tree". A region is
 * maximally stable when its relative area change over a window of levels is a
 * local minimum:
 *
 *   q(i) = (area(i + delta) - area(i - delta)) / area(i)
 *
 * Components with a small q are robust to the exact threshold, which is what
 * makes them repeatable interest regions. This module builds the tree with a
 * union-find over pixels sorted by intensity and keeps the best q per
 * component when it is below a stability threshold.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(P · alpha(P) + L · C) for P pixels, L levels, C components
 *   Space: O(P) for the union-find and the component records
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per pixel, labeled with its intensity.
 *   - The current threshold level is YELLOW (comparing); active pixels are GREEN.
 *   - During stability evaluation a component's pixels are PINK (highlight).
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    image?: number[][];
}

interface Component {
    id: number;
    birth: number;
    death: number;
    area: number;
    areas: Map<number, number>;
    members: number[];
    alive: boolean;
}

const DEFAULT_IMAGE: number[][] = [
    [10, 10, 11, 11, 11, 12, 12, 12],
    [10, 10, 11, 11, 11, 12, 12, 12],
    [11, 11, 2, 2, 3, 11, 12, 12],
    [11, 11, 2, 1, 2, 11, 12, 12],
    [11, 11, 3, 2, 2, 11, 12, 12],
    [12, 11, 11, 11, 11, 11, 12, 12],
    [12, 12, 12, 12, 12, 12, 12, 13],
    [12, 12, 12, 12, 12, 12, 13, 13],
];

const DELTA = 1;
const STABILITY_THRESHOLD = 0.3;
const MIN_AREA = 2;

function normalize(input: unknown): number[][] {
    const task = (input as Task | null) ?? {};
    if (!Array.isArray(task.image) || task.image.length === 0) {
        return DEFAULT_IMAGE.map((row) => [...row]);
    }
    const rows = Math.max(1, Math.min(8, task.image.length));
    const cols = Math.max(1, Math.min(8, Math.max(...task.image.slice(0, rows).map((row) => (Array.isArray(row) ? row.length : 0)))));
    return Array.from({ length: rows }, (_unused, r) =>
        Array.from({ length: cols }, (_unused2, c) => {
            const value = Number(task.image?.[r]?.[c]);
            return Number.isFinite(value) ? Math.max(0, Math.min(255, Math.round(value))) : 0;
        }),
    );
}

const round6 = (value: number): number => Number(value.toFixed(6));

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const image = normalize(input);
    const rows = image.length;
    const cols = image[0]?.length ?? 1;
    const size = rows * cols;
    const levels = [...new Set(image.flat())].sort((a, b) => a - b);

    const parent = new Array<number>(size).fill(-1);
    const componentOfRoot = new Array<Component | null>(size).fill(null);
    const alive = new Set<Component>();
    const all: Component[] = [];
    let nextId = 0;
    let level = 0;
    let threshold = 0;
    let highlightMembers = new Set<number>();
    let phase: "sweep" | "stability" = "sweep";
    let step = 0;

    const find = (p: number): number => {
        let root = p;
        while (parent[root] !== root) root = parent[root] as number;
        while (parent[p] !== root) {
            const next = parent[p] as number;
            parent[p] = root;
            p = next;
        }
        return root;
    };

    const cellIndex = (row: number, col: number): number => row * cols + col;

    const entities = (): VisualEntity[] => {
        const cells: VisualEntity[] = [];
        for (let row = 0; row < rows; row += 1) {
            for (let col = 0; col < cols; col += 1) {
                const p = cellIndex(row, col);
                const value = image[row]?.[col] ?? 0;
                const active = parent[p] !== -1;
                let state: EntityState = "idle";
                if (phase === "stability") {
                    if (highlightMembers.has(p)) state = "highlight";
                    else if (active) state = "sorted";
                } else if (value === threshold) {
                    state = "comparing";
                } else if (active) {
                    state = "sorted";
                }
                cells.push({
                    id: `px-${row}-${col}`,
                    type: "cell" as const,
                    label: String(value),
                    value,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col, active },
                });
            }
        }
        return cells;
    };

    const frame = (description: string, line: number, extra: Record<string, MetaValue> = {}): VisualFrame => ({
        stepNumber: step++,
        entities: entities(),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            rows,
            cols,
            level,
            threshold,
            levels: [...levels],
            activeCount: parent.filter((value) => value !== -1).length,
            componentCount: alive.size,
            liveAreas: [...alive].map((component) => component.area).sort((a, b) => a - b),
            ...extra,
        },
    });

    yield frame(`Read an ${rows}×${cols} image with ${levels.length} distinct intensities.`, 0);
    yield frame("Start with no active pixels and no components.", 1);

    for (level = 0; level < levels.length; level += 1) {
        threshold = levels[level] as number;
        yield frame(`Threshold level ${level}: activate every pixel with intensity ${threshold}.`, 2);

        const newly: number[] = [];
        for (let row = 0; row < rows; row += 1) {
            for (let col = 0; col < cols; col += 1) {
                if (image[row]?.[col] !== threshold) continue;
                const p = cellIndex(row, col);
                parent[p] = p;
                const component: Component = {
                    id: nextId++,
                    birth: level,
                    death: level,
                    area: 1,
                    areas: new Map([[level, 1]]),
                    members: [p],
                    alive: true,
                };
                componentOfRoot[p] = component;
                alive.add(component);
                all.push(component);
                newly.push(p);
            }
        }
        yield frame(`Activated ${newly.length} pixel(s) as singleton components.`, 3, {
            activated: newly.length,
        });

        let merges = 0;
        for (const p of newly) {
            const row = Math.floor(p / cols);
            const col = p % cols;
            const neighbors: Array<[number, number]> = [
                [row - 1, col],
                [row + 1, col],
                [row, col - 1],
                [row, col + 1],
            ];
            for (const [nr, nc] of neighbors) {
                if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
                const q = cellIndex(nr, nc);
                if (parent[q] === -1) continue;
                let rp = find(p);
                const rq = find(q);
                if (rp === rq) continue;
                const cp = componentOfRoot[rp] as Component;
                const cq = componentOfRoot[rq] as Component;
                const area = cp.area + cq.area;
                for (const child of [cp, cq]) {
                    child.areas.set(level, child.area);
                    child.death = level;
                    child.alive = false;
                    alive.delete(child);
                }
                parent[rq] = rp;
                rp = find(rp);
                const merged: Component = {
                    id: nextId++,
                    birth: level,
                    death: level,
                    area,
                    areas: new Map([[level, area]]),
                    members: [...cp.members, ...cq.members],
                    alive: true,
                };
                componentOfRoot[rp] = merged;
                alive.add(merged);
                all.push(merged);
                merges += 1;
            }
        }
        yield frame(
            merges > 0 ? `Merged neighbors ${merges} time(s) into larger components.` : "No active neighbors to merge at this level.",
            4,
            { merges },
        );

        for (const component of alive) component.areas.set(level, component.area);
        yield frame(`Recorded the area of every live component at level ${level}.`, 5, {
            liveAreas: [...alive].map((component) => component.area).sort((a, b) => a - b),
        });
    }

    level = levels.length - 1;
    for (const component of alive) component.death = levels.length - 1;
    phase = "stability";

    const regionKeys = new Set<string>();
    const regions: Array<{ level: number; area: number; stability: number }> = [];
    for (const component of all) {
        highlightMembers = new Set(component.members);
        let best = Infinity;
        let bestLevel = -1;
        for (const at of component.areas.keys()) {
            const before = component.areas.get(at - DELTA);
            const after = component.areas.get(at + DELTA);
            if (before === undefined || after === undefined) continue;
            const current = component.areas.get(at) as number;
            if (current <= 0) continue;
            const q = (after - before) / current;
            if (q < best) {
                best = q;
                bestLevel = at;
            }
        }
        const area = bestLevel >= 0 ? (component.areas.get(bestLevel) as number) : 0;
        if (best <= STABILITY_THRESHOLD && area >= MIN_AREA) {
            const key = `${bestLevel}-${area}`;
            if (!regionKeys.has(key)) {
                regionKeys.add(key);
                regions.push({ level: bestLevel, area, stability: best });
            }
        }
        yield frame(
            bestLevel >= 0
                ? `Component ${component.id}: best stability ${round6(best)} at level ${bestLevel} with area ${area}.`
                : `Component ${component.id} lives too briefly for a stability window.`,
            6,
            {
                component: component.id,
                birth: component.birth,
                death: component.death,
                bestStability: Number.isFinite(best) ? round6(best) : null,
                bestLevel,
            },
        );
    }

    highlightMembers = new Set();
    yield frame(
        `Done: ${regions.length} maximally stable region(s) with stability at most ${STABILITY_THRESHOLD}.`,
        7,
        {
            regions: regions.map((region) => ({
                level: region.level,
                threshold: levels[region.level] ?? 0,
                area: region.area,
                stability: round6(region.stability),
            })),
            components: all.map((component) => ({
                birth: component.birth,
                death: component.death,
                areas: Array.from({ length: component.death - component.birth + 1 }, (_unused, k) =>
                    component.areas.get(component.birth + k) ?? 0,
                ),
            })),
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A good feature detector should find the same blob whether the image is a little brighter or darker. MSER sweeps a threshold and watches each connected component grow. A blob whose area barely changes across a range of thresholds is stable: it is a real region, not an artifact of one particular cutoff. The relative area change over a window measures exactly that stability.",
        invariants: [
            "Every active component at a level is a connected component of the pixels below the threshold.",
            "A component's area never decreases as the threshold rises; on a merge it becomes the sum of its children.",
            "Each pixel belongs to exactly one live component at any level.",
            "The component tree records one area entry per level of a component's life.",
        ],
        correctness:
            "Union-find with 4-connectivity merges exactly the active pixels that are adjacent, so after processing a level the live roots are the connected components of the threshold set. Recording each root's area at every level yields the true area history of every component. Stability is then a deterministic function of that history, so the selected regions are precisely those whose relative area change is a local minimum below the threshold.",
        complexityRationale:
            "Every pixel is activated once and each of its four edges is examined once, so the union-find work is O(P · alpha(P)) with an inverse-Ackermann factor. Recording areas costs O(L · C) over L levels and C component-lives, and the union-find and component records take O(P) space.",
        uses: [
            "Wide-baseline stereo matching and object recognition",
            "Text detection in natural scenes",
            "Tracking blobs across video frames",
            "Building repeatable interest regions for SLAM front ends",
        ],
        references: [
            "J. Matas, O. Chum, M. Urban, and T. Pajdla, Robust wide-baseline stereo from maximally stable extremal regions, Image and Vision Computing, 2004",
            "D. Nister and H. Stewenius, Linear time maximally stable extremal regions, ECCV, 2008",
            "R. Szeliski, Computer Vision: Algorithms and Applications, Springer",
        ],
        workedExample:
            "A dark disk on a bright background stays one connected component with a nearly constant area across many thresholds, so its q is close to zero and it is reported. A noisy pixel that appears at one level and merges away at the next has a huge relative change, so its q is far above the threshold and it is discarded.",
    },
    id: "mser-region-detection",
    name: "MSER Region Detection",
    category: "computer-vision",
    complexity: { time: "O(P · α(P) + L · C)", space: "O(P)" },
    defaultInput: { image: DEFAULT_IMAGE.map((row) => [...row]) },
    visualType: "grid",
    run,
    pseudocode: [
        "read the image and collect its distinct intensities",
        "start with no active pixels and no components",
        "for each intensity level from lowest to highest",
        "  activate every pixel at this level as a singleton component",
        "  merge with active neighbors, finalizing the merged histories",
        "  record the current area of every live component",
        "for each component, compute its stability and keep it if it is a local minimum below the threshold",
        "done: report the maximally stable regions",
    ],
};

export default module;
