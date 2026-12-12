/**
 * hausman-test.test.ts - Independent panel recomputation, decision behavior,
 * frame shape, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./hausman-test";
import type { VisualFrame } from "@/types";

interface PanelInput {
    x: number[][];
    y: number[][];
}

/** Straightforward independent recomputation on a flat list of triples. */
function reference(input: PanelInput) {
    const rows: Array<{ i: number; x: number; y: number }> = [];
    input.x.forEach((row, i) => row.forEach((x, t) => rows.push({ i, x, y: input.y[i]![t]! })));
    const entities = input.x.length;
    const periods = input.x[0]!.length;
    const total = rows.length;
    const xBar = input.x.map((row) => row.reduce((a, b) => a + b, 0) / row.length);
    const yBar = input.y.map((row) => row.reduce((a, b) => a + b, 0) / row.length);
    let sxxW = 0;
    let sxyW = 0;
    for (const row of rows) {
        const dx = row.x - xBar[row.i]!;
        const dy = row.y - yBar[row.i]!;
        sxxW += dx * dx;
        sxyW += dx * dy;
    }
    const betaFe = sxyW / sxxW;
    let sse = 0;
    for (const row of rows) {
        const e = row.y - yBar[row.i]! - betaFe * (row.x - xBar[row.i]!);
        sse += e * e;
    }
    const sigma2 = sse / (total - entities - 1);
    const mx = xBar.reduce((a, b) => a + b, 0) / entities;
    const my = yBar.reduce((a, b) => a + b, 0) / entities;
    let sxxB = 0;
    let sxyB = 0;
    for (let i = 0; i < entities; i += 1) {
        sxxB += (xBar[i]! - mx) ** 2;
        sxyB += (xBar[i]! - mx) * (yBar[i]! - my);
    }
    const betaB = sxyB / sxxB;
    let sseB = 0;
    for (let i = 0; i < entities; i += 1) {
        sseB += (yBar[i]! - my - betaB * (xBar[i]! - mx)) ** 2;
    }
    const sigma2B = sseB / (entities - 2);
    const sigma2A = Math.max(0, sigma2B - sigma2 / periods);
    const theta = 1 - Math.sqrt(sigma2 / (periods * sigma2A + sigma2));
    let sxxS = 0;
    let sxyS = 0;
    for (const row of rows) {
        const xs = row.x - theta * xBar[row.i]!;
        const ys = row.y - theta * yBar[row.i]!;
        sxxS += xs * xs;
        sxyS += xs * ys;
    }
    const betaRe = sxyS / sxxS;
    const varFe = sigma2 / sxxW;
    const varRe = sigma2 / sxxS;
    const statistic = (betaFe - betaRe) ** 2 / (varFe - varRe);
    return { betaFe, betaRe, theta, statistic };
}

function checkFrames(frames: VisualFrame[], observations: number): void {
    expect(frames.length).toBeGreaterThan(8);
    const seen = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(observations);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        seen.add(frame.codeLineNumber ?? -1);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(seen.has(line)).toBe(true);
    }
}

describe("Hausman Specification Test", () => {
    it("matches an independent panel computation", () => {
        const inputs: PanelInput[] = [
            mod.defaultInput as PanelInput,
            {
                x: [
                    [0, 1, 2],
                    [1, 2, 3],
                    [2, 3, 4],
                    [3, 4, 5],
                ],
                y: [
                    [1.1, 2.2, 2.9],
                    [2.2, 3.1, 4.2],
                    [2.8, 4.0, 5.1],
                    [4.2, 5.1, 6.0],
                ],
            },
        ];
        for (const input of inputs) {
            const frames = [...mod.run(input)];
            checkFrames(frames, input.x.length * input.x[0]!.length);
            const final = frames.at(-1)!.meta;
            const ref = reference(input);
            expect(Number(final["betaFe"])).toBeCloseTo(ref.betaFe, 10);
            expect(Number(final["betaRe"])).toBeCloseTo(ref.betaRe, 10);
            expect(Number(final["theta"])).toBeCloseTo(ref.theta, 10);
            expect(Number(final["statistic"])).toBeCloseTo(ref.statistic, 10);
            expect(Number(final["criticalValue"])).toBe(3.841);
            expect(Boolean(final["reject"])).toBe(ref.statistic > 3.841);
        }
    });

    it("rejects random effects when the entity effect is correlated with x", () => {
        const correlated = mod.defaultInput as PanelInput;
        const independent: PanelInput = {
            x: correlated.x,
            y: correlated.x.map((row) => row.map((x) => 2 * x)),
        };
        const a = [...mod.run(correlated)].at(-1)!.meta;
        const b = [...mod.run(independent)].at(-1)!.meta;
        expect(Boolean(a["reject"])).toBe(true);
        expect(Number(b["statistic"])).toBeLessThan(Number(a["statistic"]));
        expect(Number(a["theta"])).toBeGreaterThan(0);
        expect(Number(a["theta"])).toBeLessThanOrEqual(1);
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
