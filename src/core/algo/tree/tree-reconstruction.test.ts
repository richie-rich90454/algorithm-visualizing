import { describe, expect, it } from "vitest";
import treeReconstruction from "./tree-reconstruction";

describe("TreeReconstruction", () => {
    it("yields at least one frame", () => {
        const generator = treeReconstruction.run(treeReconstruction.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = treeReconstruction.run(treeReconstruction.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("rebuilt tree reproduces the input traversals", () => {
        const input = treeReconstruction.defaultInput as { preorder: string[]; inorder: string[] };
        const frames = [...treeReconstruction.run(input)];
        const last = frames.at(-1)!;
        const children = new Map<string, string[]>();
        let root = "";
        for (const entity of last.entities) {
            const id = entity.id.replace("node-", "");
            const parentId = String(entity.metadata["parentId"]);
            if (parentId === "root") {
                root = id;
            } else {
                const parent = parentId.replace("node-", "");
                children.set(parent, [...(children.get(parent) ?? []), id]);
            }
        }
        const preorder: string[] = [];
        const inorder: string[] = [];
        const walk = (id: string): void => {
            preorder.push(id);
            const kids = children.get(id) ?? [];
            if (kids[0]) walk(kids[0]);
            inorder.push(id);
            if (kids[1]) walk(kids[1]);
        };
        walk(root);
        expect(preorder).toEqual(input.preorder);
        expect(inorder).toEqual(input.inorder);
    });
});
