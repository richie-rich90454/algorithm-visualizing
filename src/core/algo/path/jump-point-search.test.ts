import { describe, expect, it } from "vitest";
import mod from "./jump-point-search";

type Input = {
    size?: number;
    wall?: number;
    gap?: [number, number];
    start?: [number, number];
    goal?: [number, number];
};

/** Independent BFS shortest distance on the same grid. */
function bfsOptimal(input: Input): number {
    const size = input.size ?? 5;
    const wall = input.wall ?? 2;
    const gap = input.gap ?? [2, 2];
    const [sx, sy] = input.start ?? [0, 2];
    const [gx, gy] = input.goal ?? [4, 2];
    const blocked = (x: number, y: number): boolean =>
        x < 0 ||
        y < 0 ||
        x >= size ||
        y >= size ||
        (x === wall && !(wall === gap[0] && y === gap[1]));
    if (blocked(sx, sy) || blocked(gx, gy)) return -1;
    const dist = new Map<string, number>([[`${sx},${sy}`, 0]]);
    const queue: Array<[number, number]> = [[sx, sy]];
    for (let head = 0; head < queue.length; head += 1) {
        const [x, y] = queue[head] as [number, number];
        if (x === gx && y === gy) return dist.get(`${x},${y}`) as number;
        for (const [dx, dy] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
        ] as Array<[number, number]>) {
            const nx = x + dx;
            const ny = y + dy;
            if (blocked(nx, ny)) continue;
            const key = `${nx},${ny}`;
            if (dist.has(key)) continue;
            dist.set(key, (dist.get(`${x},${y}`) as number) + 1);
            queue.push([nx, ny]);
        }
    }
    return -1;
}

describe("Jump Point Search", () => {
    it("yields at least one frame", () => {
        const generator = mod.run(mod.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("matches an independent BFS oracle", () => {
        const cases: Input[] = [
            {},
            { goal: [4, 4] },
            { start: [0, 0], goal: [4, 4] },
            { size: 6, wall: 3, gap: [1, 4], start: [0, 0], goal: [5, 5] },
        ];
        for (const input of cases) {
            const final = [...mod.run(input)].at(-1);
            expect(final).toBeDefined();
            expect(Number(final?.meta.cost)).toBe(bfsOptimal(input));
        }
    });
});
