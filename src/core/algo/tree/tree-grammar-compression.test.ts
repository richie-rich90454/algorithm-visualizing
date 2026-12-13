import { describe, expect, it } from "vitest";
import mod from "./tree-grammar-compression";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        lines.add(frame.codeLineNumber ?? -1);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(lines.has(line)).toBe(true);
    }
}

interface FrameTree {
    label: string;
    children: FrameTree[];
}

/** Rebuild the labeled tree a frame draws and serialize it canonically. */
function frameCanonical(frame: VisualFrame): string {
    const label = new Map(frame.entities.map((entity) => [entity.id, entity.label]));
    const children = new Map<string, string[]>();
    for (const id of label.keys()) children.set(id, []);
    const targets = new Set<string>();
    for (const edge of frame.edges) {
        children.get(edge.sourceId)?.push(edge.targetId);
        targets.add(edge.targetId);
    }
    const root = [...label.keys()].find((id) => !targets.has(id));
    const build = (id: string): FrameTree => ({
        label: label.get(id) ?? "",
        children: (children.get(id) ?? []).map(build),
    });
    return root ? serialize(build(root)) : "";
}

function serialize(tree: FrameTree): string {
    return `${tree.label}(${tree.children.map(serialize).join(",")})`;
}

function originalCanonical(): string {
    const input = mod.defaultInput as {
        parentMap: Record<string, string | null>;
        ids: string[];
        labels: Record<string, string>;
    };
    const children = new Map<string, string[]>();
    for (const id of input.ids) children.set(id, []);
    for (const [child, parent] of Object.entries(input.parentMap)) {
        if (parent) children.get(parent)?.push(child);
    }
    const roots = input.ids.filter((id) => !(input.parentMap[id] ?? null));
    const build = (id: string): FrameTree => ({
        label: input.labels[id] ?? id,
        children: (children.get(id) ?? []).map(build),
    });
    return roots.map(build).map(serialize).join(";");
}

describe("Tree Grammar Compression", () => {
    it("expands back to the original tree", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const final = frames[frames.length - 1]!;
        expect(final.meta["roundTrip"]).toBe(true);
        expect(frameCanonical(final)).toBe(originalCanonical());
    });

    it("reaches a fixed point with fewer nodes", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const compressed = frames.filter((frame) => frame.codeLineNumber === 6).at(-1)!;
        const original = (mod.defaultInput as { ids: string[] }).ids.length;
        expect(compressed.meta["grammarSize"]).toBeGreaterThanOrEqual(1);
        expect(compressed.meta["compressedNodes"] as number).toBeLessThan(original);
    });

    it("leaves a tree without repeats uncompressed", () => {
        const frames = [
            ...mod.run({
                parentMap: { B: "A", C: "A", D: "B" },
                ids: ["A", "B", "C", "D"],
                labels: { A: "A", B: "B", C: "C", D: "D" },
            }),
        ];
        checkFrames(frames);
        const final = frames[frames.length - 1]!;
        expect(final.meta["roundTrip"]).toBe(true);
        expect(final.meta["grammarSize"]).toBe(0);
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        const second = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        expect(first).toEqual(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
