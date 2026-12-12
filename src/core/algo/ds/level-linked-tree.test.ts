/**
 * level-linked-tree.test.ts – Set oracle over mixed operations, frame shape,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./level-linked-tree";

type Operation = ["insert" | "delete" | "search" | "range", number] | ["range", number, number];

interface TreeInput {
    operations: Operation[];
}

function lastFrame(input: TreeInput) {
    const frames = [...mod.run(input)];
    return frames[frames.length - 1];
}

function seeded(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state / 0x100000000;
    };
}

describe("Level-Linked (2,4) Tree", () => {
    it("matches a Set oracle on the default operations", () => {
        const set = new Set<number>([5, 3, 8, 2, 7]);
        set.delete(3);
        const frame = lastFrame(mod.defaultInput as TreeInput);
        expect(frame?.meta["keys"]).toEqual([...set].sort((a, b) => a - b));
        expect(frame?.meta["size"]).toBe(set.size);
    });

    it("agrees with a Set oracle on random operation sequences", () => {
        const random = seeded(13579);
        for (let trial = 0; trial < 25; trial += 1) {
            const operations: Operation[] = [];
            for (let i = 0; i < 40; i += 1) {
                const roll = random();
                const key = Math.floor(random() * 24);
                if (roll < 0.5) {
                    operations.push(["insert", key]);
                } else if (roll < 0.7) {
                    operations.push(["delete", key]);
                } else if (roll < 0.85) {
                    operations.push(["search", key]);
                } else {
                    const hi = key + Math.floor(random() * 8);
                    operations.push(["range", key, hi]);
                }
            }
            const set = new Set<number>();
            const frames = [...mod.run({ operations })];
            let cursor = 1;
            for (const operation of operations) {
                if (operation[0] === "insert") {
                    set.add(operation[1]);
                } else if (operation[0] === "delete") {
                    set.delete(operation[1]);
                }
                // Each operation emits a start frame, a result frame, and a rebuild frame.
                cursor += 3;
                const result = frames[cursor - 2];
                if (operation[0] === "search") {
                    expect(result?.meta["found"], `trial ${trial}`).toBe(set.has(operation[1]));
                } else if (operation[0] === "range") {
                    const lo = Math.min(operation[1], operation[2] as number);
                    const hi = Math.max(operation[1], operation[2] as number);
                    const expected = [...set].filter((k) => k >= lo && k <= hi).sort((x, y) => x - y);
                    expect(result?.meta["range"], `trial ${trial}`).toEqual(expected);
                } else {
                    expect(frames[cursor - 1]?.meta["keys"], `trial ${trial}`).toEqual(
                        [...set].sort((x, y) => x - y),
                    );
                }
            }
        }
    });

    it("keeps every node within the (2,4) bounds at every frame", () => {
        const frames = [...mod.run(mod.defaultInput)];
        for (const frame of frames) {
            const nodes = frame.entities;
            const children = new Map<string, number>();
            for (const edge of frame.edges) {
                if (edge.label !== "next") {
                    children.set(edge.sourceId, (children.get(edge.sourceId) ?? 0) + 1);
                }
            }
            for (const node of nodes) {
                const keys = String(node.metadata["keys"] ?? "")
                    .split(",")
                    .filter((part) => part.length > 0).length;
                expect(keys).toBeLessThanOrEqual(3);
                const kids = children.get(node.id) ?? 0;
                if (kids > 0) {
                    expect(kids).toBe(keys + 1);
                } else {
                    expect(keys).toBeGreaterThanOrEqual(0);
                }
            }
        }
    });

    it("emits well-formed frames that use every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const pseudo = mod.pseudocode ?? [];
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber as number).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(pseudo.length);
            used.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect([...used].sort((a, b) => a - b)).toEqual(pseudo.map((_, index) => index));
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
    });
});
