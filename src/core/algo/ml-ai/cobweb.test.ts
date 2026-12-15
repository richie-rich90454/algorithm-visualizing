/**
 * cobweb.test.ts - Independent category utility, tree invariants, frame shape,
 * determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod, { categoryUtility } from "./cobweb";
import type { VisualFrame } from "@/types";

interface Input {
    instances: string[];
    depthLimit: number;
}

function checkFrames(frames: VisualFrame[]): void {
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        expect(ids.size).toBe(frame.entities.length);
        frame.edges.forEach((edge) => {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        });
    });
    const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(referenced.has(line)).toBe(true);
    }
}

describe("COBWEB Conceptual Clustering", () => {
    const input = mod.defaultInput as Input;

    it("computes category utility by its definition", () => {
        const parent = new Map([["a", 3], ["b", 1]]);
        const children = [new Map([["a", 2]]), new Map([["a", 1], ["b", 1]])];
        const parentScore = (3 / 4) ** 2 + (1 / 4) ** 2;
        const expected =
            (2 / 4) * (1 - parentScore) + (2 / 4) * ((1 / 2) ** 2 + (1 / 2) ** 2 - parentScore);
        expect(categoryUtility(children, parent)).toBeCloseTo(expected, 12);
    });

    it("keeps every level a full partition of the instances", () => {
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1];
        const totals = new Map<string, number>();
        final?.entities.forEach((entity) => totals.set(entity.id, Number(entity.metadata["total"])));
        const root = final?.entities[0];
        expect(Number(root?.metadata["total"])).toBe(input.instances.length);
        const childrenOf = new Map<string, string[]>();
        final?.edges.forEach((edge) => childrenOf.set(edge.sourceId, [...(childrenOf.get(edge.sourceId) ?? []), edge.targetId]));
        childrenOf.forEach((children, parent) => {
            const sum = children.reduce((total, id) => total + (totals.get(id) ?? 0), 0);
            expect(sum).toBe(totals.get(parent));
        });
        const leafSum = [...childrenOf.keys()].length;
        expect(leafSum).toBeGreaterThan(0);
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(input)]);
        const second = JSON.stringify([...mod.run(input)]);
        expect(first).toBe(second);
        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
