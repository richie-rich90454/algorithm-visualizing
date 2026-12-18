import { describe, expect, it } from "vitest";
import mod from "./theta-star-any-angle";

describe("Theta* (Any-Angle)", () => {
    it("yields at least one frame", () => {
        const generator = mod.run(mod.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("returns a path whose polyline length matches the reported cost", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const last = frames[frames.length - 1] as { meta: Record<string, unknown> };
        const path = String(last.meta["path"]).split("→");
        expect(path[0]).toBe("0,2");
        expect(path[path.length - 1]).toBe("4,2");
        let length = 0;
        for (let i = 0; i + 1 < path.length; i += 1) {
            const [x1, y1] = (path[i] as string).split(",").map(Number) as [number, number];
            const [x2, y2] = (path[i + 1] as string).split(",").map(Number) as [number, number];
            length += Math.hypot(x2 - x1, y2 - y1);
        }
        expect(length).toBeCloseTo(Number(last.meta["cost"]), 9);
        const [sx, sy] = (path[0] as string).split(",").map(Number) as [number, number];
        const [gx, gy] = (path[path.length - 1] as string).split(",").map(Number) as [
            number,
            number,
        ];
        expect(length).toBeGreaterThanOrEqual(Math.hypot(gx - sx, gy - sy) - 1e-9);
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
});
