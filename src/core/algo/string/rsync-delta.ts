/**
 * rsync-delta.ts - The rsync block-matching delta algorithm.
 *
 * The rsync algorithm sends only the differences between two files. The
 * receiver splits its base file into fixed-size blocks and indexes each block
 * by a cheap rolling checksum plus a strong hash. The sender slides a window of
 * the same size across the target, updating the weak checksum in constant time
 * per byte, and reports a block reference whenever both checksums agree.
 * Everything else is sent as literals, so the delta is a small recipe for
 * rebuilding the target from the base.
 *
 *   Time:  O(base + target) expected
 *   Space: O(base) for the block index
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

const MOD = 65536;

/**
 * Direct Adler-style weak checksum of a slice.
 *
 * @param text The source text.
 * @param start First index of the window.
 * @param length Window length.
 * @returns The two running sums.
 */
function weakDirect(text: string, start: number, length: number): { a: number; b: number } {
    let a = 0;
    let b = 0;
    for (let i = 0; i < length; i += 1) {
        const code = text.charCodeAt(start + i);
        a = (a + code) % MOD;
        b = (b + (length - i) * code) % MOD;
    }
    return { a, b };
}

/**
 * FNV-1a strong checksum.
 *
 * @param text The text to hash.
 * @returns A 32-bit unsigned hash.
 */
