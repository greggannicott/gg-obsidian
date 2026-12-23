import { App, prepareFuzzySearch, setIcon, SuggestModal } from "obsidian";
import { showModalBusy } from "./modal-busy";

// A single key/value pair rendered beneath a suggestion's title. Omit `label`
// to display just the value.
export type ConductorSelectorMeta = {
	label?: string;
	value: string;
	// Set false for short, authored descriptions that should show in full.
	truncate?: boolean;
};

const META_VALUE_MAX_LENGTH = 40;

// Display-only truncation of a value (searching always uses the full text from
// getSearchTexts/getSearchText, never the rendered string).
function truncateText(value: string, maxLength: number): string {
	if (value.length <= maxLength) return value;
	return value.slice(0, maxLength - 3) + "...";
}

function truncateMetaValue(value: string): string {
	return truncateText(value, META_VALUE_MAX_LENGTH);
}

// Match strength of a query against a search field: 0 when the query equals
// the whole field, otherwise 1 for a fuzzy match. Lower is stronger.
function getMatchTier(query: string, field: string): number {
	return query.toLowerCase() === field.trim().toLowerCase() ? 0 : 1;
}

export type ConductorSelectorGrouping<T> = {
	id: string;
	label: string;
	// Optional Cmd+<key> shortcut to make this the active grouping at runtime.
	toggleKey?: string;
	buildGroups: (items: T[]) => { header: string; items: T[] }[];
};

export type ConductorSelectorOptions<T> = {
	items: T[];
	// When set, the modal opens immediately and loads its items
	// asynchronously, showing `loadingText` until the promise resolves.
	loadItems?: () => Promise<T[]>;
	// Text shown while `loadItems` is in flight. Defaults to "Loading…".
	loadingText?: string;
	// Items rendered ahead of the regular list, outside any grouping or Recent
	// section. Static leading items are single-select only; dynamic leading
	// items also work in multi-select. They still participate in search.
	leadingItems?: T[];
	// Dynamic leading items computed from the current query. When provided,
	// these replace `leadingItems` and are always shown at the top (they do
	// not need to fuzzy-match the query), so they can reflect the typed value.
	getLeadingItems?: (query: string) => T[];
	// Multi-select only: when a dynamic leading item is toggled on, replace it
	// in the selection with the returned item (e.g. a staged item added to
	// `items`) and re-render the list. Return null to leave it as-is.
	promoteLeadingItem?: (item: T) => T | null;
	placeholder?: string;
	emptyText?: string;
	// Pre-fills the search input on open.
	initialValue?: string;
	// Highlights this item when the list renders, so opening a picker shows
	// the current value rather than always starting at the first row.
	initialSelectedItem?: T;
	defaultItem?: T;
	getText: (item: T, ctx?: { activeGrouping: string | null }) => string;
	// Optional fixed-width chip rendered before the title (e.g. a creation time).
	getTitlePrefix?: (item: T) => string | null;
	// Text the query is matched against; defaults to getText.
	getSearchText?: (item: T) => string;
	// Maximum length used to truncate the displayed title with an ellipsis.
	// Searching always uses the full text from getText/getSearchText*.
	titleMaxLength?: number;
	// Alternative to getSearchText: fields matched independently, so a query
	// must be satisfied within a single field rather than spanning across them.
	// The item matches when any field matches; the best score wins for ranking.
	getSearchTexts?: (item: T) => string[];
	// Optional muted second line rendered beneath the text.
	getSubtext?: (item: T) => string | null;
	// Optional additional small lines rendered beneath the subtext (e.g. notes).
	getDetails?: (item: T) => string[] | null;
	// Optional cover image URL rendered as a thumbnail on the left of the row.
	// When absent the row renders without the image.
	getCover?: (item: T) => string | null;
	// Optional meta key/value pairs rendered beneath the title (labels may be
	// omitted for bare values).
	getMeta?: (
		item: T,
		ctx?: { activeGrouping: string | null },
	) => ConductorSelectorMeta[] | null;
	// Optional single meta value rendered right-aligned on the title line
	// (e.g. a rating shown as stars), independent of getMeta.
	getTitleRightMeta?: (
		item: T,
		ctx?: { activeGrouping: string | null },
	) => string | null;
	// Optional trailing badges rendered at the end of the row (e.g. emojis).
	getBadges?: (item: T) => string[];
	// Deterministic ordering for grouped views (applied after filtering).
	sortItems?: (a: T, b: T) => number;
	// While searching, rank grouped results (and their group headers) by match
	// relevance — exact field matches first, then fuzzy score — instead of the
	// deterministic order. No query keeps the deterministic order. Off by default.
	rankGroupsByRelevance?: boolean;
	// The first grouping is the default (active on open). By convention the
	// caller orders the array accordingly.
	groupings?: ConductorSelectorGrouping<T>[];
	// Which grouping is active on open. When set, overrides the first-grouping
	// default; `null` opens on the flat list. When unset the first grouping is
	// used (existing behaviour).
	initialGroupingId?: string | null;
	// Multi-select mode: click or Cmd/Ctrl+Space toggles items, Enter confirms
	// the selection set. Only meaningful via showMulti().
	multiSelect?: boolean;
	// Multi-select only: when nothing is checked, Enter confirms an empty
	// selection instead of auto-selecting the highlighted/first item.
	allowEmptySelection?: boolean;
	// Multi-select only: also confirm with Cmd/Ctrl+Enter from any row, and
	// let plain Enter activate a dynamic leading item (e.g. "Create …")
	// instead of confirming the selection set.
	confirmWithModEnter?: boolean;
	// Multi-select only: items already checked when the modal opens.
	initialSelection?: T[];
	// Opts the picker into accepting text that matches no item. While searching,
	// the query is offered as a final suggestion; choosing it passes the text
	// through this factory so the caller decides how a not-yet-existing value is
	// represented. Omitting it (the default) limits selection to `items`.
	// Single-select only.
	getCustomItem?: (text: string) => T;
	// When set, remembers the last `recentLimit` selections under this key in
	// localStorage. While the query is empty (and no custom query is active),
	// those recent items are shown first as a "Recent" section, deduplicated
	// against the current items list and against each other. Off by default.
	recentKey?: string;
	// Stable identity used to key recent selections in storage (e.g. a note
	// path). Defaults to JSON.stringify for objects/arrays, or String(item).
	getRecentItemId?: (item: T) => string;
	// Max recent items to remember/show. Defaults to 10.
	recentLimit?: number;
	onSelect?: (item: T) => void;
	// Single-select only: run this after a choice while the picker stays open
	// behind a spinner. Return false to keep it open for another attempt.
	onSelectAsync?: (item: T) => Promise<boolean>;
	busyMessage?: string;
	// Opts the picker into server-side search. When set, `items` is ignored and
	// the modal calls this (debounced) for every query instead of filtering
	// locally. Results replace the list; ranking is whatever the callback
	// returns. Behaviour is unchanged when this is unset.
	searchItems?: (query: string) => Promise<T[]>;
	// Minimum trimmed query length before searchItems is called. Defaults to 2,
	// matching the BFF's song search.
	searchMinLength?: number;
	// Debounce applied before calling searchItems. Defaults to 300 ms.
	searchDebounceMs?: number;
};

