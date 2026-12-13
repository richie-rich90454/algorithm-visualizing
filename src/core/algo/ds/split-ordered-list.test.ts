/**
 * split-ordered-list.test.ts - Oracle, frame shape, termination, determinism.
 *
 * An independent Set simulation is replayed over the same operation stream,
 * and the list order is checked against a separately written bit-reversal.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./split-ordered-list";

type Op = { op: "add" | "contains" | "remove"; key: string };
const input = mod.defaultInput as { bits: number; operations: Op[] };

function drain(data: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(data)];
}

function hashOf(text: string): number {
    let hash = 0x811c9dc5;
    for (let i = 0; i < text.length; i += 1) {
        hash ^= text.charCodeAt(i);
        hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    return hash >>> 0;
}

function reverseBits(value: number): number {
    const binary = value.toString(2).padStart(32, "0");
    return Number.parseInt([...binary].reverse().join(""), 2) >>> 0;
}

function reference(): Array<{ size: number; found: boolean }> {
    const set = new Set<string>();
    return input.operations.map(({ op, key }) => {
        if (op === "add") {
            set.add(key);
            return { size: set.size, found: true };
        }
        if (op === "contains") {
            return { size: set.size, found: set.has(key) };
        }
        const found = set.delete(key);
        return { size: set.size, found };
    });
}

describe("SplitOrderedList", () => {
    it("matches an independent Set simulation after every operation", () => {
        const groups = new Map<number, VisualFrame[]>();
        for (const frame of drain()) {
            const index = Number(frame.meta.opIndex);
            if (!Number.isFinite(index) || index < 0 || index >= input.operations.length) {
                continue;
            }
            const group = groups.get(index) ?? [];
            group.push(frame);
            groups.set(index, group);
        }
        const expected = reference();
        expect(groups.size).toBe(expected.length);
        for (let i = 0; i < expected.length; i += 1) {
            const group = groups.get(i) as VisualFrame[];
            const last = group.at(-1) as VisualFrame;
            expect(last.meta.size).toBe(expected[i]?.size);
            expect(last.meta.found).toBe(expected[i]?.found);
        }
    });

    it("keeps the list ordered by split-order key and buckets consistent", () => {
        const final = drain().at(-1) as VisualFrame;
        const mask = (1 << input.bits) - 1;
        const nodes = final.entities.map((entity) => entity.metadata);
        for (let i = 1; i < nodes.length; i += 1) {
            expect(Number(nodes[i]?.so)).toBeGreaterThanOrEqual(Number(nodes[i - 1]?.so));
        }
        for (const node of nodes) {
            if (node.kind !== "item") {
                continue;
            }
            const hash = hashOf(String(node.key));
            expect(node.bucket).toBe(hash & mask);
            expect(node.so).toBe(reverseBits(hash));
        }
        const live = nodes.filter((node) => node.kind === "item").map((node) => String(node.key));
        const expectedKeys = new Set<string>();
        for (const { op, key } of input.operations) {
            if (op === "add") expectedKeys.add(key);
            if (op === "remove") expectedKeys.delete(key);
        }
        expect(new Set(live)).toEqual(expectedKeys);
    });

    it("emits well-formed frames", () => {
        drain().forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.meta).toBeDefined();
            const ids = frame.entities.map((entity) => entity.id);
            expect(new Set(ids).size).toBe(ids.length);
            const idSet = new Set(ids);
            for (const edge of frame.edges) {
                expect(idSet.has(edge.sourceId)).toBe(true);
                expect(idSet.has(edge.targetId)).toBe(true);
            }
        });
    });

    it("references every pseudocode line", () => {
        const used = new Set(drain().map((frame) => frame.codeLineNumber));
        mod.pseudocode?.forEach((_, index) => {
            expect(used.has(index)).toBe(true);
        });
    });

    it("terminates and is deterministic", () => {
        expect(drain().length).toBeLessThan(500);
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
    });
});
