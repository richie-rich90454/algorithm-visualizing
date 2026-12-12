/**
 * binomial-tree-option-pricing.test.ts - Independent terminal-sum oracle,
 * put/call checks, frame shape, pseudocode coverage, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./binomial-tree-option-pricing";

interface Params {
    spot: number;
    up: number;
    down: number;
    rate: number;
    steps: number;
    strike: number;
    kind: "call" | "put";
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

function binomial(n: number, k: number): number {
    let result = 1;
    for (let i = 0; i < k; i += 1) {
        result = (result * (n - i)) / (i + 1);
    }
    return result;
}

/** Independent oracle: sum over terminal states, no lattice recurrence. */
function oracle({ spot, up, down, rate, steps, strike, kind }: Params): number {
    const p = (1 + rate - down) / (up - down);
    let expected = 0;
    for (let j = 0; j <= steps; j += 1) {
        const terminal = spot * Math.pow(up, j) * Math.pow(down, steps - j);
        const payoff = kind === "call" ? Math.max(terminal - strike, 0) : Math.max(strike - terminal, 0);
        expected += binomial(steps, j) * Math.pow(p, j) * Math.pow(1 - p, steps - j) * payoff;
    }
    return expected / Math.pow(1 + rate, steps);
}

const DEFAULT: Params = {
    spot: 100,
    up: 1.2,
    down: 0.8,
    rate: 0.05,
    steps: 4,
    strike: 100,
    kind: "call",
};

describe("BinomialTreeOptionPricing", () => {
    it("matches the independent terminal-sum oracle for a call", () => {
        const frames = collect(DEFAULT);
        const last = frames[frames.length - 1];
        expect(last?.meta["price"]).toBeCloseTo(oracle(DEFAULT), 8);
    });

    it("matches the oracle for a put and for one step", () => {
        const put: Params = { ...DEFAULT, kind: "put", steps: 3 };
        const putFrames = collect(put);
        expect(putFrames[putFrames.length - 1]?.meta["price"]).toBeCloseTo(oracle(put), 8);

        const one: Params = { ...DEFAULT, steps: 1 };
        const oneFrames = collect(one);
        expect(oneFrames[oneFrames.length - 1]?.meta["price"]).toBeCloseTo(oracle(one), 8);
        expect(oracle(one)).toBeCloseTo(11.9047619, 6);
    });

    it("emits well-formed tree frames covering every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("tree");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((e) => e.id));
            for (const entity of frame.entities) {
                expect(entity.type).toBe("node");
            }
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        }
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode!.map((_, i) => i));
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        expect(first.length).toBeGreaterThan(0);
        expect(first.length).toBeLessThan(100);
        expect(first).toEqual(collect(mod.defaultInput));
    });
});
