/**
 * useDiscovery.ts – Local-only discovery state: recently opened algorithms,
 * visit dates (for a consecutive-day streak), explored categories, and quiz
 * wins.
 *
 * Everything here stays in localStorage on the learner's device; nothing is
 * sent anywhere. The selection helpers are exported as pure functions so they
 * can be unit tested with injected dates and a seeded random source instead of
 * the real clock.
 */

import { computed, ref, watch } from "vue";
import { ensureCatalog, getAllAlgorithms, getAlgorithm } from "@/core";
import type { AlgorithmMeta } from "@/core/manifest";
import type { AlgorithmCategory } from "@/types";

const RECENT_KEY = "algoviz-discovery-recent";
const VISITS_KEY = "algoviz-discovery-visits";
const CATEGORIES_KEY = "algoviz-discovery-categories";
const QUIZZES_KEY = "algoviz-discovery-quizzes";

/** How many recently opened ids are remembered (also the random-pick exclusion window). */
export const RECENT_LIMIT = 20;

/** @returns Whether a stored value really is an array of strings. */
function isStringArray(value: unknown): value is string[] {
    return Array.isArray(value) && value.every((item) => typeof item === "string");
}

/** Read a JSON value from storage, falling back when it is missing or invalid. */
function load<T>(key: string, fallback: T, isValid: (value: unknown) => value is T): T {
    try {
        if (typeof localStorage === "undefined") {
            return fallback;
        }
        const raw = localStorage.getItem(key);
        if (raw === null) {
            return fallback;
        }
        const parsed: unknown = JSON.parse(raw);
        return isValid(parsed) ? parsed : fallback;
    } catch {
        return fallback;
    }
}

/** Write a JSON value to storage without throwing when storage is blocked. */
function save(key: string, value: unknown): void {
    try {
        if (typeof localStorage !== "undefined") {
            localStorage.setItem(key, JSON.stringify(value));
        }
    } catch {
        // Storage can be unavailable; discovery state is then session-local only.
    }
}

/** Ids opened most recently, newest first. */
export const recentIds = ref<string[]>(load(RECENT_KEY, [], isStringArray));

/** Local calendar dates (YYYY-MM-DD) on which an algorithm was opened. */
export const visitDates = ref<string[]>(load(VISITS_KEY, [], isStringArray));

/** Categories the learner has opened at least one algorithm from. */
export const exploredCategories = ref<string[]>(load(CATEGORIES_KEY, [], isStringArray));

/** Number of quizzes answered correctly in full. */
export const quizzesWon = ref<number>(
    load(
        QUIZZES_KEY,
        0,
        (value): value is number => typeof value === "number" && Number.isFinite(value),
    ),
);

watch(recentIds, (value) => save(RECENT_KEY, value), { deep: true });
watch(visitDates, (value) => save(VISITS_KEY, value), { deep: true });
watch(exploredCategories, (value) => save(CATEGORIES_KEY, value), { deep: true });
watch(quizzesWon, (value) => save(QUIZZES_KEY, value));

