/** revenue-management-bid-price-dp.test.ts - Correctness against exhaustive policy enumeration. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./revenue-management-bid-price-dp";

interface Input {
    capacity: number;
    periods: number;
    fare: number;
    arrival: number;
}

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function shapes(fs: VisualFrame[]): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    const seen = new Set<number>();
    fs.forEach((f, i) => {
        expect(f.stepNumber).toBe(i);
        expect(f.layout).toBe("grid");
        expect(f.description.length).toBeGreaterThanOrEqual(10);
        expect(f.codeLineNumber ?? 0).toBeLessThan(pc.length);
        seen.add(f.codeLineNumber ?? 0);
        expect(f.entities.length).toBeGreaterThan(0);
        expect(f.entities.every((e) => e.type === "cell")).toBe(true);
        expect(f.meta).toBeDefined();
    });
    for (let line = 0; line < pc.length; line += 1) expect(seen.has(line)).toBe(true);
}

/**
 * Independent oracle: enumerate every deterministic accept/reject policy over
 * the (period, seats) states and score it by exact expectation. This never
 * solves the Bellman equation; it just tries all policies.
 */
function bestPolicy(input: Input): number {
    const stride = input.capacity + 1;
    const states = input.periods * stride;
    let best = Number.NEGATIVE_INFINITY;
    for (let mask = 0; mask < (1 << states); mask += 1) {
        const value = (t: number, c: number): number => {
            if (t === input.periods) return 0;
            const reject = value(t + 1, c);
            if (c === 0) return reject;
            const accept = input.fare + value(t + 1, c - 1);
            const take = ((mask >> (t * stride + c)) & 1) === 1;
            return (1 - input.arrival) * reject + input.arrival * (take ? accept : reject);
        };
        best = Math.max(best, value(0, input.capacity));
    }
    return best;
}

/** Plain recursion without memoization, used as a second oracle for larger inputs. */
function recursiveValue(input: Input): number {
    const value = (t: number, c: number): number => {
        if (t === input.periods) return 0;
        const reject = value(t + 1, c);
        if (c === 0) return reject;
        const accept = input.arrival * (input.fare + value(t + 1, c - 1))
            + (1 - input.arrival) * reject;
        return Math.max(reject, accept);
    };
    return value(0, input.capacity);
}

describe("Revenue Management Bid Price DP", () => {
    const input = mod.defaultInput as Input;

    it("matches exhaustive policy enumeration on a small instance", () => {
        const small: Input = { capacity: 2, periods: 3, fare: 100, arrival: 0.6 };
        const fs = frames(small);
        shapes(fs);
        expect(fs[fs.length - 1]?.meta["answer"]).toBeCloseTo(bestPolicy(small), 9);
    });

    it("matches plain recursion on the default instance", () => {
        const fs = frames(input);
        shapes(fs);
        expect(fs[fs.length - 1]?.meta["answer"]).toBeCloseTo(recursiveValue(input), 9);
    });

    it("reports a nonnegative bid price and a policy of the right length", () => {
        const fs = frames(input);
        const final = fs[fs.length - 1];
        expect(Number(final?.meta["bidPrice"])).toBeGreaterThanOrEqual(0);
        expect((final?.meta["plan"] as string[]).length).toBe(input.periods);
    });

    it("handles a zero arrival probability and a single seat", () => {
        const quiet: Input = { capacity: 1, periods: 2, fare: 10, arrival: 0 };
        const fs = frames(quiet);
        expect(fs[fs.length - 1]?.meta["answer"]).toBeCloseTo(recursiveValue(quiet), 9);
    });

    it("terminates cleanly and is deterministic", () => {
        const g = mod.run(mod.defaultInput);
        let count = 0;
        for (const _f of g) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(g.next().done).toBe(true);
        expect(JSON.stringify(frames(input))).toBe(JSON.stringify(frames(input)));
    });
});
