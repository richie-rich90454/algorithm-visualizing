import { describe, expect, it } from "vitest";
import mod from "./fast-sweeping";

type Frame = ReturnType<typeof mod.run> extends Generator<infer F> ? F : never;

function checkFrames(frames: Frame[]): void {
    const lines = mod.pseudocode?.length ?? 0;
    expect(frames.length).toBeGreaterThan(4);
    frames.forEach((frame, i) => {
        expect(frame.stepNumber).toBe(i);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines);
        expect(frame.layout).toBe("grid");
        expect(frame.meta).toBeDefined();
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < lines; line += 1) {
        expect(used.has(line)).toBe(true);
    }
}

/** Independent oracle: Dijkstra on the same grid graph. */
function dijkstra(
    rows: number,
    cols: number,
    walls: Array<[number, number]>,
    source: [number, number],
    weights?: number[][],
): number[][] {
    const wall = new Set(walls.map(([r, c]) => `${r}-${c}`));
    const cost = (r: number, c: number): number => weights?.[r]?.[c] ?? 1;
    const dist = Array.from({ length: rows }, () => Array.from({ length: cols }, () => Infinity));
    const open = (r: number, c: number): boolean =>
        r >= 0 && c >= 0 && r < rows && c < cols && !wall.has(`${r}-${c}`);
    if (!open(source[0], source[1])) return dist;
    dist[source[0]]![source[1]] = 0;
    const done = new Set<string>();
    for (;;) {
        let best: [number, number] | null = null;
        let bestDist = Infinity;
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                if (done.has(`${r}-${c}`)) continue;
                const d = dist[r]?.[c] ?? Infinity;
                if (d < bestDist) {
                    bestDist = d;
                    best = [r, c];
                }
            }
        }
        if (!best) break;
        done.add(`${best[0]}-${best[1]}`);
        for (const [dr, dc] of [
            [-1, 0],
            [1, 0],
            [0, -1],
            [0, 1],
        ] as Array<[number, number]>) {
            const nr = best[0] + dr;
            const nc = best[1] + dc;
            if (!open(nr, nc)) continue;
            const candidate = bestDist + cost(nr, nc);
            if (candidate < (dist[nr]?.[nc] ?? Infinity)) dist[nr]![nc] = candidate;
        }
    }
    return dist;
}

function finalDistances(frames: Frame[]): number[][] {
    const last = frames[frames.length - 1] as Frame;
    const raw = JSON.parse(String(last.meta.distances)) as number[][];
    return raw.map((row) => row.map((value) => (value === -1 ? Infinity : value)));
}

describe("Fast Sweeping", () => {
    it("emits well-formed frames covering every pseudocode line", () => {
        checkFrames([...mod.run(mod.defaultInput)]);
    });

    it("matches Dijkstra on the default grid", () => {
        const input = mod.defaultInput as { rows: number; cols: number; walls: Array<[number, number]>; source: [number, number] };
        const frames = [...mod.run(input)];
        const got = finalDistances(frames);
        const expected = dijkstra(input.rows, input.cols, input.walls, input.source);
        expect(got).toEqual(expected);
        expect(Boolean((frames[frames.length - 1] as Frame).meta.converged)).toBe(true);
    });

    it("matches Dijkstra on an empty grid, a weighted grid, and an enclosed region", () => {
        const cases = [
            { rows: 3, cols: 3, walls: [] as Array<[number, number]>, source: [0, 0] as [number, number] },
            {
                rows: 4,
                cols: 5,
                walls: [] as Array<[number, number]>,
                source: [2, 3] as [number, number],
                weights: [
                    [1, 2, 1, 1, 3],
                    [2, 1, 4, 1, 2],
                    [1, 3, 1, 2, 1],
                    [4, 1, 2, 1, 1],
                ],
            },
            {
                rows: 4,
                cols: 4,
                walls: [
                    [1, 1],
                    [1, 2],
                    [2, 1],
                ] as Array<[number, number]>,
                source: [0, 0] as [number, number],
            },
        ];
        for (const task of cases) {
            const frames = [...mod.run(task)];
            const got = finalDistances(frames);
            const expected = dijkstra(task.rows, task.cols, task.walls, task.source, task.weights);
            expect(got).toEqual(expected);
        }
    });

    it("is deterministic for the same input", () => {
        const a = JSON.stringify([...mod.run(mod.defaultInput)]);
        const b = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(a).toBe(b);
    });
});
