import { describe, expect, it } from "vitest";
import mod from "./gale-shapley-stable-marriage";
describe("Gale-Shapley Stable Marriage", () => {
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
    it("returns the man-optimal matching with no blocking pair", () => {
        const input = mod.defaultInput as {
            men: string[];
            women: string[];
            menPref: string[][];
            womenPref: string[][];
        };
        const frames = [...mod.run(mod.defaultInput)];
        const matching = (frames.at(-1)!.meta?.matching as string[]).sort();
        expect(matching).toEqual(["m0-w0", "m1-w1", "m2-w2"]);
        const ofMan = new Map(matching.map((pair) => pair.split("-") as [string, string]));
        const ofWoman = new Map([...ofMan].map(([m, w]) => [w, m]));
        for (const [mi, m] of input.men.entries()) {
            for (const w of input.menPref[mi]!) {
                if (w === ofMan.get(m)) break;
                const wi = input.women.indexOf(w);
                const wPref = input.womenPref[wi]!;
                expect(wPref.indexOf(m) > wPref.indexOf(ofWoman.get(w)!)).toBe(true);
            }
        }
    });
});
