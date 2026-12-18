import { describe, expect, it } from "vitest";
import mod from "./louvain-community-detection";

describe("Louvain Community Detection", () => {
    it("converges to the two barbell triangles at the textbook modularity", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames.at(-1)!;
        const groups = new Map<string, string[]>();
        for (const entity of final.entities) {
            const key = String(entity.state);
            groups.set(key, [...(groups.get(key) ?? []), entity.label]);
        }
        expect([...groups.values()].map((group) => group.sort().join("")).sort()).toEqual([
            "ABC",
            "DEF",
        ]);
        const aggregate = [...frames]
            .reverse()
            .find((frame) => frame.meta.modularity !== undefined)!;
        // Q = 2 * (3/7 - (7/14)^2) for two triangles joined by one bridge edge.
        expect(Number(aggregate.meta.modularity)).toBeCloseTo(2 * (3 / 7 - 0.25), 2);
    });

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
});