const RECENT_LIMIT_DEFAULT = 10;
const RECENT_STORAGE_PREFIX = "conductor-selector-recent:";

function getRecentItemIdDefault<T>(item: T): string {
	if (typeof item === "string") return item;
	if (typeof item === "number" || typeof item === "boolean") {
		return String(item);
	}
	try {
		return JSON.stringify(item);
	} catch {
		return String(item);
	}
}

function loadRecentIds(key: string): string[] {
	try {
		const raw = localStorage.getItem(RECENT_STORAGE_PREFIX + key);
		if (!raw) return [];
		const parsed = JSON.parse(raw);
		if (!Array.isArray(parsed)) return [];
		return parsed.filter((id): id is string => typeof id === "string");
	} catch {
		return [];
	}
}

function saveRecentIds(key: string, ids: string[]): void {
	try {
		localStorage.setItem(
			RECENT_STORAGE_PREFIX + key,
			JSON.stringify(ids),
		);
	} catch {
		// Storage may be full/disabled; ignore.
	}
}

function recordRecentSelection<T>(
	key: string,
	item: T,
	getId: (item: T) => string,
	limit: number,
): void {
	if (limit <= 0) return;
	const id = getId(item);
	const ids = loadRecentIds(key).filter((existing) => existing !== id);
	ids.unshift(id);
	saveRecentIds(key, ids.slice(0, limit));
}

type ConductorSelectorEntry<T> =
	| {
			kind: "header";
			title: string;
		}
	| {
			kind: "item";
			item: T;
		}
	| {
			// Text no item matches; only offered when getCustomItem is set.
			kind: "custom";
			text: string;
		};

// The parts of Obsidian's internal suggestion chooser we need. `chooser` isn't
// part of the public typings, but it is how the list's selected row is set.
type ConductorSuggestChooser<T> = {
	setSuggestions(values: T[] | null): void;
	setSelectedItem(
		index: number,
		evt?: MouseEvent | KeyboardEvent | null,
	): void;
};

export class ConductorSelectorModal<T> extends SuggestModal<
	ConductorSelectorEntry<T>
