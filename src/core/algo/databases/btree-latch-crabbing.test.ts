/**
 * btree-latch-crabbing.test.ts - Independent descent oracle, latch safety
 * properties (mutual exclusion, bounded holds, crabbing order, full release),
 * key preservation, frame shape, line coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./btree-latch-crabbing";
import type { VisualFrame } from "@/types";

interface BNode {
    id: string;
    keys: number[];
    children?: string[];
    leaf?: boolean;
}

interface Input {
    tree: BNode[];
    key: number;
    write: boolean;
}

const input = mod.defaultInput as Input;

function framesOf(value: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(value)];
}

function parentMap(tree: BNode[]): Map<string, string> {
    const parents = new Map<string, string>();
    for (const node of tree) for (const child of node.children ?? []) parents.set(child, node.id);
    return parents;
}

function rootOf(tree: BNode[]): string {
    const children = new Set(tree.flatMap((node) => node.children ?? []));
    return tree.map((node) => node.id).find((id) => !children.has(id)) as string;
}

/** Independent descent to the leaf that covers the key. */
function oracleLeaf(tree: BNode[], key: number): string {
    const map = new Map(tree.map((node) => [node.id, node]));
    let current = rootOf(tree);
    while (!map.get(current)?.leaf) {
        const node = map.get(current) as BNode;
        let index = 0;
        while (index < node.keys.length && key >= (node.keys[index] as number)) index += 1;
        current = (node.children as string[])[index] as string;
    }
    return current;
}

function heldOf(frame: VisualFrame): [string, string][] {
    return (frame.meta["held"] as string[]).map((entry) => {
        const [id, mode] = entry.split(":");
        return [id as string, mode as string];
    });
}

describe("B+ tree latch crabbing", () => {
    it("descends to the leaf the independent oracle predicts", () => {
        const last = framesOf().at(-1)!;
        expect(last.meta["leafId"]).toBe(oracleLeaf(input.tree, input.key));
    });

    it("never conflicts, never holds more than parent and child, and releases everything", () => {
        const frames = framesOf();
        const parents = parentMap(input.tree);
        let previous: [string, string][] = [];
        const released = new Set<string>();
        for (const frame of frames) {
            const held = heldOf(frame);
            const ids = held.map(([id]) => id);
            expect(new Set(ids).size).toBe(ids.length);
            expect(held.length).toBeLessThanOrEqual(2);
            for (const [id, mode] of held) {
                expect(["S", "X"]).toContain(mode);
                expect(released.has(id)).toBe(false);
            }
            for (const [id] of previous) if (!ids.includes(id)) released.add(id);
            const previousIds = previous.map(([id]) => id);
            for (const [id] of held) {
                if (previousIds.includes(id)) continue;
                if (previousIds.length === 0) continue;
                expect(parents.get(id)).toBeDefined();
                expect(previousIds).toContain(parents.get(id));
            }
            previous = held;
        }
        expect(heldOf(frames.at(-1)!)).toEqual([]);
    });

    it("takes only shared latches for a read", () => {
        for (const frame of framesOf({ ...input, write: false })) {
            for (const [, mode] of heldOf(frame)) expect(mode).toBe("S");
        }
    });

    it("preserves every key when inserting", () => {
        const frames = framesOf();
        const last = frames.at(-1)!;
        expect(last.meta["inserted"]).toBe(true);
        const leafKeys = last.entities
            .filter((entity) => entity.metadata["leaf"] === true)
            .flatMap((entity) =>
                String(entity.metadata["keys"] ?? "")
                    .split(",")
                    .filter(Boolean)
                    .map(Number),
            );
        const original = input.tree.filter((node) => node.leaf).flatMap((node) => node.keys);
        expect(leafKeys.sort((a, b) => a - b)).toEqual(
            [...original, input.key].sort((a, b) => a - b),
        );
    });

    it("emits well-formed tree frames covering every pseudocode line", () => {
        const frames = framesOf();
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
            expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber as number);
        });
        expect([...seen].sort((a, b) => a - b)).toEqual(lines.map((_unused, index) => index));
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(framesOf())).toBe(JSON.stringify(framesOf()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
