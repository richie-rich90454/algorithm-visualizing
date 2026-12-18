import { describe, expect, it } from "vitest";
import mod from "./dominators-lengauer-tarjan";

describe("Dominators (Lengauer–Tarjan)", () => {
    it("yields at least one frame", () => {
        const generator = mod.run(mod.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let frames = 0;
        let last: { description: string } | undefined;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            last = frame;
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
        // Independent oracle: A->{B,C}->D->E gives idom(D)=A and idom(E)=D.
        expect(last?.description).toContain("idom(D)=A");
        expect(last?.description).toContain("idom(E)=D");
    });
});
