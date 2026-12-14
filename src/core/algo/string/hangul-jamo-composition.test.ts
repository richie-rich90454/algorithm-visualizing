/** Independent jamo composition oracle, round-trip checks, frame shape, coverage, determinism, termination. */
import { describe, expect, it } from "vitest";
import mod from "./hangul-jamo-composition";
import type { VisualFrame } from "@/types";

const L_BASE = 0x1100;
const V_BASE = 0x1161;
const T_BASE = 0x11a7;
const S_BASE = 0xac00;

function compose(l: number, v: number, t: number): string {
    return String.fromCodePoint(S_BASE + (l * 21 + v) * 28 + t);
}

function oracle(text: string): string {
    const jamo = Array.from(text);
    let l = -1;
    let v = -1;
    let t = 0;
    let out = "";
    const flush = (): void => {
        if (l >= 0 && v >= 0) out += compose(l, v, t);
        else if (l >= 0) out += String.fromCodePoint(L_BASE + l);
        l = -1;
        v = -1;
        t = 0;
    };
    for (const char of jamo) {
        const cp = char.codePointAt(0) ?? 0;
        if (cp >= L_BASE && cp < L_BASE + 19) {
            flush();
            l = cp - L_BASE;
        } else if (cp >= V_BASE && cp < V_BASE + 21 && l >= 0) {
            v = cp - V_BASE;
        } else if (cp > T_BASE && cp < T_BASE + 28 && v >= 0) {
            t = cp - T_BASE;
        } else {
            flush();
            out += char;
        }
    }
    flush();
    return out;
}

function decompose(syllable: string): [number, number, number] {
    const offset = (syllable.codePointAt(0) ?? S_BASE) - S_BASE;
    return [Math.floor(offset / 28 / 21), Math.floor(offset / 28) % 21, offset % 28];
}

function checkFrames(frames: VisualFrame[], coverage = false): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) {
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
    }
}

describe("Hangul Jamo Composition", () => {
    const cases = [
        "\u1112\u1161\u11AB\u1100\u1173\u11AF",
        "\u1100\u1161",
        "\u1100\u1161\u11A8",
        "\u1100\u1161\u11A8\u1100\u1161\u11A8",
        "\u1100\u1173\u11AF",
        "",
    ];

    for (const text of cases) {
        it(`composes ${text.length} jamo`, () => {
            const frames = [...mod.run({ text })];
            checkFrames(frames);
            const final = frames[frames.length - 1] as VisualFrame;
            expect(final.meta["composed"]).toBe(oracle(text));
        });
    }

    it("references every pseudocode line on the default input", () => {
        checkFrames([...mod.run(mod.defaultInput)], true);
    });

    it("composes the known syllables", () => {
        expect(oracle("\u1112\u1161\u11AB\u1100\u1173\u11AF")).toBe("한글");
        expect(oracle("\u1100\u1161")).toBe("가");
        expect(oracle("\u1100\u1161\u11A8")).toBe("각");
    });

    it("round-trips every composed syllable", () => {
        const final = [...mod.run(mod.defaultInput)].pop() as VisualFrame;
        for (const syllable of Array.from(final.meta["composed"] as string)) {
            const [l, v, t] = decompose(syllable);
            expect(compose(l, v, t)).toBe(syllable);
        }
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
