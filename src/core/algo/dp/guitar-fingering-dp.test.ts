/** guitar-fingering-dp.test.ts - Correctness against exhaustive fingerings. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./guitar-fingering-dp";

interface Input {
    frets: number[];
    strings: number[];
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
    });
    for (let line = 0; line < pc.length; line += 1) expect(seen.has(line)).toBe(true);
}

function allowed(fret: number): number[] {
    return fret === 0 ? [0] : [1, 2, 3, 4];
}

/** Try every legal finger assignment and keep the cheapest. */
function brute(frets: number[]): number {
    let best = Number.POSITIVE_INFINITY;
    const walk = (note: number, previousFinger: number, cost: number): void => {
        if (note === frets.length) {
            best = Math.min(best, cost);
            return;
        }
        const fret = frets[note] ?? 0;
        for (const finger of allowed(fret)) {
            if (note === 0) {
                walk(1, finger, cost + fret + finger);
            } else {
                const move = Math.abs(fret - (frets[note - 1] ?? 0));
                const change = finger === previousFinger ? 0 : 1;
                walk(note + 1, finger, cost + move + change);
            }
        }
    };
    walk(0, -1, 0);
    return best;
}

describe("Guitar Fingering DP", () => {
    const input = mod.defaultInput as Input;

    it("matches the exhaustive best fingering", () => {
        const fs = frames(input);
        shapes(fs);
        expect(fs[fs.length - 1]?.meta["bestCost"]).toBe(brute(input.frets));
    });

    it("handles an open string", () => {
        const fs = frames({ frets: [0, 2, 2], strings: [6, 5, 4] });
        shapes(fs);
        expect(fs[fs.length - 1]?.meta["bestCost"]).toBe(brute([0, 2, 2]));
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
