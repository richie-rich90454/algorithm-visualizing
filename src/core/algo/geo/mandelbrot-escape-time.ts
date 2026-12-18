/**
 * mandelbrot-escape-time.ts - Mandelbrot set by escape-time iteration
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * For each pixel c in a window of the complex plane, iterate
 *
 *   z(0) = 0,   z(k+1) = z(k)^2 + c
 *
 * and stop as soon as |z| exceeds 2 or an iteration limit is reached. The
 * number of steps before escape controls the pixel's shade; pixels that never
 * escape are painted dark and form the Mandelbrot set. The test |z| > 2 is
 * safe because once |z| exceeds 2 the orbit provably diverges to infinity.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(width * height * limit)
 *   Space: O(width * height)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Unprocessed pixels are GRAY (unvisited).
 *   - Escaped pixels shade from YELLOW (early escape) to BLUE (late escape).
 *   - Bounded pixels are GREEN (sorted): they belong to the set.
 *   - The pixel being traced is PINK (comparing).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The orbit is deterministic for a fixed c.
 *   - If |z| ever exceeds 2, the orbit escapes.
 *   - The set is contained in the disk of radius 2 around the origin.
 */

import type { AlgorithmModule, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    width?: number;
    height?: number;
    xMin?: number;
    xMax?: number;
    yMin?: number;
    yMax?: number;
    maxIterations?: number;
}

interface Escape {
    count: number;
    escaped: boolean;
}

/**
 * Iterate z <- z^2 + c until |z| > 2 or the limit is reached.
 *
 * @param cx Real part of c.
 * @param cy Imaginary part of c.
 * @param limit Maximum number of iterations.
 * @returns Escape count and whether the orbit escaped.
 */
function escapeTime(cx: number, cy: number, limit: number): Escape {
    let zx = 0;
    let zy = 0;
    let count = 0;
    while (zx * zx + zy * zy <= 4 && count < limit) {
        const nextX = zx * zx - zy * zy + cx;
        zy = 2 * zx * zy + cy;
        zx = nextX;
        count += 1;
    }
    return { count, escaped: zx * zx + zy * zy > 4 };
}

