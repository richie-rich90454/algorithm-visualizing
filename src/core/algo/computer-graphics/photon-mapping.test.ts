/**
 * photon-mapping.test.ts - Independent ray replay, photon conservation, kernel
 * sum, shadow geometry, truncated-Cauchy goodness of fit, frame shape,
 * coverage, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./photon-mapping";
import type { VisualFrame } from "@/types";

interface Occluder {
    x1: number;
    x2: number;
    y: number;
}

interface Input {
    light: [number, number];
    photons: number;
    radius: number;
    bins: number;
    seed: number;
    occluder: Occluder | null;
}

const input = mod.defaultInput as Input;

function framesOf(value: unknown = input): VisualFrame[] {
    return [...mod.run(value)];
}

function finalMeta(value: unknown = input): Record<string, unknown> {
    return framesOf(value).at(-1)!.meta as Record<string, unknown>;
}

/** Independent ray cast against the floor segment and the occluder segment. */
function replay(light: [number, number], occluder: Occluder | null, angle: number): number {
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    let floorT = Number.POSITIVE_INFINITY;
    let floorX = -1;
    if (dy < 0) {
        const t = -light[1] / dy;
        const x = light[0] + t * dx;
        if (t > 0 && x >= 0 && x <= 1) {
            floorT = t;
            floorX = x;
        }
    }
    if (occluder && dy !== 0) {
        const t = (occluder.y - light[1]) / dy;
        const x = light[0] + t * dx;
        if (t > 0 && t < floorT && x >= occluder.x1 && x <= occluder.x2) return -1;
    }
    return floorX;
}

describe("Photon mapping", () => {
    it("replays every traced ray from its recorded angle", () => {
        const meta = finalMeta();
        const angles = meta["angles"] as number[];
        const hits = meta["hits"] as number[];
        expect(angles.length).toBe(input.photons);
        angles.forEach((angle, index) => {
            const expected = replay(input.light, input.occluder, angle);
            if (expected < 0) expect(hits[index]).toBe(-1);
            else expect(hits[index] as number).toBeCloseTo(expected, 8);
        });
    });

    it("conserves photons and deposits equal power in the bins", () => {
        const meta = finalMeta();
        const hits = meta["hits"] as number[];
        const stored = meta["stored"] as number[];
        const bins = meta["bins"] as number[];
        const power = meta["power"] as number;
        expect(stored.length + Number(meta["blocked"]) + Number(meta["escaped"])).toBe(input.photons);
        expect(stored.length).toBe(hits.filter((x) => x >= 0).length);
        stored.forEach((x, index) => expect(x).toBeCloseTo(hits.filter((hit) => hit >= 0)[index] as number, 8));
        const total = bins.reduce((sum, value) => sum + value, 0);
        expect(total).toBeCloseTo(stored.length * power, 9);
        for (const x of stored) expect(x).toBeGreaterThanOrEqual(0);
        for (const x of stored) expect(x).toBeLessThanOrEqual(1);
    });

    it("recomputes every kernel estimate from the stored photons", () => {
        const meta = finalMeta();
        const stored = meta["stored"] as number[];
        const queries = meta["queries"] as number[];
        const estimates = meta["estimates"] as number[];
        const power = meta["power"] as number;
        queries.forEach((query, index) => {
            const total = stored.filter((x) => Math.abs(x - query) <= input.radius).reduce((sum) => sum + power, 0);
            expect(estimates[index] as number).toBeCloseTo(total / (2 * input.radius), 9);
        });
    });

    it("never stores a photon whose path crosses the occluder", () => {
        const stored = finalMeta()["stored"] as number[];
        const occluder = input.occluder as Occluder;
        const [lx, ly] = input.light;
        for (const x of stored) {
            const t = (occluder.y - ly) / (0 - ly);
            const crossing = lx + t * (x - lx);
            expect(crossing >= occluder.x1 && crossing <= occluder.x2).toBe(false);
        }
    });

    it("matches a truncated Cauchy law when there is no occluder", () => {
        const value = { ...input, occluder: null, photons: 1024 };
        const stored = (finalMeta(value)["stored"] as number[]).slice().sort((a, b) => a - b);
        expect(stored.length).toBeGreaterThan(100);
        const [lx, ly] = input.light;
        const rawCdf = (x: number): number => 0.5 + Math.atan((x - lx) / ly) / Math.PI;
        const low = rawCdf(0);
        const high = rawCdf(1);
        const cdf = (x: number): number => (rawCdf(x) - low) / (high - low);
        let statistic = 0;
        stored.forEach((x, index) => {
            statistic = Math.max(statistic, Math.abs((index + 1) / stored.length - cdf(x)));
            statistic = Math.max(statistic, Math.abs(cdf(x) - index / stored.length));
        });
        expect(statistic).toBeLessThan(0.08);
    });

    it("emits well-formed array frames covering every pseudocode line", () => {
        const frames = framesOf();
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        for (const [index, frame] of frames.entries()) {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("array");
            expect(frame.entities.length).toBe(input.bins);
            expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber as number);
        }
        expect([...seen].sort((a, b) => a - b)).toEqual(lines.map((_, index) => index));
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(framesOf())).toBe(JSON.stringify(framesOf()));
        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
