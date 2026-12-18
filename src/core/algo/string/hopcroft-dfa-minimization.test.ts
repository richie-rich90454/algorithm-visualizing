/**
 * hopcroft-dfa-minimization.test.ts – Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./hopcroft-dfa-minimization";

describe("Hopcroft Minimization", () => {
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

    it("agrees with an independent distinguishing-string oracle", () => {
        const delta: Record<number, Record<string, number>> = {
            0: { a: 1, b: 0 },
            1: { a: 3, b: 0 },
            2: { a: 3, b: 0 },
            3: { a: 3, b: 0 },
        };
        const accepting = new Set([3]);
        const states = [0, 1, 2, 3];
        const distinguishable = (p: number, q: number): boolean => {
            const seen = new Set<string>();
            const queue: Array<[number, number]> = [[p, q]];
            while (queue.length > 0) {
                const [x, y] = queue.pop() as [number, number];
                const key = `${x},${y}`;
                if (seen.has(key)) continue;
                seen.add(key);
                if (accepting.has(x) !== accepting.has(y)) return true;
                for (const symbol of ["a", "b"]) {
                    queue.push([delta[x]?.[symbol] ?? 0, delta[y]?.[symbol] ?? 0]);
                }
            }
            return false;
        };
        let classes = 0;
        states.forEach((state, index) => {
            if (!states.slice(0, index).some((other) => !distinguishable(other, state)))
                classes += 1;
        });
        const last = [...mod.run(mod.defaultInput)].pop();
        expect(last?.meta["blocks"]).toBe(classes);
    });
});