/** @returns A local calendar date key (YYYY-MM-DD), not UTC. */
export function toDateKey(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

/** Parse a YYYY-MM-DD key as local noon, avoiding DST edge cases. */
function parseDateKey(key: string): Date {
    const [year, month, day] = key.split("-").map(Number);
    return new Date(year ?? 1970, (month ?? 1) - 1, day ?? 1, 12);
}

/** @returns A copy of the date shifted by a number of days. */
function addDays(date: Date, offset: number): Date {
    const next = new Date(date);
    next.setDate(next.getDate() + offset);
    next.setHours(12, 0, 0, 0);
    return next;
}

/**
 * Count consecutive visited days ending today (or yesterday, so a streak is
 * still alive until the learner misses a whole day).
 *
 * @param dates Visit-date keys, in any order.
 * @param today The reference date key, injected so tests need no clock.
 */
export function computeStreak(dates: readonly string[], today: string): number {
    const visited = new Set(dates);
    let cursor = parseDateKey(today);
    if (!visited.has(toDateKey(cursor))) {
        cursor = addDays(cursor, -1);
    }
    let streak = 0;
    while (visited.has(toDateKey(cursor))) {
        streak += 1;
        cursor = addDays(cursor, -1);
    }
    return streak;
}

/** A small stable hash so the daily pick is the same for everyone on a date. */
function hash(text: string): number {
    let value = 0;
    for (let i = 0; i < text.length; i += 1) {
        value = (value * 31 + text.charCodeAt(i)) | 0;
    }
    return Math.abs(value);
}

/**
 * Pick the algorithm of the day deterministically from the local date.
 *
 * @param pool Candidate algorithms (the catalog order defines the result).
 * @param date The local date, injected for tests.
 * @returns The chosen algorithm, or null for an empty pool.
 */
export function pickAlgorithmOfTheDay(
    pool: readonly AlgorithmMeta[],
    date: Date = new Date(),
): AlgorithmMeta | null {
    if (pool.length === 0) {
        return null;
    }
    return pool[hash(toDateKey(date)) % pool.length] ?? null;
}

export interface PickOptions {
    /** Restrict the pick to one category. */
    category?: AlgorithmCategory | null;
    /** Ids to avoid when possible (recent picks); ignored if it would leave nothing. */
    exclude?: readonly string[];
    /** Random source in [0, 1); injectable so tests are deterministic. */
    random?: () => number;
}

/**
 * Pick a random algorithm, optionally scoped to a category and skipping
 * recently seen ids. Falls back to the full scoped pool when every candidate
 * is excluded, so it never returns null for a non-empty pool.
 */
export function pickRandomAlgorithm(
    pool: readonly AlgorithmMeta[],
    options: PickOptions = {},
): AlgorithmMeta | null {
    const { category = null, exclude = [], random = Math.random } = options;
    const scoped = category ? pool.filter((item) => item.category === category) : [...pool];
    if (scoped.length === 0) {
        return null;
    }
    const excluded = new Set(exclude);
    const fresh = scoped.filter((item) => !excluded.has(item.id));
    const candidates = fresh.length > 0 ? fresh : scoped;
    const index = Math.min(candidates.length - 1, Math.floor(random() * candidates.length));
    return candidates[index] ?? null;
}

export interface Achievement {
    id: string;
    label: string;
    earned: boolean;
}

/** The counters achievements are derived from. */
export interface AchievementInput {
    /** Whether any algorithm has been opened. */
    visited: boolean;
    /** Number of distinct categories explored. */
    categoryCount: number;
    /** Quizzes won so far. */
    quizzesWon: number;
    /** Current consecutive-day streak. */
    streak: number;
}

/** @returns Every achievement with its earned flag, in display order. */
export function computeAchievements(input: AchievementInput): Achievement[] {
    return [
        { id: "first-run", label: "First run", earned: input.visited },
        {
            id: "ten-categories",
            label: "10 categories explored",
            earned: input.categoryCount >= 10,
        },
        { id: "five-quizzes", label: "5 quizzes won", earned: input.quizzesWon >= 5 },
        { id: "seven-day-streak", label: "7-day streak", earned: input.streak >= 7 },
    ];
}

/** Record opening an algorithm: recent list, explored category, and the visit date. */
export function recordVisit(id: string, date: Date = new Date()): void {
    recentIds.value = [id, ...recentIds.value.filter((item) => item !== id)].slice(0, RECENT_LIMIT);

    const markCategory = (meta: AlgorithmMeta | null): void => {
        if (meta && !exploredCategories.value.includes(meta.category)) {
            exploredCategories.value = [...exploredCategories.value, meta.category];
        }
    };
    const meta = getAlgorithm(id);
    if (meta) {
        markCategory(meta);
    } else {
        // A deep link can open before its catalog shard has landed; count the
        // category once the catalog resolves instead of dropping the visit.
        void ensureCatalog()
            .then(() => markCategory(getAlgorithm(id)))
            .catch(() => {});
    }

    const key = toDateKey(date);
    if (!visitDates.value.includes(key)) {
        visitDates.value = [...visitDates.value, key];
    }
}

/** Count one fully correct quiz. */
export function recordQuizWin(): void {
    quizzesWon.value += 1;
}

export function useDiscovery() {
    /** Consecutive visited days ending today. */
    const streak = computed(() => computeStreak(visitDates.value, toDateKey(new Date())));

    /** Achievements derived from the current counters. */
    const achievements = computed(() =>
        computeAchievements({
            visited: visitDates.value.length > 0,
            categoryCount: exploredCategories.value.length,
            quizzesWon: quizzesWon.value,
            streak: streak.value,
        }),
    );

    return {
        recentIds,
        visitDates,
        exploredCategories,
        quizzesWon,
        streak,
        achievements,
        recordVisit,
        recordQuizWin,
        /** Random pick from the whole catalog, skipping recent ids. */
        pickRandom: (options: PickOptions = {}) =>
            pickRandomAlgorithm(getAllAlgorithms(), { exclude: recentIds.value, ...options }),
        /** Algorithm of the day for a given local date (today by default). */
        algorithmOfTheDay: (date: Date = new Date()) =>
            pickAlgorithmOfTheDay(getAllAlgorithms(), date),
    };
}