/**
 * The escape-time generator.
 *
 * @param input `{ width, height, xMin, xMax, yMin, yMax, maxIterations }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const cols = Math.max(4, Math.min(40, Math.round(task.width ?? 22)));
    const rows = Math.max(3, Math.min(30, Math.round(task.height ?? 16)));
    const xMin = task.xMin ?? -2.2;
    const xMax = task.xMax ?? 0.8;
    const yMin = task.yMin ?? -1.2;
    const yMax = task.yMax ?? 1.2;
    const limit = Math.max(4, Math.min(200, Math.round(task.maxIterations ?? 40)));

    const planeX = (col: number): number => xMin + ((col + 0.5) * (xMax - xMin)) / cols;
    const planeY = (row: number): number => yMax - ((row + 0.5) * (yMax - yMin)) / rows;

    const results: Escape[][] = [];
    for (let row = 0; row < rows; row += 1) {
        const line: Escape[] = [];
        for (let col = 0; col < cols; col += 1) {
            line.push(escapeTime(planeX(col), planeY(row), limit));
        }
        results.push(line);
    }

    const revealed: boolean[][] = Array.from({ length: rows }, () =>
        Array.from({ length: cols }, () => false),
    );
    let step = 0;
    let focus: [number, number] | null = null;

    const stateFor = (row: number, col: number): VisualEntity["state"] => {
        if (focus && focus[0] === row && focus[1] === col) return "comparing";
        if (!revealed[row]?.[col]) return "unvisited";
        const result = results[row]?.[col];
        if (!result) return "unvisited";
        if (!result.escaped) return "sorted";
        return result.count <= limit / 3 ? "highlight" : "active";
    };

    const labelFor = (row: number, col: number): string => {
        if (!revealed[row]?.[col]) return "";
        const result = results[row]?.[col];
        if (!result) return "";
        return result.escaped ? String(result.count) : "set";
    };

    const makeEntities = (): VisualEntity[] => {
        const entities: VisualEntity[] = [];
        for (let row = 0; row < rows; row += 1) {
            for (let col = 0; col < cols; col += 1) {
                entities.push({
                    id: `cell-${row}-${col}`,
                    type: "cell" as const,
                    label: labelFor(row, col),
                    value: revealed[row]?.[col] ? (results[row]?.[col]?.count ?? 0) : -1,
                    state: stateFor(row, col),
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: {
                        row,
                        col,
                        x: planeX(col),
                        y: planeY(row),
                        iterations: revealed[row]?.[col] ? (results[row]?.[col]?.count ?? 0) : -1,
                        escaped: revealed[row]?.[col]
                            ? Boolean(results[row]?.[col]?.escaped)
                            : false,
                    },
                });
            }
        }
        return entities;
    };

    const insideCount = (): number =>
        results.reduce((total, line) => total + line.filter((result) => !result.escaped).length, 0);

    const revealedCount = (): number =>
        revealed.reduce((total, line) => total + line.filter(Boolean).length, 0);

    const frame = (
        line: number,
        description: string,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeEntities(),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            rows,
            cols,
            maxIterations: limit,
            revealed: revealedCount(),
            inside: insideCount(),
            ...extra,
        },
    });

    yield frame(
        0,
        `Window x in [${xMin}, ${xMax}], y in [${yMin}, ${yMax}] on a ${rows}x${cols} grid, limit ${limit}.`,
    );

    const tracePixel = function* (row: number, col: number): Generator<VisualFrame, void, unknown> {
        focus = [row, col];
        const cx = planeX(col);
        const cy = planeY(row);
        yield frame(
            1,
            `Take pixel (${row}, ${col}) with c = ${cx.toFixed(3)} + ${cy.toFixed(3)}i.`,
        );
        let zx = 0;
        let zy = 0;
        let count = 0;
        yield frame(2, "Start with z = 0 and count = 0.", { zx, zy, count });
        for (let shown = 0; shown < 3; shown += 1) {
            const magnitude = zx * zx + zy * zy;
            const keepGoing = magnitude <= 4 && count < limit;
            yield frame(
                3,
                keepGoing
                    ? `|z|^2 = ${magnitude.toFixed(4)} <= 4 and count ${count} < ${limit}: continue.`
                    : `|z|^2 = ${magnitude.toFixed(4)} or count ${count} stops the loop.`,
                { zx, zy, count, magnitude },
            );
            if (!keepGoing) break;
            const nextX = zx * zx - zy * zy + cx;
            zy = 2 * zx * zy + cy;
            zx = nextX;
            count += 1;
            yield frame(
                4,
                `z <- z^2 + c, now z = ${zx.toFixed(4)} + ${zy.toFixed(4)}i and count = ${count}.`,
                {
                    zx,
                    zy,
                    count,
                    magnitude: zx * zx + zy * zy,
                },
            );
        }
        const result = results[row]?.[col];
        revealed[row]![col] = true;
        yield frame(
            4,
            result?.escaped
                ? `Pixel escaped after ${result.count} iteration(s); shade it by the count.`
                : `Pixel never escaped within ${limit} iterations; paint it dark.`,
            { focusRow: row, focusCol: col },
        );
        focus = null;
    };

    yield* tracePixel(0, 0);
    yield* tracePixel(Math.floor(rows / 2), Math.floor(cols / 2));

    for (let row = 0; row < rows; row += 1) {
        yield frame(1, `Scan row ${row} of the grid.`, { row });
        for (let col = 0; col < cols; col += 1) revealed[row]![col] = true;
        const rowInside = results[row]!.filter((result) => !result.escaped).length;
        yield frame(4, `Row ${row} painted: ${rowInside} bounded pixel(s) so far in this row.`, {
            row,
        });
    }

    yield frame(
        5,
        `Done. ${insideCount()} of ${rows * cols} pixels stayed bounded: the dark Mandelbrot set.`,
        {
            counts: results.map((line) => line.map((result) => result.count)),
            escaped: results.map((line) => line.map((result) => result.escaped)),
        },
    );
}

/** The Mandelbrot escape-time module, registered with the engine. */
const module: AlgorithmModule = {
    id: "mandelbrot-escape-time",
    name: "Mandelbrot Set (Escape Time)",
    category: "geometry",
    complexity: { time: "O(width * height * limit)", space: "O(width * height)" },
    defaultInput: {
        width: 22,
        height: 16,
        xMin: -2.2,
        xMax: 0.8,
        yMin: -1.2,
        yMax: 1.2,
        maxIterations: 40,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "choose the window, the grid size, and the iteration limit",
        "for each pixel c = x + i y in the grid",
        "start z <- 0 and count <- 0",
        "while |z| <= 2 and count < limit",
        "z <- z^2 + c and count <- count + 1; then paint the pixel by count or dark",
        "the dark region is the Mandelbrot set",
    ],
    education: {
        intuition:
            "The Mandelbrot set collects the complex numbers c for which repeatedly squaring and adding c never runs away. Starting at zero, most points eventually fly off to infinity; the ones that stay near the origin are inside the set. Coloring each pixel by how many steps it survived before escaping turns that yes-or-no question into the familiar detailed picture.",
        invariants: [
            "z starts at 0 for every pixel, so the orbit depends only on c.",
            "The loop stops as soon as |z| exceeds 2 or the iteration limit is hit.",
            "Once |z| exceeds 2 the orbit can never return, because |z^2 + c| grows faster than |z|.",
        ],
        correctness:
            "If |z| > 2 then |z^2 + c| >= |z|^2 - |c|. For a point with |z| > max(2, |c|) this exceeds |z|, and the orbits of interest have |c| <= 2 inside the window, so the magnitude keeps growing and the orbit escapes. Therefore stopping at |z| > 2 never misclassifies a bounded orbit. Pixels that reach the limit are reported as bounded within the chosen limit, which is the standard escape-time approximation.",
        complexityRationale:
            "Each pixel performs at most `limit` iterations, each a constant number of real multiplications and additions, so the whole image costs O(width * height * limit) time. The iteration counts for every pixel are stored in a grid of O(width * height) entries.",
        uses: [
            "Demonstrating complex dynamics and fractal geometry",
            "Benchmarking floating-point throughput and vectorization",
            "Teaching escape-time coloring used for Julia and Burning Ship sets",
            "Generating procedural textures and zoom sequences",
        ],
        references: [
            "Mandelbrot, B., 'Les objets fractals: forme, hasard et dimension', Flammarion, 1975",
            "Peitgen, H.-O. and Richter, P., The Beauty of Fractals, Springer, 1986",
            "Douady, A. and Hubbard, J., 'Iteration des polynomes quadratiques complexes', Comptes Rendus de l'Academie des Sciences, 1982",
        ],
        workedExample:
            "For c = 0 the orbit is 0, 0, 0, ... and never escapes, so the pixel is bounded. For c = 1 the orbit is 0, 1, 2, 5, 26, ... and crosses |z| > 2 after three iterations, so the pixel escapes with count 3. For c = -1 the orbit is 0, -1, 0, -1, ... and is bounded.",
    },
};

export default module;
