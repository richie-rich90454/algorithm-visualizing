/**
 * waxman-model.test.ts – Property checks for the Waxman model.
 *
 * The oracle replays the PRNG independently, recomputes every probability from
 * the reported coordinates, and verifies each kept/rejected decision.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import waxman from "./waxman-model";

const input = waxman.defaultInput as { n: number; alpha: number; beta: number; seed: number };

function mulberry32(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function pointsOf(frame: VisualFrame): Map<string, [number, number]> {
    const result = new Map<string, [number, number]>();
    for (const entry of (frame.meta.points as string[] | undefined) ?? []) {
        const match = /^([^:]+):\(([\d.]+),([\d.]+)\)$/.exec(entry);
        if (match) {
            result.set(match[1] ?? "", [Number(match[2]), Number(match[3])]);
        }
    }
    return result;
}

function collect(custom: unknown = input): VisualFrame[] {
    return [...waxman.run(custom)];
}

describe("Waxman Model", () => {
    it("matches an independent replay of the sampled decisions", () => {
        const frames = collect();
        const points = pointsOf(frames[0] as VisualFrame);
        const labels = [...points.keys()].sort();
        const random = mulberry32(input.seed);
        // The module draws two coordinates per vertex first.
        for (const label of labels) {
            expect(points.get(label)?.[0]).toBeCloseTo(random(), 2);
            expect(points.get(label)?.[1]).toBeCloseTo(random(), 2);
        }
        const pairs: Array<[string, string]> = [];
        for (let i = 0; i < labels.length; i += 1) {
            for (let j = i + 1; j < labels.length; j += 1) {
                pairs.push([labels[i] ?? "", labels[j] ?? ""]);
            }
        }
        const decisions = new Map<string, VisualFrame>();
        for (const frame of frames) {
            if (typeof frame.meta.kept === "boolean" && typeof frame.meta.pair === "string") {
                decisions.set(frame.meta.pair, frame);
            }
        }
        let kept = 0;
        for (const [u, v] of pairs) {
            const frame = decisions.get(`${u}-${v}`);
            expect(frame).toBeDefined();
            const draw = random();
            expect(draw).toBeCloseTo(frame?.meta.draw as number, 12);
            const expectedKeep = draw < (frame?.meta.probability as number);
            expect(frame?.meta.kept).toBe(expectedKeep);
            if (expectedKeep) {
                kept += 1;
            }
        }
        expect(frames.at(-1)?.meta.edgeCount).toBe(kept);
    });

    it("recomputes every reported probability from the coordinates", () => {
        const frames = collect();
        const points = pointsOf(frames[0] as VisualFrame);
        const labels = [...points.keys()].sort();
        let longest = 0;
        for (let i = 0; i < labels.length; i += 1) {
            for (let j = i + 1; j < labels.length; j += 1) {
                const a = points.get(labels[i] ?? "") ?? [0, 0];
                const b = points.get(labels[j] ?? "") ?? [0, 0];
                longest = Math.max(longest, Math.hypot(a[0] - b[0], a[1] - b[1]));
            }
        }
        for (const frame of frames) {
            if (
                typeof frame.meta.probability !== "number" ||
                typeof frame.meta.distance !== "number"
            ) {
                continue;
            }
            const expected =
                input.beta *
                Math.exp(-(frame.meta.distance as number) / (input.alpha * (longest || 1)));
            expect(frame.meta.probability).toBeCloseTo(expected, 2);
        }
    });

    it("produces the empty graph when β = 0", () => {
        const frames = collect({ ...input, beta: 0 });
        expect(frames.at(-1)?.meta.edgeCount).toBe(0);
    });

    it("emits well-formed frames", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(1);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(typeof frame.description).toBe("string");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(waxman.pseudocode?.length ?? 0);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect(new Set(frames.map((frame) => frame.codeLineNumber))).toEqual(
            new Set((waxman.pseudocode ?? []).map((_, i) => i)),
        );
    });

    it("terminates and is deterministic", () => {
        const frames = collect();
        expect(frames.length).toBeLessThan(500);
        expect(JSON.stringify(frames)).toBe(JSON.stringify(collect()));
    });
});
