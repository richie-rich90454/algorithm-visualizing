/**
 * ramanujan-sums.test.ts - Closed-form oracle, known identities, frame shape.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./ramanujan-sums";

function collect(generator: Generator<VisualFrame, void, unknown>): VisualFrame[] {
    const frames: VisualFrame[] = [];
    for (const frame of generator) {
        frames.push(frame);
        if (frames.length > 20000) throw new Error("generator did not terminate");
    }
    return frames;
}

function gcd(a: number, b: number): number {
    while (b !== 0) [a, b] = [b, a % b];
    return Math.abs(a);
}

function mobius(value: number): number {
    if (value === 1) return 1;
    let rest = value;
    let distinct = 0;
    for (let p = 2; p * p <= rest; p += 1) {
        if (rest % p !== 0) continue;
        rest /= p;
        distinct += 1;
        if (rest % p === 0) return 0;
    }
    if (rest > 1) distinct += 1;
    return distinct % 2 === 0 ? 1 : -1;
}

function phi(value: number): number {
    let result = 0;
    for (let a = 1; a <= value; a += 1) if (gcd(a, value) === 1) result += 1;
    return result;
}

/** Independent oracle: c_q(n) = mu(q/d) phi(q) / phi(q/d) with d = gcd(q, n). */
function oracle(n: number, q: number): number {
    const d = gcd(q, n);
    return (mobius(q / d) * phi(q)) / phi(q / d);
}

describe("RamanujanSums", () => {
    it("matches the closed-form oracle for every q", () => {
        const samples = [
            { n: 6, qMax: 12 },
            { n: 1, qMax: 10 },
            { n: 0, qMax: 8 },
            { n: 17, qMax: 9 },
        ];
        for (const sample of samples) {
            const frames = collect(mod.run(sample));
            const values = (frames.at(-1)?.meta["values"] as number[]) ?? [];
            for (let q = 1; q <= sample.qMax; q += 1) {
                expect(values[q - 1], `n ${sample.n} q ${q}`).toBe(oracle(sample.n, q));
            }
        }
    });

    it("satisfies c_q(0) = phi(q) and c_q(1) = mu(q)", () => {
        const zero = collect(mod.run({ n: 0, qMax: 8 }));
        const zeroValues = (zero.at(-1)?.meta["values"] as number[]) ?? [];
        zeroValues.forEach((value, index) => expect(value).toBe(phi(index + 1)));

        const one = collect(mod.run({ n: 1, qMax: 8 }));
        const oneValues = (one.at(-1)?.meta["values"] as number[]) ?? [];
        oneValues.forEach((value, index) => expect(value).toBe(mobius(index + 1)));
    });

    it("produces well-formed frames using every pseudocode line", () => {
        const frames = collect(mod.run(mod.defaultInput));
        const lineCount = mod.pseudocode?.length ?? 0;
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.edges).toEqual([]);
            expect(typeof frame.meta).toBe("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
        });
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < lineCount; line += 1) expect(used.has(line)).toBe(true);
    });

    it("terminates cleanly and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        const first = collect(generator);
        expect(generator.next().done).toBe(true);
        const second = collect(mod.run(mod.defaultInput));
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
