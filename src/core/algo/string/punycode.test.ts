import { describe, expect, it } from "vitest";
import mod from "./punycode";

function frames(input: unknown = mod.defaultInput) {
    return [...mod.run(input)];
}

function adapt(delta: number, points: number, first: boolean): number {
    let d = first ? Math.floor(delta / 700) : Math.floor(delta / 2);
    d += Math.floor(d / points);
    let k = 0;
    while (d > ((36 - 1) * 26) / 2) {
        d = Math.floor(d / (36 - 1));
        k += 36;
    }
    return k + Math.floor(((36 - 1 + 1) * d) / (d + 38));
}

function charToDigit(char: string): number {
    const code = char.charCodeAt(0);
    const lower = code - 97;
    return lower >= 0 && lower < 26 ? lower : code - 22;
}

function decode(input: string): string {
    const output: number[] = [];
    const delimiter = input.lastIndexOf("-");
    let position = 0;
    if (delimiter > -1) {
        for (let index = 0; index < delimiter; index += 1) output.push(input.charCodeAt(index));
        position = delimiter + 1;
    }
    let n = 128;
    let i = 0;
    let bias = 72;
    while (position < input.length) {
        const old = i;
        let weight = 1;
        for (let k = 36; ; k += 36) {
            const digit = charToDigit(input[position] as string);
            position += 1;
            i += digit * weight;
            const t = k <= bias ? 1 : k >= bias + 26 ? 26 : k - bias;
            if (digit < t) break;
            weight *= 36 - t;
        }
        bias = adapt(i - old, output.length + 1, old === 0);
        n += Math.floor(i / (output.length + 1));
        i %= output.length + 1;
        output.splice(i, 0, n);
        i += 1;
    }
    return String.fromCodePoint(...output);
}

describe("Punycode", () => {
    it("produces well-formed frames in range", () => {
        const list = frames();
        expect(list.length).toBeGreaterThan(0);
        list.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(mod.pseudocode?.length ?? 0);
        });
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(frames().map((frame) => frame.codeLineNumber));
        (mod.pseudocode ?? []).forEach((_, index) => {
            expect(used.has(index)).toBe(true);
        });
    });

    it("terminates", () => {
        let count = 0;
        for (const frame of mod.run(mod.defaultInput)) {
            expect(frame).toBeDefined();
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });

    it("round-trips through an independent decoder", () => {
        const cases = ["münchen", "bücher", "mañana", "日本語", "hello", ""];
        for (const text of cases) {
            const list = frames({ text });
            const final = list[list.length - 1];
            const encoded = final?.meta.output as string;
            expect(/^[\x00-\x7f]*$/.test(encoded)).toBe(true);
            expect(decode(encoded)).toBe(text);
        }
        const defaultFinal = frames()[frames().length - 1];
        expect(defaultFinal?.meta.output).toBe("mnchen-3ya");
    });

    it("matches RFC 3492 reference vectors", () => {
        const cases: [string, string][] = [
            ["日本語", "wgv71a119e"],
            ["bücher", "bcher-kva"],
            ["mañana", "maana-pta"],
        ];
        for (const [text, expected] of cases) {
            const list = frames({ text });
            expect(list[list.length - 1]?.meta.output).toBe(expected);
        }
    });
});
