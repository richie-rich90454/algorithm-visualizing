/**
 * depth-peeling.test.ts - Independent back-to-front compositing oracle,
 * opacity product, peel-order invariants, coincident depths, frame shape,
 * pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./depth-peeling";

interface Fragment {
    pixel: number;
    depth: number;
    color: number;
    alpha: number;
}

interface Input {
    fragments: Fragment[];
    pixels: number;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent reference: sort each pixel back to front and apply over. */
function oracle(input: Input): Array<{ color: number; opacity: number }> {
    const result: Array<{ color: number; opacity: number }> = [];
    for (let pixel = 0; pixel < input.pixels; pixel += 1) {
        const list = input.fragments.filter((fragment) => fragment.pixel === pixel).sort((a, b) => b.depth - a.depth);
        let color = 0;
        let opacity = 0;
        for (let index = 0; index < list.length; index += 1) {
            const fragment = list[index] as Fragment;
            if (index === 0) {
                color = fragment.color * fragment.alpha;
                opacity = fragment.alpha;
            } else {
                color = fragment.color * fragment.alpha + color * (1 - fragment.alpha);
                opacity = fragment.alpha + opacity * (1 - fragment.alpha);
            }
        }
        result.push({ color, opacity });
    }
    return result;
}

function checkFrames(frames: VisualFrame[], fragments: number, pixels: number): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities).toHaveLength(fragments);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta["rows"]).toBe(pixels);
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(used.has(line)).toBe(true);
    }
}

describe("Depth Peeling", () => {
    const input = mod.defaultInput as Input;

    it("matches the independent back-to-front composition", () => {
        const frames = collect(input);
        checkFrames(frames, input.fragments.length, input.pixels);
        const last = frames.at(-1)!;
        const expected = oracle(input);
        const color = last.meta["color"] as number[];
        const opacity = last.meta["opacity"] as number[];
        expected.forEach((entry, pixel) => {
            expect(color[pixel]).toBeCloseTo(entry.color, 6);
            expect(opacity[pixel]).toBeCloseTo(entry.opacity, 6);
        });
    });

    it("composes the opacity as one minus the product of the complements", () => {
        const last = collect(input).at(-1)!;
        const opacity = last.meta["opacity"] as number[];
        for (let pixel = 0; pixel < input.pixels; pixel += 1) {
            const product = input.fragments
                .filter((fragment) => fragment.pixel === pixel)
                .reduce((accumulator, fragment) => accumulator * (1 - fragment.alpha), 1);
            expect(opacity[pixel]).toBeCloseTo(1 - product, 6);
        }
    });

    it("peels each fragment exactly once in nondecreasing depth per pixel", () => {
        const last = collect(input).at(-1)!;
        const layers = last.meta["peelOrder"] as number[][];
        const flat = layers.flat();
        expect(flat).toHaveLength(input.fragments.length);
        expect(new Set(flat).size).toBe(input.fragments.length);
        const perPixel = new Map<number, number[]>();
        for (const layer of layers) {
            for (const id of layer) {
                const entity = last.entities.find((candidate) => candidate.id === `fragment-${id}`)!;
                const pixel = Number(entity.metadata["row"]);
                const depth = Number(entity.metadata["depth"]);
                const list = perPixel.get(pixel) ?? [];
                if (list.length > 0) expect(depth).toBeGreaterThanOrEqual(list[list.length - 1] as number);
                list.push(depth);
                perPixel.set(pixel, list);
            }
        }
        expect(last.meta["passes"]).toBe(Math.max(...[...Array(input.pixels).keys()].map((pixel) => input.fragments.filter((fragment) => fragment.pixel === pixel).length)));
    });

    it("handles coincident depths and a single fragment", () => {
        const fragments: Fragment[] = [
            { pixel: 0, depth: 0.5, color: 100, alpha: 0.5 },
            { pixel: 0, depth: 0.5, color: 200, alpha: 0.5 },
            { pixel: 0, depth: 0.1, color: 50, alpha: 0.5 },
        ];
        const last = collect({ fragments, pixels: 1 }).at(-1)!;
        const flat = (last.meta["peelOrder"] as number[][]).flat();
        expect(flat).toHaveLength(3);
        expect(new Set(flat).size).toBe(3);
        const single = collect({ fragments: [{ pixel: 0, depth: 1, color: 7, alpha: 0.25 }], pixels: 1 }).at(-1)!;
        expect(single.meta["opacity"]).toEqual([0.25]);
        expect(single.meta["passes"]).toBe(1);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect(input))).toBe(JSON.stringify(collect(input)));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
    });
});
