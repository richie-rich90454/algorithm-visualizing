import { describe, expect, it } from "vitest";
import retrogradeAnalysis from "./retrograde-analysis";

describe("RetrogradeAnalysis", () => {
    it("yields at least one frame", () => {
        const generator = retrogradeAnalysis.run(retrogradeAnalysis.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = retrogradeAnalysis.run(retrogradeAnalysis.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("labels the chain S0 LOSS, S1 WIN, S2 LOSS with second winning", () => {
        const frames = [...retrogradeAnalysis.run(retrogradeAnalysis.defaultInput)];
        const last = frames.at(-1)!;
        expect(last.meta).toMatchObject({ S0: "LOSS", S1: "WIN", S2: "LOSS", winner: "second" });
        expect(frames[2]!.meta?.S1).toBe("WIN");
        expect(frames[3]!.meta?.S0).toBe("LOSS");
    });
});
