/**
 * patience-diff.test.ts – Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./patience-diff";
import type { VisualFrame } from "@/types";

describe("Patience Diff", () => {
    it("yields at least one frame", () => {
        const g = mod.run(mod.defaultInput);
        const f = g.next();
        expect(f.done).toBe(false);
        expect(Array.isArray((f.value as unknown as { entities: unknown }).entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const g = mod.run(mod.defaultInput);
        let n = 0;
        for (const fr of g) {
            expect(fr.entities.length).toBeGreaterThan(0);
            n += 1;
        }
        expect(n).toBeGreaterThan(0);
    });

    it("emits a script that turns a into b", () => {
        const cases: Array<[string[], string[]]> = [
            [
                ["a", "b", "c"],
                ["a", "c", "b"],
            ],
            [
                ["a", "b"],
                ["b", "a"],
            ],
            [["x"], []],
            [[], ["y", "z"]],
            [
                ["a", "b", "c", "d"],
                ["a", "c", "d", "b"],
            ],
        ];
        for (const [a, b] of cases) {
            const frames = [...mod.run({ a, b })];
            const ops = (frames[frames.length - 1] as VisualFrame).meta["ops"] as string[];
            const applied: string[] = [];
            let ai = 0;
            for (const op of ops) {
                const line = op.slice(1);
                if (op.startsWith("-")) {
                    expect(line).toBe(a[ai]);
                    ai += 1;
                } else if (op.startsWith("+")) {
                    applied.push(line);
                } else {
                    expect(line).toBe(a[ai]);
                    applied.push(line);
                    ai += 1;
                }
            }
            expect(ai).toBe(a.length);
            expect(applied).toEqual(b);
        }
    });
});