> {
	private options: ConductorSelectorOptions<T>;
	private activeGroupingId: string | null;
	private handleToggleKeydown: ((e: KeyboardEvent) => void) | null = null;
	// Set by show(); resolves with null when the modal closes without a selection.
	private resolveSelection: ((item: T | null) => void) | null = null;
	// Set by showMulti*(); resolves with null when the modal closes without
	// confirming, or with the confirmed selection set.
	private resolveMultiSelection: ((items: T[] | null) => void) | null = null;
	private readonly multiSelect: boolean;
	private selectedItems: Set<T> = new Set();
	private itemByElement = new WeakMap<HTMLElement, T>();
	private entryByElement = new WeakMap<HTMLElement, ConductorSelectorEntry<T>>();
	private suggestionListEl: HTMLElement | null = null;
	// Dynamic leading items from the most recent render, so a multi-select
	// toggle can tell whether the chosen row was a leading item (fresh objects
	// are returned on every getLeadingItems call).
	private lastLeadingItems: T[] = [];
	private readonly getRecentItemId: (item: T) => string;
	private readonly recentLimit: number;
	private busy = false;
	private closedWhileBusy = false;
	private hideBusy: (() => void) | null = null;
	// Async (server-side) search state. Only used when options.searchItems is set.
	private searchResults: T[] = [];
	private searchResolvedQuery: string | null = null;
	private searchInFlightQuery: string | null = null;
	private searchError: string | null = null;
	private searchTimer: number | null = null;
	private searchToken = 0;

	constructor(app: App, options: ConductorSelectorOptions<T>) {
		super(app);
		this.modalEl.addClass("conductor-selector-modal");
		this.options = options;
		this.multiSelect = options.multiSelect ?? false;
		// The plugin's selectors routinely list far more than Obsidian's default
		// 100 suggestion cap (e.g. hundreds of tasks), which silently hid entire
		// groups. Raise the cap so every item can render.
		this.limit = 100000;
		this.getRecentItemId =
			options.getRecentItemId ?? getRecentItemIdDefault;
		this.recentLimit = options.recentLimit ?? RECENT_LIMIT_DEFAULT;
		this.activeGroupingId =
			options.initialGroupingId !== undefined
				? options.initialGroupingId
				: (options.groupings?.[0]?.id ?? null);
		for (const item of options.initialSelection ?? []) {
			this.selectedItems.add(item);
		}

		if (options.placeholder) this.setPlaceholder(options.placeholder);
		if (options.emptyText) this.emptyStateText = options.emptyText;
		this.updateInstructions();
	}

	onOpen(): void {
		this.applyInitialSelectedItem();
		if (this.options.loadItems) {
			this.emptyStateText = "";
		}
		super.onOpen();
		if (this.options.loadItems) {
			const loader = this.options.loadItems;
			const loadingText = this.options.loadingText ?? "Loading…";
			const emptyText = this.options.emptyText ?? "";
			this.inputEl.disabled = true;
			this.hideBusy = showModalBusy(this.modalEl, loadingText);
			void loader()
				.then((items) => {
					this.hideBusy?.();
					this.hideBusy = null;
					this.inputEl.disabled = false;
					this.options.items = items ?? [];
					this.emptyStateText = emptyText;
					this.inputEl.dispatchEvent(new Event("input"));
					this.inputEl.focus();
				})
				.catch((error) => {
					this.hideBusy?.();
					this.hideBusy = null;
					this.inputEl.disabled = false;
					this.emptyStateText = `Failed to load: ${
						error instanceof Error ? error.message : String(error)
					}`;
					this.inputEl.dispatchEvent(new Event("input"));
					this.inputEl.focus();
				});
		}
		this.applyInstructionHighlight();
		if (this.options.initialValue) {
			this.inputEl.value = this.options.initialValue;
			this.inputEl.select();
			this.inputEl.dispatchEvent(new Event("input"));
		}
		this.handleToggleKeydown = (e: KeyboardEvent) => {
			if (e.isComposing) return;

			// Capture phase on modalEl so this runs before Obsidian's own
			// Enter handler on the search input.
			if (
				this.multiSelect &&
				this.options.confirmWithModEnter &&
				(e.metaKey || e.ctrlKey) &&
				e.key === "Enter"
			) {
				e.preventDefault();
				e.stopPropagation();
				this.confirmMultiSelection(e, null);
				return;
			}

			if (
				this.multiSelect &&
				(e.ctrlKey || e.metaKey) &&
				e.code === "Space"
			) {
				e.preventDefault();
				this.toggleHighlightedSelection();
				return;
			}

			// Only allow switching when not searching.
			if (this.inputEl.value.trim().length > 0) return;
			// Require Cmd (macOS) so normal typing works.
			if (!e.metaKey) return;

			const grouping = this.options.groupings?.find(
				(g) =>
					g.toggleKey &&
					e.key.toLowerCase() === g.toggleKey.toLowerCase(),
			);
			if (!grouping) return;

			e.preventDefault();
			// Toggling the active grouping returns to the flat list.
			this.activeGroupingId =
				grouping.id === this.activeGroupingId
					? null
					: grouping.id;
			this.updateInstructions();
			this.inputEl.dispatchEvent(new Event("input"));
		};
		this.modalEl.addEventListener(
			"keydown",
			this.handleToggleKeydown,
			true,
		);
	}

	/**
	 * Keep the highlighted row sensible whenever the suggestion list renders.
	 * Obsidian resets the selection to the first row on every update, so wrap
	 * the chooser's `setSuggestions` rather than setting the row once.
	 *
	 * - If an explicit initial item is configured, highlight it when present.
	 * - Otherwise (and also as a fallback when filtering), avoid landing on a
	 *   group header and auto-highlight the sole actionable result when there
	 *   is only one.
	 */
	private applyInitialSelectedItem(): void {
		const initialItem = this.options.initialSelectedItem;

		const chooser = (
			this as unknown as {
				chooser?: ConductorSuggestChooser<ConductorSelectorEntry<T>>;
			}
		).chooser;
		if (!chooser) return;

		const isActionable = (
			entry: ConductorSelectorEntry<T> | undefined,
		): boolean => entry?.kind === "item" || entry?.kind === "custom";

		const setSuggestions = chooser.setSuggestions.bind(chooser);
		chooser.setSuggestions = (values) => {
			setSuggestions(values);
			if (!values || values.length === 0) return;

			if (initialItem !== undefined) {
				const initialIndex = values.findIndex(
					(entry) =>
						entry.kind === "item" && entry.item === initialItem,
				);
				if (initialIndex >= 0) {
					chooser.setSelectedItem(initialIndex, null);
					return;
				}
			}

			const actionableIndexes: number[] = [];
			for (let i = 0; i < values.length; i++) {
				if (isActionable(values[i])) actionableIndexes.push(i);
			}
			if (actionableIndexes.length === 0) return;

			// If only one actionable option is visible, highlight it so Enter
			// confirms it without extra navigation.
			if (actionableIndexes.length === 1) {
				chooser.setSelectedItem(actionableIndexes[0], null);
				return;
			}

			// Don't leave focus on a non-selectable group header.
			const selectedIndex =
				(
					chooser as unknown as {
						selectedItem?: number;
					}
				).selectedItem ?? 0;
			if (!isActionable(values[selectedIndex])) {
				chooser.setSelectedItem(actionableIndexes[0], null);
			}
		};
	}

	onClose(): void {
		if (this.busy) {
			this.closedWhileBusy = true;
		}
		if (this.handleToggleKeydown) {
			this.modalEl.removeEventListener(
				"keydown",
				this.handleToggleKeydown,
				true,
			);
			this.handleToggleKeydown = null;
		}
		if (this.searchTimer !== null) {
			window.clearTimeout(this.searchTimer);
			this.searchTimer = null;
		}
		// Discard any in-flight response so it cannot re-render a closed modal.
		this.searchToken++;
		// Obsidian closes the modal BEFORE invoking onChooseSuggestion, so a
		// selection may still land after onClose. Defer the fallback resolve
		// by one macrotask; choosing nulls the resolvers first and wins.
		// An async selection owns the resolver until its work finishes.
		setTimeout(() => {
			if (this.busy) return;
			this.resolveSelection?.(null);
			this.resolveSelection = null;
			this.resolveMultiSelection?.(null);
			this.resolveMultiSelection = null;
		}, 0);
		super.onClose();
	}

	// Resolve recent items (by stored identity) from the full items list.
	// Only used when the query is empty and recentKey is set.
	private getRecentItems(): T[] {
		const key = this.options.recentKey;
		if (!key || this.multiSelect || this.recentLimit <= 0) return [];
		const ids = loadRecentIds(key);
		if (ids.length === 0) return [];
		const itemById = new Map<string, T>();
		for (const item of this.options.items ?? []) {
			itemById.set(this.getRecentItemId(item), item);
		}
		const recent: T[] = [];
		const seen = new Set<string>();
		for (const id of ids) {
			if (seen.has(id)) continue;
			const item = itemById.get(id);
			if (!item) continue;
			recent.push(item);
			seen.add(id);
			if (recent.length >= this.recentLimit) break;
		}
		return recent;
	}

	// Fields the query is matched against. Each is matched independently, so a
	// query has to be satisfied within one field rather than across them.
	private getSearchFields(): (item: T) => string[] {
		const getSingleText = this.options.getSearchText ?? this.options.getText;
		return this.options.getSearchTexts ?? ((item: T) => [getSingleText(item)]);
	}

	// The "use what I typed" row, offered only when the picker opted in
	// (getCustomItem) and the query doesn't exactly match an existing item.
	// It goes last so matches stay ahead of it; when nothing matches it is the
	// only row, so Enter accepts it straight away.
	private getCustomEntry(
		q: string,
		allItems: T[],
	): ConductorSelectorEntry<T> | null {
		if (!q || this.multiSelect || !this.options.getCustomItem) return null;
		const getSearchFields = this.getSearchFields();
		const exists = allItems.some((item) =>
			getSearchFields(item).some(
				(field) => field.trim().toLowerCase() === q.toLowerCase(),
			),
		);
		return exists ? null : { kind: "custom", text: q };
	}

	// Server-side search. Returns the rows for the query answered so far and
	// schedules a debounced request when a new query needs one. Rendering the
	// "Searching…" empty state keeps the modal responsive while it waits.
	private getSearchSuggestions(query: string): ConductorSelectorEntry<T>[] {
		const q = query.trim();
		const minLength = this.options.searchMinLength ?? 2;

		if (q.length < minLength) {
			this.searchResults = [];
			this.searchResolvedQuery = null;
			this.searchInFlightQuery = null;
			this.searchError = null;
			this.emptyStateText =
				this.options.emptyText ?? `Type at least ${minLength} characters`;
			return [];
		}

		if (q !== this.searchResolvedQuery && q !== this.searchInFlightQuery) {
			this.scheduleSearch(q);
		}

		if (this.searchResolvedQuery !== q) {
			this.emptyStateText = "Searching…";
			return [];
		}
		if (this.searchError) {
			this.emptyStateText = this.searchError;
			return [];
		}
		if (this.searchResults.length === 0) {
			this.emptyStateText = "No results";
			return [];
		}

		this.emptyStateText = this.options.emptyText ?? "";
		return this.searchResults.map((item) => ({ kind: "item" as const, item }));
	}

	private scheduleSearch(q: string): void {
		const searchItems = this.options.searchItems;
		if (!searchItems) return;

		if (this.searchTimer !== null) {
			window.clearTimeout(this.searchTimer);
			this.searchTimer = null;
		}

		this.searchInFlightQuery = q;
		const token = ++this.searchToken;
		const delay = this.options.searchDebounceMs ?? 300;

		this.searchTimer = window.setTimeout(() => {
			this.searchTimer = null;
			void (async () => {
				try {
					const results = await searchItems(q);
					if (token !== this.searchToken) return;
					this.searchResults = results;
					this.searchError = null;
				} catch (error) {
					if (token !== this.searchToken) return;
					this.searchResults = [];
					this.searchError =
						error instanceof Error ? error.message : String(error);
				}
				this.searchResolvedQuery = q;
				this.searchInFlightQuery = null;
				this.inputEl.dispatchEvent(new Event("input"));
			})();
		}, delay);
	}

	getSuggestions(query: string): ConductorSelectorEntry<T>[] {
		if (this.options.searchItems) {
			return this.getSearchSuggestions(query);
		}

		const q = query.trim();
		const leadingItems = this.options.getLeadingItems
			? this.options.getLeadingItems(q)
			: this.multiSelect
				? []
				: [...(this.options.leadingItems ?? [])];
		this.lastLeadingItems = this.options.getLeadingItems ? leadingItems : [];
		const leadingSet = new Set(leadingItems);
		const allItems = [
			...leadingItems,
			...(this.options.items ?? []).filter((item) => !leadingSet.has(item)),
		];
		let items = allItems;
		// Match relevance per item (lower tier is a stronger match), used to
		// rank grouped results while searching.
		const relevance = new Map<T, { tier: number; score: number }>();

		if (q.length > 0) {
			const search = prepareFuzzySearch(q);
			const getSearchTexts = this.getSearchFields();
			items = items
				.map((item) => {
					let best: NonNullable<ReturnType<typeof search>> | null = null;
					let bestTier = 1;
					for (const field of getSearchTexts(item)) {
						if (!field.trim()) continue;
						const result = search(field);
						if (!result) continue;
						const tier = getMatchTier(q, field);
						if (
							!best ||
							tier < bestTier ||
							(tier === bestTier && result.score > best.score)
						) {
							best = result;
							bestTier = tier;
						}
					}
					if (best) {
						relevance.set(item, { tier: bestTier, score: best.score });
					}
					return { item, best };
				})
				.filter(
					(m): m is { item: T; best: NonNullable<ReturnType<typeof search>> } =>
						m.best !== null,
				)
				.sort((a, b) => b.best.score - a.best.score)
				.map((m) => m.item);
		}

		// Dynamic leading items (getLeadingItems) always show at the top and
		// are not subject to fuzzy filtering; static leadingItems keep the
		// existing "only show when they match" behavior.
		const visibleLeadingItems = this.options.getLeadingItems
			? leadingItems
			: leadingItems.filter((item) => items.includes(item));
		const leadingEntries: ConductorSelectorEntry<T>[] = visibleLeadingItems.map(
			(item) => ({ kind: "item" as const, item }),
		);
		items = items.filter((item) => !leadingSet.has(item));

		const customEntry = this.getCustomEntry(q, allItems);

		const grouping = this.getActiveGrouping();
		if (!grouping) {
			if (q.length === 0 && this.options.sortItems) {
				items.sort(this.options.sortItems);
			}
			const regularEntries: ConductorSelectorEntry<T>[] = items.map((item) => ({
				kind: "item" as const,
				item,
			}));
			const flatEntries: ConductorSelectorEntry<T>[] = [
				...leadingEntries,
				...regularEntries,
			];
			if (q.length === 0) {
				const recentItems = this.getRecentItems();
				if (recentItems.length > 0) {
					const shown = new Set(recentItems.map((item) => this.getRecentItemId(item)));
					const entries: ConductorSelectorEntry<T>[] = [
						...leadingEntries,
						{ kind: "header", title: "Recent" },
						...recentItems.map((item) => ({ kind: "item" as const, item })),
						{ kind: "header", title: "All" },
						...regularEntries.filter(
							(entry) =>
								entry.kind !== "item" ||
								!shown.has(this.getRecentItemId(entry.item)),
						),
					];
					return entries;
				}
			}
			if (customEntry) flatEntries.push(customEntry);
			return flatEntries;
		}

		const searching = q.length > 0;

		const relevanceOf = (item: T): { tier: number; score: number } =>
			relevance.get(item) ?? { tier: 1, score: 0 };

		const compareItemsByRelevance = (a: T, b: T): number => {
			const ra = relevanceOf(a);
			const rb = relevanceOf(b);
			if (ra.tier !== rb.tier) return ra.tier - rb.tier;
			if (ra.score !== rb.score) return rb.score - ra.score;
			return this.options.sortItems?.(a, b) ?? 0;
		};

		const groupBestRelevance = (
			groupItems: T[],
		): { tier: number; score: number } => {
			let best = { tier: 1, score: -Infinity };
			for (const item of groupItems) {
				const r = relevanceOf(item);
				if (r.tier < best.tier || (r.tier === best.tier && r.score > best.score)) {
					best = r;
				}
			}
			return best;
		};

		// Grouped views keep a deterministic order rather than fuzzy rank,
		// unless the picker opts into ranking by match relevance while
		// searching (rankGroupsByRelevance).
		if (searching && this.options.rankGroupsByRelevance) {
			items.sort(compareItemsByRelevance);
		} else if (this.options.sortItems) {
			items.sort(this.options.sortItems);
		}

		const groups = grouping.buildGroups(items);

		if (searching && this.options.rankGroupsByRelevance) {
			// Move the group containing the strongest match to the top; keep
			// the deterministic header order as a tiebreaker.
			const originalOrder = new Map(groups.map((g, i) => [g, i]));
			const rankedGroups = [...groups].sort((a, b) => {
				const aBest = groupBestRelevance(a.items);
				const bBest = groupBestRelevance(b.items);
				if (aBest.tier !== bBest.tier) return aBest.tier - bBest.tier;
				if (aBest.score !== bBest.score) return bBest.score - aBest.score;
				return (originalOrder.get(a) ?? 0) - (originalOrder.get(b) ?? 0);
			});
			groups.length = 0;
			groups.push(...rankedGroups);
		}

		if (searching) {
			this.dedupeSearchedGroups(groups, q);
		}

		const customEntry2 = this.getCustomEntry(q, allItems);

		if (q.length === 0) {
			const recentItems = this.getRecentItems();
			if (recentItems.length > 0) {
				const entries: ConductorSelectorEntry<T>[] = [
					...leadingEntries,
					{ kind: "header", title: "Recent" },
					...recentItems.map((item) => ({ kind: "item" as const, item })),
				];
				for (const group of groups) {
					if (group.items.length === 0) continue;
					entries.push({ kind: "header", title: group.header });
					for (const item of group.items) {
						entries.push({ kind: "item", item });
					}
				}
				if (customEntry2) entries.push(customEntry2);
				return entries;
			}
		}

		const groupedResult: ConductorSelectorEntry<T>[] = [...leadingEntries];
		for (const group of groups) {
			if (group.items.length === 0) continue;
			groupedResult.push({ kind: "header", title: group.header });
			for (const item of group.items) {
				groupedResult.push({ kind: "item", item });
			}
		}
		if (customEntry2) groupedResult.push(customEntry2);
		return groupedResult;
	}

	// A grouping can list one item under several headers (a note with two
	// topics sits in both). While browsing that's the point, but a search
	// should return each item once: keep it in the group whose header best
	// matches the query — falling back to the highest-ranked group — and drop
	// it from the rest.
	private dedupeSearchedGroups(
		groups: { header: string; items: T[] }[],
		query: string,
	): void {
		const search = prepareFuzzySearch(query);
		const headerRelevance = groups.map((group) => {
			const result = search(group.header);
			return result
				? { tier: getMatchTier(query, group.header), score: result.score }
				: null;
		});

		const isBetterHeaderMatch = (
			candidate: { tier: number; score: number } | null,
			current: { tier: number; score: number } | null,
		): boolean => {
			if (!candidate) return false;
			if (!current) return true;
			if (candidate.tier !== current.tier) {
				return candidate.tier < current.tier;
			}
			return candidate.score > current.score;
		};

		const keepIn = new Map<T, number>();
		groups.forEach((group, index) => {
			for (const item of group.items) {
				const kept = keepIn.get(item);
				if (kept === undefined) {
					keepIn.set(item, index);
					continue;
				}
				if (
					isBetterHeaderMatch(
						headerRelevance[index],
						headerRelevance[kept],
					)
				) {
					keepIn.set(item, index);
				}
			}
		});

		groups.forEach((group, index) => {
			group.items = group.items.filter(
				(item) => keepIn.get(item) === index,
			);
		});
	}

	renderSuggestion(item: ConductorSelectorEntry<T>, el: HTMLElement): void {
		if (item.kind === "header") {
			el.addClass("conductor-suggest-header");
			el.setAttr("aria-disabled", "true");
			el.createDiv({ text: item.title });
			return;
		}

		if (item.kind === "custom") {
			// Distinct from a normal row: the value doesn't exist yet, so say so
			// rather than letting it look like a note that failed to load.
			el.addClass("conductor-suggest-custom");
			this.suggestionListEl = el.parentElement;
			this.entryByElement.set(el, item);
			const customRow = el.createDiv({ cls: "conductor-suggest-row" });
			const customBody = customRow.createDiv({
				cls: "conductor-suggest-body",
			});
			const customTitleRow = customBody.createDiv({
				cls: "conductor-suggest-title-row",
			});
			customTitleRow.createSpan({
				cls: "conductor-suggest-title",
				text: `Use “${item.text}”`,
			});
			customBody.createDiv({
				cls: "conductor-suggest-subtext",
				text: "No matching item",
			});
			return;
		}

		// Track the list container and element->entry mapping so selection
		// logic can find the currently rendered actionable rows.
		this.suggestionListEl = el.parentElement;
		this.itemByElement.set(el, item.item);
		this.entryByElement.set(el, item);

		const row = el.createDiv({ cls: "conductor-suggest-row" });

		const cover = this.options.getCover?.(item.item);
		if (cover) {
			const img = row.createEl("img", { cls: "conductor-suggest-cover" });
			img.src = cover;
			img.loading = "lazy";
		}

		// Title plus supporting lines live in a column next to the cover so
		// the whole row grows as one block.
		const body = row.createDiv({ cls: "conductor-suggest-body" });

		// Multi-select checkbox sits on the title line, right before the title,
		// rather than floating on the far left of the row.
		const titleRow = body.createDiv({ cls: "conductor-suggest-title-row" });
		if (this.multiSelect) {
			const isSelected = this.selectedItems.has(item.item);
			titleRow.createSpan({
				cls: "conductor-suggest-check",
				text: isSelected ? "☑" : "☐",
			});
			if (isSelected) el.addClass("conductor-suggest-selected");
		}
		const displayText = (item: T): string => {
			const text = this.options.getText(item, {
				activeGrouping: this.getActiveGrouping()?.id ?? null,
			});
			return this.options.titleMaxLength
				? truncateText(text, this.options.titleMaxLength)
				: text;
		};
		const titlePrefix = this.options.getTitlePrefix?.(item.item);
		if (titlePrefix) {
			titleRow.createSpan({
				cls: "conductor-suggest-title-prefix",
				text: titlePrefix,
			});
		}
		titleRow.createSpan({
			cls: "conductor-suggest-title",
			text: displayText(item.item),
		});

		const titleMeta = this.options.getTitleRightMeta?.(item.item, {
			activeGrouping: this.activeGroupingId,
		});
		if (titleMeta) {
			titleRow.createSpan({
				cls: "conductor-suggest-title-meta",
				text: titleMeta,
			});
		}

		const meta = this.options.getMeta?.(item.item, {
			activeGrouping: this.getActiveGrouping()?.id ?? null,
		});
		if (meta && meta.length > 0) {
			const metaEl = body.createDiv({ cls: "conductor-suggest-meta" });
			meta.forEach((entry, index) => {
				if (index > 0) {
					metaEl.createSpan({
						cls: "conductor-suggest-meta-sep",
						text: "·",
					});
				}
				if (entry.label) {
					metaEl.createSpan({
						cls: "conductor-suggest-meta-label",
						text: entry.label,
					});
				}
				metaEl.createSpan({
					cls: "conductor-suggest-meta-value",
					text:
						entry.truncate === false
							? entry.value
							: truncateMetaValue(entry.value),
				});
			});
		}

		const subtext = this.options.getSubtext?.(item.item);
		if (subtext) {
			body.createDiv({
				text: subtext,
				cls: "conductor-suggest-subtext",
			});
		}

		const details = this.options.getDetails?.(item.item);
		if (details && details.length > 0) {
			for (const detail of details) {
				body.createDiv({
					text: detail,
					cls: "conductor-suggest-detail",
				});
			}
		}

		const badges = this.options.getBadges?.(item.item);
		if (badges && badges.length > 0) {
			row.createSpan({
				cls: "conductor-suggest-badges",
				text: badges.join(" "),
			});
		}
	}

	// Obsidian resolves Enter/clicks through selectSuggestion, which closes the
	// modal BEFORE invoking onChooseSuggestion. Intercept group headers and
	// multi-select mouse clicks here so the selector stays open until the
	// selection set is confirmed. When an async handler is configured, run it
	// here too so the picker stays open behind a spinner instead of closing
	// before the work finishes.
	selectSuggestion(
		value: ConductorSelectorEntry<T>,
		evt: MouseEvent | KeyboardEvent,
	): void {
		if (value.kind === "header") {
			if (!(this.multiSelect && !(evt instanceof MouseEvent))) {
				evt.preventDefault();
				// Safety net: if the header is somehow focused but there is only
				// one actionable option, confirm it instead of doing nothing.
				if (!(evt instanceof MouseEvent)) {
					const only = this.getOnlyActionableItem();
					if (only !== null) {
						if (!this.multiSelect && this.options.onSelectAsync) {
							if (!this.busy) this.handleSingleSelection(only, evt);
						} else {
							this.confirmSingleActionableItem(only);
						}
					}
				}
				return;
			}
			super.selectSuggestion(value, evt);
			return;
		}

		if (this.multiSelect && value.kind === "item" && evt instanceof MouseEvent) {
			evt.preventDefault();
			// Obsidian's event `currentTarget` can be the suggestion list rather
			// than the clicked row. Walk up from the click target until we find
			// the exact row we rendered for this entry.
			const el =
				this.findSuggestionElement(evt.target, value) ??
				this.findSuggestionElement(evt.currentTarget, value);
			this.toggleItemSelection(el, value.item);
			return;
		}

		if (
			this.multiSelect &&
			this.options.confirmWithModEnter &&
			!(evt instanceof MouseEvent)
		) {
			if (evt.metaKey || evt.ctrlKey) {
				this.confirmMultiSelection(
					evt,
					value.kind === "item" ? value.item : null,
				);
				return;
			}
			// Plain Enter activates a dynamic leading item (staging a new
			// topic without closing), but confirms on regular rows just like
			// every other multi-select picker.
			if (
				value.kind === "item" &&
				this.lastLeadingItems.includes(value.item)
			) {
				evt.preventDefault();
				this.toggleHighlightedSelection();
				return;
			}
		}

		if (!this.multiSelect && this.options.onSelectAsync) {
			evt.preventDefault();
			if (this.busy) return;
			const item =
				value.kind === "custom"
					? this.options.getCustomItem?.(value.text)
					: value.item;
			if (item !== undefined) this.handleSingleSelection(item, evt);
			return;
		}

		super.selectSuggestion(value, evt);
	}

	private setBusy(message: string): void {
		this.busy = true;
		this.inputEl.disabled = true;
		this.hideBusy = showModalBusy(this.modalEl, message);
	}

	private setIdle(): void {
		this.busy = false;
		this.inputEl.disabled = false;
		this.hideBusy?.();
		this.hideBusy = null;
		if (!this.closedWhileBusy) this.inputEl.focus();
	}

	private handleSingleSelection(
		item: T,
		evt: MouseEvent | KeyboardEvent,
	): void {
		if (this.busy) return;
		evt.preventDefault();

		if (this.options.recentKey) {
			recordRecentSelection(
				this.options.recentKey,
				item,
				this.getRecentItemId,
				this.recentLimit,
			);
		}

		const onSelectAsync = this.options.onSelectAsync;
		if (!onSelectAsync) {
			this.options.onSelect?.(item);
			this.resolveSelection = null;
			this.close();
			return;
		}

		this.setBusy(this.options.busyMessage ?? "Working…");
		const resolve = this.resolveSelection;
		void onSelectAsync(item)
			.then((ok) => {
				if (ok !== false) {
					this.resolveSelection = null;
					resolve?.(item);
					this.close();
					return;
				}
				this.setIdle();
				if (this.closedWhileBusy) resolve?.(null);
			})
			.catch((error) => {
				console.error(error);
				this.setIdle();
				if (this.closedWhileBusy) resolve?.(null);
			});
	}

	onChooseSuggestion(
		item: ConductorSelectorEntry<T>,
		evt: MouseEvent | KeyboardEvent,
	): void {
		if (item.kind === "header") {
			// Multi-select keyboard Enter on a header confirms the selection
			// set; single-select headers never reach here.
			if (this.multiSelect && !(evt instanceof MouseEvent)) {
				this.confirmMultiSelection(evt, null);
			}
			return;
		}

		if (item.kind === "custom") {
			const getCustomItem = this.options.getCustomItem;
			if (!getCustomItem) return;
			this.handleSingleSelection(getCustomItem(item.text), evt);
			return;
		}

		if (this.multiSelect) {
			// Mouse clicks are handled in selectSuggestion so the modal stays
			// open; Enter (or any keyboard chooser) confirms the selection set.
			if (evt instanceof MouseEvent) return;
			this.confirmMultiSelection(evt, item.item);
			return;
		}

		if (
			!(evt instanceof MouseEvent) &&
			this.inputEl.value.trim().length === 0 &&
			this.options.defaultItem !== undefined &&
			item.item === this.firstRenderedItem()
		) {
			this.handleSingleSelection(this.options.defaultItem, evt);
			return;
		}

		this.handleSingleSelection(item.item, evt);
	}

	private confirmMultiSelection(
		evt: KeyboardEvent,
		highlighted: T | null,
	): void {
		const chosen = [...this.selectedItems];
		if (chosen.length === 0 && !this.options.allowEmptySelection) {
			if (highlighted) {
				chosen.push(highlighted);
			} else {
				const first = this.firstRenderedItem();
				if (!first) return;
				chosen.push(first);
			}
		}

		const resolve = this.resolveMultiSelection;
		this.resolveMultiSelection = null;
		if (this.options.recentKey) {
			for (const selected of chosen) {
				recordRecentSelection(
					this.options.recentKey,
					selected,
					this.getRecentItemId,
					this.recentLimit,
				);
			}
		}
		resolve?.(chosen);
		// SuggestModal doesn't close automatically unless we do it.
		evt.preventDefault();
		this.close();
	}

	private firstRenderedItem(): T | null {
		const el = this.suggestionListEl?.querySelector<HTMLElement>(
			".suggestion-item:not(.conductor-suggest-header)",
		);
		return el ? (this.itemByElement.get(el) ?? null) : null;
	}

	// Returns the only actionable item currently rendered (a real item or a
	// single "Use …" custom entry). Returns null when there are zero or
	// multiple actionable options, or when the only option is a custom row
	// that cannot be resolved.
	private getOnlyActionableItem(): T | null {
		const actionable: T[] = [];
		const elements =
			this.suggestionListEl?.querySelectorAll<HTMLElement>(".suggestion-item") ??
			[];
		for (const el of Array.from(elements)) {
			const entry = this.entryByElement.get(el);
			if (!entry || entry.kind === "header") continue;
			if (entry.kind === "custom") {
				const custom = this.options.getCustomItem?.(entry.text);
				if (custom !== undefined) actionable.push(custom);
				continue;
			}
			actionable.push(entry.item);
		}
		return actionable.length === 1 ? (actionable[0] ?? null) : null;
	}

	// Confirm a known actionable item using the normal single-select path
	// (including recent-recording and async selection handling).
	private confirmSingleActionableItem(item: T): void {
		if (this.options.onSelectAsync) {
			if (!this.busy) {
				this.handleSingleSelection(
					item,
					new KeyboardEvent("keydown", { key: "Enter" }),
				);
			}
			return;
		}
		if (this.options.recentKey) {
			recordRecentSelection(
				this.options.recentKey,
				item,
				this.getRecentItemId,
				this.recentLimit,
			);
		}
		this.options.onSelect?.(item);
		this.resolveSelection = null;
		this.close();
	}

	static show<T>(
		app: App,
		options: Omit<ConductorSelectorOptions<T>, "onSelect" | "multiSelect">,
	): Promise<T | null> {
		return new Promise((resolve) => {
			const modal = new ConductorSelectorModal<T>(app, {
				...options,
				onSelect: (item) => resolve(item),
			});
			modal.resolveSelection = resolve;
			modal.open();
		});
	}

	/** Backwards-compatible wrapper: cancelling resolves to an empty selection. */
	static showMulti<T>(
		app: App,
		options: Omit<ConductorSelectorOptions<T>, "onSelect" | "multiSelect">,
	): Promise<T[]> {
		return this.showMultiWithCancel(app, options).then(
			(selected) => selected ?? [],
		);
	}

	/** Multi-select picker that distinguishes cancel from confirming empty. */
	static showMultiWithCancel<T>(
		app: App,
		options: Omit<ConductorSelectorOptions<T>, "onSelect" | "multiSelect">,
	): Promise<T[] | null> {
		return new Promise((resolve) => {
			const modal = new ConductorSelectorModal<T>(app, {
				...options,
				multiSelect: true,
			});
			modal.resolveMultiSelection = resolve;
			modal.open();
		});
	}

	private getActiveGrouping(): ConductorSelectorGrouping<T> | null {
		return (
			this.options.groupings?.find((g) => g.id === this.activeGroupingId) ??
			null
		);
	}

	private toggleHighlightedSelection(): void {
		const el = this.suggestionListEl?.querySelector<HTMLElement>(
			".suggestion-item.is-selected",
		);
		const item = el ? this.itemByElement.get(el) : undefined;
		if (!item) return;
		this.toggleItemSelection(el ?? null, item);
	}

	private findSuggestionElement(
		target: EventTarget | null,
		expected: ConductorSelectorEntry<T>,
	): HTMLElement | null {
		let el = target instanceof Element ? target : null;
		while (el) {
			if (this.entryByElement.get(el as HTMLElement) === expected) {
				return el as HTMLElement;
			}
			el = el.parentElement;
		}
		return null;
	}

	private toggleItemSelection(el: HTMLElement | null, item: T): void {
		const nowSelected = !this.selectedItems.has(item);
		if (nowSelected) {
			this.selectedItems.add(item);
			// A dynamic leading item (e.g. "Create …") can be promoted into a
			// regular item that joins `items` and replaces it in the selection.
			const promote = this.options.promoteLeadingItem;
			if (promote && this.lastLeadingItems.includes(item)) {
				const promoted = promote(item);
				if (promoted !== null && !this.selectedItems.has(promoted)) {
					this.selectedItems.delete(item);
					this.selectedItems.add(promoted);
				}
				// Re-render so the promoted item appears in the list and the
				// leading "create" row disappears.
				this.inputEl.dispatchEvent(new Event("input"));
				return;
			}
		} else {
			this.selectedItems.delete(item);
		}

		if (el) {
			el.toggleClass("conductor-suggest-selected", nowSelected);
			const check = el.querySelector(".conductor-suggest-check");
			if (check) check.textContent = nowSelected ? "☑" : "☐";
		}
	}

	private updateInstructions(): void {
		const instructions = (this.options.groupings ?? [])
			.filter((g) => g.toggleKey)
			.map((g) => ({
				command: `⌘-${g.toggleKey!.toUpperCase()}`,
				purpose: g.label,
			}));
		if (this.multiSelect) {
			instructions.push(
				{ command: "ctrl+space", purpose: "toggle" },
				{
					command: this.options.confirmWithModEnter
						? "↵ / ⌘↵"
						: "↵",
					purpose: "confirm selection",
				},
			);
		}
		if (instructions.length > 0) this.setInstructions(instructions);
		this.applyInstructionHighlight();
	}

	private applyInstructionHighlight(): void {
		const groupings = (this.options.groupings ?? []).filter(
			(g) => g.toggleKey,
		);
		if (groupings.length === 0) return;
		const els =
			this.containerEl.querySelectorAll<HTMLElement>(".prompt-instruction");
		groupings.forEach((g, i) => {
			const el = els[i];
			if (!el) return;
			el.toggleClass(
				"conductor-instruction-active",
				g.id === this.activeGroupingId,
			);
		});
	}
}
