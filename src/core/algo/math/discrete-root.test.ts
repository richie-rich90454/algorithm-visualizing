/**
 * discrete-root.test.ts – Minimum viable test for Discrete Root.
 */

import { describe, expect, it } from "vitest";
import discreteRoot from "./discrete-root";

describe("DiscreteRoot", () => {
    it("yields at least one frame", () => {
        const generator = discreteRoot.run(discreteRoot.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = discreteRoot.run(discreteRoot.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("reports a root that satisfies the congruence", () => {
        const cases = [
            { a: 3, k: 7, p: 31 },
            { a: 3, k: 5, p: 31 },
            { a: -4, k: 5, p: 31 },
        ];
        for (const task of cases) {
            const frames = [...discreteRoot.run(task)];
            const root = Number(frames[frames.length - 1]?.meta["root"]);
            const target = ((task.a % task.p) + task.p) % task.p;
            if (root < 0) {
                for (let x = 0; x < task.p; x += 1) {
                    let pow = 1;
                    for (let e = 0; e < task.k; e += 1) pow = (pow * x) % task.p;
                    expect(pow).not.toBe(target);
                }
            } else {
                let pow = 1;
                for (let e = 0; e < task.k; e += 1) pow = (pow * root) % task.p;
                expect(pow).toBe(target);
            }
        }
    });
});
