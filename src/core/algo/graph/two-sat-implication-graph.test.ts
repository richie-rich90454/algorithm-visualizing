import { describe, expect, it } from "vitest";
import mod from "./two-sat-implication-graph";

describe("2-SAT (Implication Graph)", () => {
    it("yields at least one frame", () => {
        const generator = mod.run(mod.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("returns a satisfying assignment (independent check)", () => {
        const clauses: Array<[string, string]> = [
            ["x0", "x1"],
            ["nx0", "x1"],
            ["nx0", "nx1"],
        ];
        const frames = [...mod.run({ clauses })];
        const last = frames[frames.length - 1]!;
        expect(last.meta.sat).toBe(true);
        const value = new Map<string, boolean>();
        for (const entity of last.entities) {
            if (entity.id === "node-x0" || entity.id === "node-x1") {
                value.set(entity.id.slice(5), entity.state === "sorted");
            }
        }
        const literal = (name: string): boolean =>
            name.startsWith("n") ? !value.get(name.slice(1)) : Boolean(value.get(name));
        for (const [a, b] of clauses) {
            expect(literal(a) || literal(b)).toBe(true);
        }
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
