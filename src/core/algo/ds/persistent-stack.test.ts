/**
 * persistent-stack.test.ts - Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./persistent-stack";

describe("PersistentStack", () => {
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

    it("keeps every version readable after branching", () => {
        const input = mod.defaultInput as { pushes: number[]; branchFrom: number };
        const chains: number[][] = [];
        for (const value of input.pushes) {
            chains.push([value, ...(chains[chains.length - 1] ?? [])]);
        }
        chains.push([99, ...(chains[input.branchFrom] ?? [])]);
        const last = [...mod.run(mod.defaultInput)].at(-1)!;
        expect(last.description).toBe(
            `Versions read [${chains.map((chain) => `[${chain.join(",")}]`).join(" ")}].`,
        );
    });
});
