/** cancer-screening-dp.test.ts - Correctness against exhaustive policy enumeration. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./cancer-screening-dp";

interface Input {
    horizon: number;
    incidence: number;
    progression: number;
    sensitivity: number;
    mortalityEarly: number;
    mortalityLate: number;
    screenCost: number;
    earlyCost: number;
    lateCost: number;
}

const QUALITY = [1, 0.95, 0.9, 0.6, 0];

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
    });
    for (let line = 0; line < pc.length; line += 1) expect(seen.has(line)).toBe(true);
}

function reward(input: Input, state: number, screen: boolean): number {
    const base = (QUALITY[state] ?? 0) - (state === 2 ? input.earlyCost : state === 3 ? input.lateCost : 0);
    return screen ? base - input.screenCost : base;
}

function next(input: Input, state: number, screen: boolean): number[] {
    const p = [0, 0, 0, 0, 0];
    if (state === 4) p[4] = 1;
    else if (state === 0) {
        p[0] = 1 - input.incidence;
        p[1] = input.incidence;
    } else if (state === 1) {
        if (screen) {
            p[2] = input.sensitivity;
            p[3] = (1 - input.sensitivity) * input.progression;
            p[1] = (1 - input.sensitivity) * (1 - input.progression);
        } else {
            p[3] = input.progression;
            p[1] = 1 - input.progression;
        }
    } else if (state === 2) {
        p[4] = input.mortalityEarly;
        p[2] = 1 - input.mortalityEarly;
    } else {
        p[4] = input.mortalityLate;
        p[3] = 1 - input.mortalityLate;
    }
    return p;
}

/** Oracle for small horizons: enumerate every deterministic policy and score it exactly. */
function bestPolicy(input: Input): number {
    const states = 5;
    let best = Number.NEGATIVE_INFINITY;
    for (let mask = 0; mask < (1 << (input.horizon * states)); mask += 1) {
        const value = (t: number, s: number): number => {
            if (t === input.horizon) return 0;
            const screen = ((mask >> (t * states + s)) & 1) === 1;
            const p = next(input, s, screen);
            return reward(input, s, screen) + p.reduce((sum, q, ns) => sum + q * value(t + 1, ns), 0);
        };
        best = Math.max(best, value(0, 0));
    }
    return best;
}

/** Oracle for the default horizon: memoized backward recursion written independently of the module. */
function backward(input: Input): number {
    const memo = new Map<string, number>();
    const value = (t: number, s: number): number => {
        if (t === input.horizon) return 0;
        const key = `${t},${s}`;
        const cached = memo.get(key);
        if (cached !== undefined) return cached;
        const score = (screen: boolean): number => {
            const p = next(input, s, screen);
            return reward(input, s, screen) + p.reduce((sum, q, ns) => sum + q * value(t + 1, ns), 0);
        };
        const result = Math.max(score(false), score(true));
        memo.set(key, result);
        return result;
    };
    return value(0, 0);
}

describe("Cancer Screening MDP", () => {
    const input = mod.defaultInput as Input;

    it("matches exhaustive policy enumeration on a short horizon", () => {
        const short: Input = { ...input, horizon: 2 };
        const fs = frames(short);
        shapes(fs);
        expect(fs[fs.length - 1]?.meta["answer"]).toBeCloseTo(bestPolicy(short), 9);
    });

    it("matches backward recursion on the default horizon", () => {
        const fs = frames(input);
        expect(fs[fs.length - 1]?.meta["answer"]).toBeCloseTo(backward(input), 9);
    });

    it("reports screening years inside the horizon", () => {
        const fs = frames(input);
        const years = fs[fs.length - 1]?.meta["screenYears"] as number[];
        expect(Array.isArray(years)).toBe(true);
        expect(years.every((t) => t >= 0 && t < input.horizon)).toBe(true);
    });

    it("never screens a dead patient", () => {
        const fs = frames(input);
        const deadScreenFrames = fs.filter((f) => f.meta["state"] === 4 && f.meta["screen"] === true);
        expect(deadScreenFrames.length).toBe(0);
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
