import { describe, expect, it } from "vitest";
import mod from "./frame-stewart-tower-of-hanoi";

/** Breadth-first search over legal disk positions is an independent oracle. */
function bfsMoves(disks: number, pegs: number): number {
    const encode = (positions: number[]): string => positions.join(",");
    const start = new Array<number>(disks).fill(0);
    const goal = encode(new Array<number>(disks).fill(1));
    const distance = new Map<string, number>([[encode(start), 0]]);
    const queue: number[][] = [start];
    let head = 0;
    while (head < queue.length) {
        const current = queue[head];
        head += 1;
        if (!current) {
            continue;
        }
        const key = encode(current);
        const d = distance.get(key) ?? 0;
        if (key === goal) {
            return d;
        }
        const top = new Array<number>(pegs).fill(-1);
        for (let disk = 0; disk < disks; disk += 1) {
            const peg = current[disk] ?? 0;
            if (top[peg] === -1) {
                top[peg] = disk;
            }
        }
        for (let from = 0; from < pegs; from += 1) {
            const disk = top[from] ?? -1;
            if (disk === -1) {
                continue;
            }
            for (let to = 0; to < pegs; to += 1) {
                if (to === from) {
                    continue;
                }
                const targetTop = top[to] ?? -1;
                if (targetTop !== -1 && targetTop < disk) {
                    continue;
                }
                const next = current.slice();
                next[disk] = to;
                const nextKey = encode(next);
                if (!distance.has(nextKey)) {
                    distance.set(nextKey, d + 1);
                    queue.push(next);
                }
            }
        }
    }
    return -1;
}

function answerFor(disks: number, pegs: number): number {
    const frames = [...mod.run({ disks, pegs })];
    const last = frames[frames.length - 1];
    return Number(last?.meta.answer ?? -1);
}

describe("FrameStewartTowerOfHanoi", () => {
    it("matches breadth-first search on small boards", () => {
        for (let n = 1; n <= 5; n += 1) {
            expect(answerFor(n, 4)).toBe(bfsMoves(n, 4));
        }
        for (let n = 1; n <= 4; n += 1) {
            expect(answerFor(n, 5)).toBe(bfsMoves(n, 5));
        }
    });

    it("reduces to 2^n - 1 with three pegs", () => {
        for (let n = 1; n <= 8; n += 1) {
            expect(answerFor(n, 3)).toBe(2 ** n - 1);
        }
    });

    it("matches the known four-peg sequence A007664", () => {
        const known = [1, 3, 5, 9, 13, 17, 25, 33];
        known.forEach((value, index) => {
            expect(answerFor(index + 1, 4)).toBe(value);
        });
    });

    it("emits well-formed frames with in-range pseudocode lines", () => {
        const lineCount = mod.pseudocode?.length ?? 0;
        expect(lineCount).toBeGreaterThanOrEqual(5);
        expect(lineCount).toBeLessThanOrEqual(12);
        for (const frame of mod.run(mod.defaultInput)) {
            expect(frame.layout).toBe("grid");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber ?? -1).toBeLessThan(lineCount);
        }
    });

    it("references every pseudocode line on the default input", () => {
        const seen = new Set<number>();
        for (const frame of mod.run(mod.defaultInput)) {
            seen.add(frame.codeLineNumber ?? -1);
        }
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(seen.has(line)).toBe(true);
        }
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        expect(first.length).toBeGreaterThan(0);
    });
});
