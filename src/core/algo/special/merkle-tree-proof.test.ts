import { describe, expect, it } from "vitest";
import mod from "./merkle-tree-proof";

/** Independent djb2 hash and recursive Merkle root for the reference check. */
function hash(s: string): string {
    return [...s]
        .reduce((x, ch) => ((x * 33) ^ ch.charCodeAt(0)) >>> 0, 5381)
        .toString(16)
        .padStart(8, "0");
}

function referenceRoot(leaves: string[]): string {
    let level = leaves.map(hash);
    while (level.length > 1) {
        const next: string[] = [];
        for (let i = 0; i < level.length; i += 2) {
            next.push(hash(level[i]! + (level[i + 1] ?? level[i]!)));
        }
        level = next;
    }
    return level[0] ?? "";
}

describe("MerkleTreeProof", () => {
    it("yields at least one frame", () => {
        const generator = mod.run(mod.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("publishes a root that matches an independent recursive reference", () => {
        const last = [...mod.run(mod.defaultInput)].at(-1)!;
        expect(last.meta["root"]).toBe(referenceRoot(["a", "b", "c", "d"]));
        expect(referenceRoot(["a", "b", "c", "x"])).not.toBe(referenceRoot(["a", "b", "c", "d"]));
    });
});