function strong(text: string): number {
    let hash = 0x811c9dc5;
    for (let i = 0; i < text.length; i += 1) {
        hash ^= text.charCodeAt(i);
        hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    return hash;
}

/**
 * The rsync delta generator.
 *
 * @param input `{ base, target, blockSize }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { base?: string; target?: string; blockSize?: number } | null) ?? {};
    const base = (typeof task.base === "string" ? task.base : "ABCDEFGHIJKLMNOP").slice(0, 64);
    const target = (typeof task.target === "string" ? task.target : "ABCDxxIJKLMNOPyy").slice(0, 64);
    const blockSize = Math.max(
        1,
        Math.min(8, typeof task.blockSize === "number" ? Math.trunc(task.blockSize) : 4),
    );

    const blocks: string[] = [];
    for (let start = 0; start < base.length; start += blockSize) {
        blocks.push(base.slice(start, start + blockSize));
    }
    const blockStrong = blocks.map((block) => strong(block));
    const blockWeak = blocks.map((block) => {
        const { a, b } = weakDirect(block, 0, block.length);
        return a * MOD + b;
    });
    const index = new Map<number, number[]>();
    blockWeak.forEach((weak, blockIndex) => {
        const list = index.get(weak) ?? [];
        list.push(blockIndex);
        index.set(weak, list);
    });

    let step = 0;
    const entities = (start: number, length: number, mode: EntityState = "comparing"): VisualEntity[] =>
        makeCharacters(target, "target").map((char) => {
            const at = Number(char.metadata["index"]);
            let state: EntityState = "unvisited";
            if (at === start) state = "active";
            else if (at < start) state = "sorted";
            else if (at < start + length) state = mode;
            return { ...char, state };
        });

    const frame = (
        codeLineNumber: number,
        description: string,
        start: number,
        length: number,
        meta: VisualFrame["meta"] = {},
        mode: EntityState = "comparing",
    ): VisualFrame => ({
        stepNumber: step++,
        entities: entities(start, length, mode),
        edges: [],
        description,
        codeLineNumber,
        layout: "text",
        meta: { base, target, blockSize, pos: start, windowLength: length, ...meta },
    });

    yield frame(
        0,
        `Indexed ${blocks.length} base block(s) of size ${blockSize}: ${blocks.map((block) => `"${block}"`).join(", ")}.`,
        0,
        0,
        { blocks: blocks.slice() },
        "idle",
    );
    yield frame(1, "Start the rolling window at the beginning of the target.", 0, Math.min(blockSize, target.length), {
        delta: [],
    });

    const delta: string[] = [];
    let pos = 0;
    let a = 0;
    let b = 0;
    let rollingValid = false;
    let literals = 0;
    let blockRefs = 0;

    while (pos < target.length) {
        const length = Math.min(blockSize, target.length - pos);
        const full = length === blockSize;

        if (full && !rollingValid) {
            const sums = weakDirect(target, pos, length);
            a = sums.a;
            b = sums.b;
            rollingValid = true;
        } else if (!full) {
            const sums = weakDirect(target, pos, length);
            a = sums.a;
            b = sums.b;
        }

        const weak = a * MOD + b;
        yield frame(2, `Window at ${pos} (length ${length}) has weak checksum ${weak}.`, pos, length, {
            weak,
            delta: delta.slice(),
        });

        const candidates = full ? (index.get(weak) ?? []) : [];
        yield frame(
            3,
            `Look up weak checksum ${weak}: ${candidates.length} block candidate(s).`,
            pos,
            length,
            { weak, candidates: candidates.slice(), delta: delta.slice() },
        );

        let matched = -1;
        if (candidates.length > 0) {
            const window = target.slice(pos, pos + length);
            const windowStrong = strong(window);
            yield frame(4, `Weak hit: verify with strong checksum ${windowStrong}.`, pos, length, {
                weak,
                strong: windowStrong,
                delta: delta.slice(),
            });
            for (const blockIndex of candidates) {
                if (blockStrong[blockIndex] === windowStrong && blocks[blockIndex] === window) {
                    matched = blockIndex;
                    break;
                }
            }
        }

        if (matched >= 0) {
            delta.push(`B:${matched}`);
            blockRefs += 1;
            yield frame(
                5,
                `Verified match: block ${matched} "${blocks[matched]}" covers target[${pos}..${pos + length - 1}].`,
                pos,
                length,
                { delta: delta.slice(), blockIndex: matched, weak },
                "path",
            );
            pos += length;
            rollingValid = false;
        } else {
            delta.push(`L:${target[pos]}`);
            literals += 1;
            yield frame(
                6,
                `No match: emit literal "${target[pos]}" and advance the window by one.`,
                pos,
                1,
                { delta: delta.slice(), weak },
                "swapped",
            );
            if (full && pos + blockSize < target.length) {
                const outgoing = target.charCodeAt(pos);
                const incoming = target.charCodeAt(pos + blockSize);
                a = ((a - outgoing + incoming) % MOD + MOD) % MOD;
                b = ((b - blockSize * outgoing + a) % MOD + MOD) % MOD;
            } else if (full) {
                rollingValid = false;
            }
            pos += 1;
        }
    }

    yield frame(
        7,
        `Delta has ${delta.length} item(s): ${literals} literal(s) and ${blockRefs} block reference(s).`,
        target.length,
        0,
        { delta: delta.slice(), literals, blockRefs },
        "sorted",
    );
}

/** The rsync delta module. */
const module: AlgorithmModule = {
    id: "rsync-delta",
    name: "Rsync Delta",
    category: "string",
    complexity: { time: "O(base + target)", space: "O(base)" },
    defaultInput: { base: "ABCDEFGHIJKLMNOP", target: "ABCDxxIJKLMNOPyy", blockSize: 4 },
    visualType: "text",
    run,
    pseudocode: [
        "split the base string into fixed-size blocks and index their checksums",
        "start the rolling window at the beginning of the target",
        "update the weak checksum incrementally as the window slides",
        "look the weak checksum up among the indexed blocks",
        "verify a weak hit with the strong checksum",
        "on a verified match, emit a block reference and jump the window",
        "otherwise emit the next literal byte and slide by one",
        "done: the delta is the sequence of literals and block references",
    ],
    education: {
        intuition:
            "Rsync assumes the base file already exists on the other side. It chops the base into blocks, fingerprints each block, and then walks the target with a window of the same size. A rolling checksum lets the window checksum update in constant time when it moves one byte, so every alignment is tested cheaply. When a window matches a block, only the block number is sent; unmatched bytes are sent literally.",
        invariants: [
            "The rolling weak checksum always describes the current window of the target.",
            "A block reference is emitted only after both the weak and the strong checksums agree.",
            "Concatenating the referenced base blocks and the literal bytes reproduces the target prefix consumed so far.",
        ],
        correctness:
            "After each step the emitted delta reconstructs exactly the target prefix already scanned: a literal contributes the byte just consumed and a block reference contributes a base block equal to the current window. The window then advances by the amount contributed. When the scan ends the delta reconstructs the whole target. The weak checksum only filters candidates, and the strong checksum plus the exact block comparison prevent false matches.",
        complexityRationale:
            "Indexing the base costs one linear pass, and each target position performs constant work for the rolling update and expected constant work for the hash lookup. The block index stores one entry per base block, so space is O(base).",
        uses: [
            "Efficient file synchronization over slow links",
            "Incremental backups and container layer transfer",
            "Delta encoding in version control and distribution systems",
        ],
        references: [
            "Tridgell and Mackerras, The rsync algorithm, Technical Report TR-CS-96-05, Australian National University, 1996",
            "Tridgell, Efficient Algorithms for Sorting and Synchronization, PhD thesis, 1999",
        ],
        workedExample:
            'With base "ABCDEFGHIJKLMNOP" and 4-byte blocks, the target "ABCDxxIJKLMNOPyy" starts with "ABCD", which matches block 0, so the delta begins with a reference. The next two characters "xx" match nothing and are sent literally. The window then reaches "IJKL" and "MNOP", which match blocks 2 and 3, and the trailing "yy" is literal again.',
    },
};

export default module;
