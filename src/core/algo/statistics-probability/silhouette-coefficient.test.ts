/**
 * silhouette-coefficient.test.ts - Independent distance and silhouette
 * recomputation, separation property, determinism, frame shape, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./silhouette-coefficient";
import type { VisualFrame } from "@/types";

const dist = (p: number[], q: number[]): number =>
    Math.sqrt(p.reduce((sum, value, i) => sum + (value - (q[i] ?? 0)) ** 2, 0));

function reference(points: number[][], labels: number[]) {
    const n = points.length;
    const a = Array<number>(n).fill(0);
    const b = Array<number>(n).fill(0);
    const s = Array<number>(n).fill(0);
    for (let i = 0; i < n; i += 1) {
        const own = Array.from({ length: n }, (_, j) => j).filter(
            (j) => j !== i && labels[j] === labels[i],
        );
        a[i] =
            own.length === 0
                ? 0
                : own.reduce((sum, j) => sum + dist(points[i]!, points[j]!), 0) / own.length;
        let nearest = Number.POSITIVE_INFINITY;
        for (const cluster of new Set(labels)) {
            if (cluster === labels[i]) {
                continue;
            }
            const members = Array.from({ length: n }, (_, j) => j).filter((j) => labels[j] === cluster);
            nearest = Math.min(
                nearest,
                members.reduce((sum, j) => sum + dist(points[i]!, points[j]!), 0) / members.length,
            );
        }
        b[i] = Number.isFinite(nearest) ? nearest : 0;
        const denom = Math.max(a[i]!, b[i]!);
        s[i] = own.length === 0 || denom === 0 ? 0 : (b[i]! - a[i]!) / denom;
    }
    return { a, b, s, overall: s.reduce((sum, value) => sum + value, 0) / n };
}

function checkFrames(frames: VisualFrame[], n: number): void {
    expect(frames.length).toBeGreaterThan(4);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(n);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber ?? -1);
    });
    expect(lines).toEqual(new Set(mod.pseudocode?.map((_, index) => index) ?? []));
}

describe("Silhouette Coefficient", () => {
    it("recomputes every per-point score from the points", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames, 8);
        const meta = frames[frames.length - 1]?.meta ?? {};
        const expected = reference(meta["points"] as number[][], meta["labels"] as number[]);
        const s = meta["sValues"] as number[];
        const a = meta["aValues"] as number[];
        const b = meta["bValues"] as number[];
        for (let i = 0; i < 8; i += 1) {
            expect(a[i]).toBeCloseTo(expected.a[i]!, 12);
            expect(b[i]).toBeCloseTo(expected.b[i]!, 12);
            expect(s[i]).toBeCloseTo(expected.s[i]!, 12);
        }
        expect(Number(meta["overall"])).toBeCloseTo(expected.overall, 12);
    });

    it("is near one for well-separated clusters and drops when labels are scrambled", () => {
        const good = Number([...mod.run(mod.defaultInput)].at(-1)?.meta["overall"]);
        expect(good).toBeGreaterThan(0.7);
        const scrambled = Number(
            [...mod.run({
                points: [
                    [0, 0],
                    [0, 1],
                    [1, 0],
                    [5, 5],
                    [5, 6],
                    [6, 5],
                ],
                labels: [0, 1, 0, 1, 0, 1],
            })].at(-1)?.meta["overall"],
        );
        expect(scrambled).toBeLessThan(good);
    });

    it("is deterministic", () => {
        const a = [...mod.run(mod.defaultInput)].at(-1)?.meta;
        const b = [...mod.run(mod.defaultInput)].at(-1)?.meta;
        expect(a).toEqual(b);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
