/**
 * alpha-shapes.test.ts – Minimum viable test.
 */
import { describe, expect, it } from "vitest";
import alpha from "./alpha-shapes";

describe("AlphaShapes", () => {
    it("yields at least one frame", () => {
        const generator = alpha.run(alpha.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("keeps every convex-hull edge for a large alpha and nothing at alpha zero", () => {
        const points: Array<[number, number]> = [
            [0, 0],
            [2, 0],
            [1, 1],
            [3, 1],
            [0, 2],
            [2, 2],
        ];
        // Independent monotone-chain hull.
        const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
        const cross = (o: [number, number], a: [number, number], b: [number, number]) =>
            (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
        const build = (list: Array<[number, number]>): Array<[number, number]> => {
            const chain: Array<[number, number]> = [];
            for (const p of list) {
                while (
                    chain.length >= 2 &&
                    cross(chain[chain.length - 2]!, chain[chain.length - 1]!, p) <= 0
                )
                    chain.pop();
                chain.push(p);
            }
            chain.pop();
            return chain;
        };
        const hull = [...build(sorted), ...build([...sorted].reverse())];

        const lastOf = (radius: number) => {
            const frames = [...alpha.run({ points, alpha: radius })];
            return frames[frames.length - 1]!;
        };
        const edges = (lastOf(100).meta.edges as string[]).map((edge) =>
            edge
                .split("-")
                .map(Number)
                .sort((x, y) => x - y)
                .join("-"),
        );
        for (let i = 0; i < hull.length; i += 1) {
            const a = points.indexOf(hull[i]!);
            const b = points.indexOf(hull[(i + 1) % hull.length]!);
            expect(edges).toContain([Math.min(a, b), Math.max(a, b)].join("-"));
        }
        expect((lastOf(0).meta.edges as string[]).length).toBe(0);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = alpha.run(alpha.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
});
