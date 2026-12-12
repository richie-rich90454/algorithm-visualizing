/**
 * hash-consing.test.ts – Oracle check, frame shape, termination, determinism.
 *
 * The oracle re-derives each request's structural string directly from the
 * input DAG, without using the interned ids, then groups requests by that
 * string. Equal strings must share an id and different strings must not.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./hash-consing";

interface NodeRequest {
    label: string;
    left: number | null;
    right: number | null;
}

const requests: NodeRequest[] = [
    { label: "f", left: null, right: null },
    { label: "x", left: null, right: null },
    { label: "g", left: 0, right: 1 },
    { label: "f", left: null, right: null },
    { label: "x", left: null, right: null },
    { label: "g", left: 3, right: 4 },
    { label: "h", left: 2, right: 5 },
];

function drain(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function structuralString(index: number): string {
    const request = requests[index];
    const left = request.left === null ? "-" : structuralString(request.left);
    const right = request.right === null ? "-" : structuralString(request.right);
    return `${request.label}(${left},${right})`;
}

describe("Hash Consing", () => {
    it("assigns ids exactly by structural equality", () => {
        const frames = drain({ nodes: requests });
        const byRequest = new Map<number, VisualFrame>();
        for (const frame of frames) {
            const request = frame.meta.request as number;
            if (request >= 0 && request < requests.length && frame.meta.id !== undefined) {
                byRequest.set(request, frame);
            }
        }
        const idForString = new Map<string, number>();
        requests.forEach((_, index) => {
            const frame = byRequest.get(index);
            expect(frame).toBeDefined();
            const text = structuralString(index);
            const id = frame?.meta.id as number;
            if (idForString.has(text)) expect(id).toBe(idForString.get(text));
            else idForString.set(text, id);
        });
        const ids = new Set(idForString.values());
        expect(ids.size).toBe(idForString.size);
        const last = frames[frames.length - 1];
        expect(last.meta.unique).toBe(idForString.size);
    });

    it("allocates on a miss and reuses on a hit", () => {
        const frames = drain({ nodes: requests });
        const hits = frames.filter((frame) => frame.meta.hit === true);
        const misses = frames.filter((frame) => frame.meta.hit === false);
        const distinct = new Set(requests.map((_, index) => structuralString(index))).size;
        expect(misses.length).toBe(distinct);
        expect(hits.length).toBe(requests.length - distinct);
        const seen = new Set<number>();
        for (const frame of misses) {
            const id = frame.meta.id as number;
            expect(seen.has(id)).toBe(false);
            seen.add(id);
        }
        for (const frame of hits) expect(seen.has(frame.meta.id as number)).toBe(true);
    });

    it("emits well-formed frames", () => {
        const frames = drain(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            for (const entity of frame.entities) {
                expect(["node", "edge", "cell", "bar", "character"]).toContain(entity.type);
                expect(typeof entity.metadata.row).toBe("number");
                expect(typeof entity.metadata.col).toBe("number");
            }
        });
    });

    it("references every pseudocode line", () => {
        const seen = new Set(drain(mod.defaultInput).map((frame) => frame.codeLineNumber));
        (mod.pseudocode ?? []).forEach((_, index) => expect(seen.has(index)).toBe(true));
    });

    it("is deterministic", () => {
        expect(drain(mod.defaultInput)).toEqual(drain(mod.defaultInput));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
