/**
 * verkle-tree.test.ts – Property checks for the Verkle tree.
 *
 * An independent implementation of the toy commitment arithmetic rebuilds the
 * root from the same entries, and the proof is exercised with both an honest
 * and a tampered claimed value.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./verkle-tree";

const FIELD = 1_000_003;
const WEIGHT = 5;
const FANOUT = 4;
const KEY_DIGITS = 2;

interface Task {
    entries: [number, number][];
    query: number;
}

const input = mod.defaultInput as Task;

function drain(data: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(data)];
}

function leafCommitment(key: number, value: number): number {
    return (key * 131 + value * 17 + 1) % FIELD;
}

function parentCommitment(children: number[]): number {
    let acc = 0;
    let power = 1;
    for (const child of children) {
        acc = (acc + child * power) % FIELD;
        power = (power * WEIGHT) % FIELD;
    }
    return acc;
}

function oracleRoot(entries: [number, number][]): number {
    const root: (number | null)[][] = Array.from({ length: FANOUT }, () =>
        new Array<number | null>(FANOUT).fill(null),
    );
    for (const [rawKey, value] of entries) {
        const key = ((rawKey % FANOUT ** KEY_DIGITS) + FANOUT ** KEY_DIGITS) % FANOUT ** KEY_DIGITS;
        const high = Math.floor(key / FANOUT);
        const low = key % FANOUT;
        root[high]![low] = leafCommitment(key, value);
    }
    const children = root.map((level) =>
        level.some((entry) => entry !== null)
            ? parentCommitment(level.map((entry) => entry ?? 0))
            : 0,
    );
    return parentCommitment(children);
}

describe("VerkleTree", () => {
    it("matches an independent root commitment", () => {
        const last = drain().at(-1) as VisualFrame;
        expect(last.meta.rootCommitment).toBe(oracleRoot(input.entries));
    });

    it("accepts an honest proof and rejects a tampered value", () => {
        const honest = drain().at(-1) as VisualFrame;
        expect(honest.meta.verified).toBe(true);

        const tampered = drain({
            entries: input.entries,
            query: input.query,
            claimedValue: 8,
        }).at(-1) as VisualFrame;
        expect(tampered.meta.verified).toBe(false);
    });

    it("emits well-formed tree frames", () => {
        const frames = drain();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(frame.entities.length).toBeGreaterThan(0);
            const ids = frame.entities.map((entity) => entity.id);
            expect(new Set(ids).size).toBe(ids.length);
            for (const entity of frame.entities) {
                const parentId = entity.metadata.parentId;
                if (parentId !== undefined) {
                    expect(ids).toContain(`node:${String(parentId)}`);
                }
            }
            for (const edge of frame.edges) {
                expect(ids).toContain(edge.sourceId);
                expect(ids).toContain(edge.targetId);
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
        expect(drain().length).toBeLessThan(1000);
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
    });
});
