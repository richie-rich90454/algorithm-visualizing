import { describe, expect, it } from "vitest";
import mod from "./elgamal-encryption-toy";
describe("ElgamalEncryptionToy", () => {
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
    it("decrypts to the message with plain modular arithmetic", () => {
        const cases = [
            { p: 11, g: 2, x: 3, m: 5, k: 4 },
            { p: 23, g: 5, x: 6, m: 7, k: 9 },
        ];
        const pow = (b: number, e: number, m: number): number => {
            let r = 1;
            for (let i = 0; i < e; i += 1) r = (r * b) % m;
            return r;
        };
        const inv = (a: number, m: number): number => {
            for (let i = 1; i < m; i += 1) if ((a * i) % m === 1) return i;
            return 0;
        };
        for (const task of cases) {
            const frames = [...mod.run(task)];
            const meta = frames[frames.length - 1]?.meta as Record<string, number>;
            const h = pow(task.g, task.x, task.p);
            const c1 = pow(task.g, task.k, task.p);
            const c2 = (task.m * pow(h, task.k, task.p)) % task.p;
            const expected = (c2 * inv(pow(c1, task.x, task.p), task.p)) % task.p;
            expect(meta["dec"]).toBe(expected);
            expect(expected).toBe(task.m);
        }
    });
});
