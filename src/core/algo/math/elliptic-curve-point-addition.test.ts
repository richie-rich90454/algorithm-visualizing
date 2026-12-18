import { describe, expect, it } from "vitest";
import mod from "./elliptic-curve-point-addition";
describe("EllipticCurvePointAddition", () => {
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
    it("adds points with an independent chord-and-tangent computation", () => {
        const p = 17;
        const onCurve = (x: number, y: number): boolean =>
            (((y * y - (x * x * x + 2 * x + 2)) % p) + p) % p === 0;
        const inv = (a: number): number => {
            for (let i = 1; i < p; i += 1) if (((((a % p) + p) % p) * i) % p === 1) return i;
            return 0;
        };
        const add = (P: [number, number], Q: [number, number]): [number, number] => {
            const lam =
                P[0] === Q[0] && P[1] === Q[1]
                    ? ((3 * P[0] * P[0] + 2) * inv(2 * P[1])) % p
                    : ((((Q[1] - P[1]) * inv(Q[0] - P[0])) % p) + p) % p;
            const x = (((lam * lam - P[0] - Q[0]) % p) + p) % p;
            const y = (((lam * (P[0] - x) - P[1]) % p) + p) % p;
            return [x, y];
        };
        const cases: Array<[[number, number], [number, number]]> = [
            [
                [5, 1],
                [6, 3],
            ],
            [
                [5, 1],
                [5, 1],
            ],
            [
                [0, 6],
                [3, 1],
            ],
        ];
        for (const [P, Q] of cases) {
            expect(onCurve(...P)).toBe(true);
            expect(onCurve(...Q)).toBe(true);
            const expected = add(P, Q);
            const frames = [...mod.run({ px: P[0], py: P[1], qx: Q[0], qy: Q[1] })];
            const meta = frames[frames.length - 1]?.meta as Record<string, number>;
            expect(meta["rx"]).toBe(expected[0]);
            expect(meta["ry"]).toBe(expected[1]);
            expect(onCurve(meta["rx"] as number, meta["ry"] as number)).toBe(true);
        }
        const infinity = [...mod.run({ px: 5, py: 1, qx: 5, qy: 16 })].at(-1);
        expect(infinity?.meta["infinity"]).toBe(true);
    });
});
