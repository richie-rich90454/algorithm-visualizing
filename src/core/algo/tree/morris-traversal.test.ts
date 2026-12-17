import { describe, expect, it } from "vitest";
import mod from "./morris-traversal";

function referenceInorder(
    ids: string[],
    left: Record<string, string | null>,
    right: Record<string, string | null>,
): string[] {
    const isChild = new Set<string>();
    for (const id of ids) for (const c of [left[id], right[id]]) if (c) isChild.add(c);
    const root = ids.find((id) => !isChild.has(id)) ?? ids[0];
    const out: string[] = [];
    const walk = (id: string | null | undefined): void => {
        if (!id || !ids.includes(id)) return;
        walk(left[id]);
        out.push(id);
        walk(right[id]);
    };
    walk(root);
    return out;
}

describe("MorrisTraversal", () => {
    it("yields at least one frame", () => {
        const g = mod.run(mod.defaultInput);
        const f = g.next();
        expect(f.done).toBe(false);
        expect(Array.isArray(f.value?.entities)).toBe(true);
    });
    it("finishes and the generator terminates cleanly", () => {
        const g = mod.run(mod.defaultInput);
        let n = 0;
        for (const fr of g) {
            expect(fr.entities.length).toBeGreaterThan(0);
            n += 1;
        }
        expect(n).toBeGreaterThan(0);
    });
    it("matches a recursive inorder on the default tree and on a long chain", () => {
        const input = mod.defaultInput as {
            ids: string[];
            left: Record<string, string | null>;
            right: Record<string, string | null>;
        };
        const defaultFrames = [...mod.run(input)];
        expect(defaultFrames.at(-1)?.meta["inorder"]).toEqual(
            referenceInorder(input.ids, input.left, input.right),
        );

        const ids = Array.from({ length: 40 }, (_, i) => `n${i}`);
        const left: Record<string, string | null> = {};
        const right: Record<string, string | null> = {};
        for (let i = 0; i < ids.length; i += 1) {
            left[`n${i}`] = i > 0 ? `n${i - 1}` : null;
            right[`n${i}`] = null;
        }
        const chainFrames = [...mod.run({ ids, left, right })];
        expect(chainFrames.at(-1)?.meta["inorder"]).toEqual(referenceInorder(ids, left, right));
    });
});
