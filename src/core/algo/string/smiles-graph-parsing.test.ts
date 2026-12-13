/** Hand-checked graphs, frame shape, determinism, and termination for SMILES. */
import { describe, expect, it } from "vitest";
import mod from "./smiles-graph-parsing";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage = true): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        frame.edges.forEach((edge) => {
            expect(frame.entities.some((entity) => entity.id === edge.sourceId)).toBe(true);
            expect(frame.entities.some((entity) => entity.id === edge.targetId)).toBe(true);
        });
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) {
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
    }
}

describe("SMILES Graph Parsing", () => {
    it("builds the default graph by hand", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const last = frames[frames.length - 1];
        expect(last?.meta["atoms"]).toBe(6);
        expect(last?.meta["bonds"]).toBe(6);
        expect(last?.meta["rings"]).toBe(1);
        expect(last?.meta["formula"]).toBe("C5O1");
    });

    it("parses a simple chain", () => {
        const frames = [...mod.run({ smiles: "CCO" })];
        checkFrames(frames, false);
        const last = frames[frames.length - 1];
        expect(last?.meta["atoms"]).toBe(3);
        expect(last?.meta["bonds"]).toBe(2);
        expect(last?.meta["rings"]).toBe(0);
    });

    it("always produces a simple graph", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const last = frames[frames.length - 1] as VisualFrame;
        const seen = new Set<string>();
        for (const edge of last.edges) {
            expect(edge.sourceId).not.toBe(edge.targetId);
            const key = [edge.sourceId, edge.targetId].sort().join("|");
            expect(seen.has(key)).toBe(false);
            seen.add(key);
        }
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second.map((f) => f.meta)).toEqual(first.map((f) => f.meta));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
