/**
 * painters-algorithm.ts – Painter's Algorithm (Depth-Sorted Visibility)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Resolve visibility in object space instead of per pixel. Every polygon gets
 * drawn from farthest to nearest, so a nearer polygon simply paints over the
 * farther ones. The ordering pass is a selection sort on depth: repeatedly
 * find the farthest remaining polygon and move it to the front of the unsorted
 * suffix.
 *
 *   order = sort(polygons, by depth descending)
 *   for p in order: canvas[p] = p
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n² + n · A) for n polygons of area A (selection sort dominates)
 *   Space: O(W · H) for the canvas
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell is one canvas pixel; its label is the polygon id.
 *   - The pair being compared during the sort is YELLOW (comparing).
 *   - The polygon currently being painted is BLUE (active).
 *   - Painted pixels are GREEN (sorted); untouched pixels stay GRAY.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The final pixel owner is the covering polygon with the smallest depth
 *     (the nearest one), since depth is distance from the viewer.
 *   - Reordering polygons with equal depth may change the image, so the
 *     algorithm is only well defined when depths are distinct.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Polygon {
    id: number;
    rect: [number, number, number, number];
    depth: number;
}

interface PainterInput {
    polygons?: Polygon[];
    width?: number;
    height?: number;
}

function makeCells(
    rows: number,
    cols: number,
    owner: number[][],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < rows; row += 1) {
        for (let col = 0; col < cols; col += 1) {
            const id = owner[row]?.[col] ?? -1;
            cells.push({
                id: `px-${row}-${col}`,
                type: "cell",
                label: id >= 0 ? `P${id}` : ".",
                value: id,
                state: states.get(`${row},${col}`) ?? (id >= 0 ? "sorted" : "unvisited"),
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        }
    }
    return cells;
}

function covers(polygon: Polygon, row: number, col: number): boolean {
    const [x, y, w, h] = polygon.rect;
    return col >= x && col < x + w && row >= y && row < y + h;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as PainterInput | null) ?? {};
    const polygons: Polygon[] = (
        task.polygons ?? [
            { id: 0, rect: [0, 0, 6, 4], depth: 1 },
            { id: 1, rect: [2, 1, 6, 5], depth: 3 },
            { id: 2, rect: [1, 3, 5, 4], depth: 2 },
            { id: 3, rect: [4, 0, 4, 3], depth: 4 },
        ]
    ).map((p) => ({
        id: Number(p.id),
        rect: [Number(p.rect[0]), Number(p.rect[1]), Number(p.rect[2]), Number(p.rect[3])] as [
            number,
            number,
            number,
            number,
        ],
        depth: Number(p.depth),
    }));
    const rows = Math.max(1, Math.floor(task.height ?? 6));
    const cols = Math.max(1, Math.floor(task.width ?? 8));
    const owner: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(-1));
    const order: number[] = polygons.map((_, index) => index);
    let step = 0;

    const emit = (
        description: string,
        codeLineNumber: number,
        states: Map<string, EntityState> = new Map(),
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(rows, cols, owner, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: {
            rows,
            cols,
            order: [...order],
            depths: polygons.map((p) => p.depth),
            owner: owner.map((line) => [...line]),
            ...meta,
        },
    });

    yield emit(`Start with ${polygons.length} polygons, each tagged with a depth.`, 0, new Map(), {
        polygons: polygons.length,
    });

    for (let i = 0; i < polygons.length; i += 1) {
        yield emit(`Position ${i}: find the farthest remaining polygon.`, 1, new Map(), { i });

        let best = i;
        for (let j = i + 1; j < polygons.length; j += 1) {
            const dj = polygons[order[j]!]!.depth;
            const db = polygons[order[best]!]!.depth;
            yield emit(
                `Compare P${order[j]} (depth ${dj}) with P${order[best]} (depth ${db}).`,
                2,
                new Map(),
                { i, j, best },
            );
            if (dj > db) best = j;
        }

        const moved = order[best]!;
        const tmp = order[i]!;
        order[i] = moved;
        order[best] = tmp;
        yield emit(
            `Swap P${moved} into position ${i}; the sorted prefix is [${order
                .slice(0, i + 1)
                .map((k) => `P${k}`)
                .join(", ")}].`,
            3,
            new Map(),
            { i, best },
        );
    }

    for (let k = 0; k < order.length; k += 1) {
        const polygon = polygons[order[k]!]!;
        yield emit(`Paint polygon P${polygon.id} (depth ${polygon.depth}).`, 4, new Map(), { k });

        const states = new Map<string, EntityState>();
        for (let row = 0; row < rows; row += 1) {
            for (let col = 0; col < cols; col += 1) {
                if (!covers(polygon, row, col)) continue;
                owner[row]![col] = polygon.id;
                states.set(`${row},${col}`, "active");
            }
        }
        yield emit(
            `P${polygon.id} overwrote its ${polygon.rect[2]}×${polygon.rect[3]} footprint.`,
            5,
            states,
            { k },
        );
    }

    yield emit("Far-to-near painting complete – nearer polygons are on top.", 6, new Map(), {
        painted: order.length,
    });
}

const module: AlgorithmModule = {
    id: "painters-algorithm",
    name: "Painter's Algorithm",
    category: "computer-graphics",
    complexity: { time: "O(n² + n·A)", space: "O(W·H)" },
    defaultInput: {
        width: 8,
        height: 6,
        polygons: [
            { id: 0, rect: [0, 0, 6, 4], depth: 1 },
            { id: 1, rect: [2, 1, 6, 5], depth: 3 },
            { id: 2, rect: [1, 3, 5, 4], depth: 2 },
            { id: 3, rect: [4, 0, 4, 3], depth: 4 },
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "start with the polygon list and their depths",
        "for i from 0 to n-1",
        "find the farthest polygon among positions i..n-1",
        "swap it into position i",
        "for each polygon in far-to-near order",
        "paint its pixels over the canvas",
        "the final image shows the nearest polygon at each pixel",
    ],
    education: {
        intuition:
            "Paint the scene the way an artist would: the background first, then the nearer objects on top. Sorting the polygons by depth once turns a visibility problem into a simple overwrite, which is cheap because each polygon is filled only once.",
        invariants: [
            "After the sort, order[0..i] holds the i+1 farthest polygons in non-increasing depth.",
            "After painting k polygons, each pixel shows the nearest polygon among those k.",
        ],
        correctness:
            "Selection sort places the maximum of the remaining suffix at position i, so the order is non-increasing by depth. Painting in that order means every polygon that could cover a pixel is drawn before any nearer one, and the last writer at a pixel is therefore the nearest covering polygon. The canvas equals the visible surface wherever polygons are opaque and depths are distinct.",
        complexityRationale:
            "Selection sort performs about n²/2 comparisons. Painting costs one write per covered pixel, at most n·A. The canvas is the only auxiliary storage, W·H entries.",
        uses: [
            "Legacy 3D games and flight simulators",
            "Vector illustration and layered 2D scenes",
            "Transparency rendering where a depth buffer cannot blend",
        ],
        references: [
            "Newell, Newell, and Sancha, 'A Solution to the Hidden Surface Problem', 1972",
            "Foley, van Dam, Feiner, and Hughes, Computer Graphics: Principles and Practice",
            "Fuchs, Kedem, and Naylor, 'On Visible Surface Generation by A Priori Tree Structures', 1980",
        ],
        workedExample:
            "Three squares: A depth 1 at the left, B depth 3 overlapping it, C depth 2 overlapping both. Sorted far-to-near the order is B, C, A. Painting in that order leaves A, the nearest, on top of both overlaps, and C on top of B where they meet.",
    },
};

export default module;
