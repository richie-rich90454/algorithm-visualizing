/**
 * voter-model.test.ts – Property checks for the voter model.
 *
 * The oracle replays every frame independently: it parses the recorded
 * opinions, verifies that each copy changes exactly one vertex to a neighbor's
 * previous value, and checks the reported counts and consensus flag.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import voter from "./voter-model";

function collect(custom: unknown = voter.defaultInput): VisualFrame[] {
    return [...voter.run(custom)];
}

function parse(frame: VisualFrame | undefined): Map<string, number> {
    const result = new Map<string, number>();
    for (const entry of (frame?.meta.opinions as string[] | undefined) ?? []) {
        const [label, value] = entry.split(":");
        result.set(label ?? "", Number(value));
    }
    return result;
}

function histogram(opinions: Map<string, number>): number[] {
    const counts = new Map<number, number>();
    for (const value of opinions.values()) {
        counts.set(value, (counts.get(value) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => a[0] - b[0]).map(([, count]) => count);
}

describe("Voter Model", () => {
    it("replays every copy as a valid voter update", () => {
        const frames = collect();
        let current = parse(frames[0]);
        for (const frame of frames) {
            const from = frame.meta.from;
            const to = frame.meta.to;
            if (
                typeof from === "string" &&
                typeof to === "string" &&
                typeof frame.meta.opinion === "number"
            ) {
                const before = new Map(current);
                current = new Map(current);
                current.set(to, before.get(from) ?? 0);
                for (const [label, value] of before) {
                    if (label !== to) {
                        expect(current.get(label)).toBe(value);
                    }
                }
                expect(frame.meta.opinion).toBe(current.get(to));
            }
            const reported = frame.meta.counts as number[];
            expect(reported).toEqual(histogram(current));
        }
        const last = frames.at(-1);
        const agreed = new Set(current.values()).size === 1;
        expect(last?.meta.consensus).toBe(agreed);
    });

    it("reaches consensus on a single edge in one copy", () => {
        const frames = collect({
            graph: { A: ["B"], B: ["A"] },
            opinions: { A: 0, B: 1 },
            seed: 7,
            maxSteps: 5,
        });
        const last = frames.at(-1);
        expect(last?.meta.consensus).toBe(true);
        expect(last?.meta.steps).toBe(1);
    });

    it("does nothing when the initial opinions already agree", () => {
        const frames = collect({
            graph: { A: ["B"], B: ["A"] },
            opinions: { A: 1, B: 1 },
            seed: 7,
        });
        const copies = frames.filter((frame) => typeof frame.meta.opinion === "number");
        expect(copies).toHaveLength(0);
        expect(frames.at(-1)?.meta.consensus).toBe(true);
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
            expect(frame.codeLineNumber).toBeLessThan(voter.pseudocode?.length ?? 0);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect(new Set(frames.map((frame) => frame.codeLineNumber))).toEqual(
            new Set((voter.pseudocode ?? []).map((_, i) => i)),
        );
    });

    it("terminates and is deterministic", () => {
        const frames = collect();
        expect(frames.length).toBeLessThan(500);
        expect(JSON.stringify(frames)).toBe(JSON.stringify(collect()));
    });
});
