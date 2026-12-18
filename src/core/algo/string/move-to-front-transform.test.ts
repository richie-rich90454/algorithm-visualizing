/**
 * move-to-front-transform.test.ts – Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./move-to-front-transform";

describe("Move-To-Front", () => {
    it("yields at least one frame", () => {
        const g = mod.run(mod.defaultInput);
        const f = g.next();
        expect(f.done).toBe(false);
        expect(Array.isArray((f.value as unknown as { entities: unknown }).entities)).toBe(true);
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

    it("emits the full move-to-front code stream and it inverts back to the text", () => {
        for (const text of ["banana", "mississippi", "abracadabra"]) {
            const frames = [...mod.run({ text })];
            const codes = frames[frames.length - 1]!.meta["codes"] as number[];
            const alphabet = [...new Set(text.split(""))].sort();
            const list = [...alphabet];
            const expected = [...text].map((ch) => {
                const k = list.indexOf(ch);
                list.splice(k, 1);
                list.unshift(ch);
                return k;
            });
            expect(codes).toEqual(expected);

            const decodeList = [...alphabet];
            const decoded = codes
                .map((k) => {
                    const ch = decodeList[k]!;
                    decodeList.splice(k, 1);
                    decodeList.unshift(ch);
                    return ch;
                })
                .join("");
            expect(decoded).toBe(text);
        }
    });
});
