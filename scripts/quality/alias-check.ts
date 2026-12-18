/**
 * alias-check.ts - Flag catalog entries that may be the same algorithm.
 *
 * Ids are unique by construction, but two entries can still describe one
 * algorithm under different names (an alias). This compares display names by
 * their significant words and reports pairs that share most of them, so a
 * human can decide. It is a review aid, not a hard gate.
 *
 * Run with: bun scripts/quality/alias-check.ts [--threshold 0.6]
 */

import { MANIFEST } from "../../src/core/manifest.ts";

/** Words that carry no identifying meaning in an algorithm name. */
const STOP = new Set([
    "algorithm",
    "method",
    "the",
    "of",
    "and",
    "a",
    "an",
    "for",
    "by",
    "with",
    "via",
    "using",
]);

/** @returns The significant lowercase words of a display name. */
function words(name: string): Set<string> {
    return new Set(
        name
            .toLowerCase()
            .replace(/[^a-z0-9 ]/g, " ")
            .split(/\s+/)
            .filter((word) => word.length > 1 && !STOP.has(word)),
    );
}

const thresholdArg = process.argv.indexOf("--threshold");
const threshold = thresholdArg === -1 ? 0.6 : Number(process.argv[thresholdArg + 1] ?? 0.6);
if (!Number.isFinite(threshold)) {
    console.error(`Invalid --threshold value: ${process.argv[thresholdArg + 1]}`);
    process.exit(2);
}

const entries = MANIFEST.map((meta) => ({ id: meta.id, name: meta.name, words: words(meta.name) }));

const pairs: Array<{ a: string; b: string; shared: string; score: number }> = [];
for (let i = 0; i < entries.length; i += 1) {
    for (let j = i + 1; j < entries.length; j += 1) {
        const left = entries[i]!;
        const right = entries[j]!;
        // Only compare entries in a plausible neighborhood: one significant
        // shared word at least.
        const shared = [...left.words].filter((word) => right.words.has(word));
        if (shared.length < 2) continue;
        const union = new Set([...left.words, ...right.words]);
        const score = shared.length / union.size;
        if (score >= threshold) {
            pairs.push({ a: left.id, b: right.id, shared: shared.join("+"), score });
        }
    }
}

pairs.sort((x, y) => y.score - x.score);

console.log(`Catalog entries: ${MANIFEST.length}`);
console.log(`Suspicious pairs at threshold ${threshold}: ${pairs.length}`);
for (const pair of pairs.slice(0, 60)) {
    console.log(`  ${pair.score.toFixed(2)}  ${pair.a}  <->  ${pair.b}   (${pair.shared})`);
}
if (pairs.length > 60) {
    console.log(`  ... ${pairs.length - 60} more`);
}
