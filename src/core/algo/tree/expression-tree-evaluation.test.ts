import { describe, expect, it } from "vitest";
import expressionTreeEvaluation from "./expression-tree-evaluation";

describe("ExpressionTreeEvaluation", () => {
    it("yields at least one frame", () => {
        const generator = expressionTreeEvaluation.run(expressionTreeEvaluation.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("evaluates the default postfix to the hand-computed value", () => {
        const frames = [...expressionTreeEvaluation.run(expressionTreeEvaluation.defaultInput)];
        // (3 + 4) * 2 / 7 = 2, computed independently of the module.
        expect(frames.at(-1)?.meta["value"]).toBe(2);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = expressionTreeEvaluation.run(expressionTreeEvaluation.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
});
