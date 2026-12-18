import { describe, expect, it } from "vitest";
import treeSerializeDeserialize from "./tree-serialize-deserialize";

describe("TreeSerializeDeserialize", () => {
    it("yields at least one frame", () => {
        const generator = treeSerializeDeserialize.run(treeSerializeDeserialize.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = treeSerializeDeserialize.run(treeSerializeDeserialize.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("serializes the default tree to the hand-computed level-order string", () => {
        // A(B(D), C): level order A,B,C,D then trailing null slots trimmed.
        const frames = [...treeSerializeDeserialize.run(treeSerializeDeserialize.defaultInput)];
        const last = frames[frames.length - 1]!;
        expect(last.meta.serialized).toBe("A,B,C,D");
        expect(last.meta.roundTrip).toBe(true);
    });
});
