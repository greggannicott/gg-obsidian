import { App, TFile } from "obsidian";

import { getFrontmatterFlag } from "./categories/frontmatter";
import { getReleaseSummary } from "./music-release";
import { isFileCategory } from "./utilities";

export interface StoreSearch {
	id: string;
	label: string;
	buildUrl: (query: string) => string;
}

const searchUrl = (base: string, param: string) => (query: string): string =>
	`${base}?${param}=${encodeURIComponent(query)}`;

/** Online stores searched for music releases marked `to-buy: true`. */
export const MUSIC_TO_BUY_STORES: StoreSearch[] = [
	{
		id: "amazon-uk",
		label: "Amazon UK",
		buildUrl: searchUrl("https://www.amazon.co.uk/s", "k"),
	},
	{
		id: "ebay-uk",
		label: "Ebay UK",
		buildUrl: searchUrl("https://www.ebay.co.uk/sch/i.html", "_nkw"),
	},
	{
		id: "bandcamp",
		label: "Bandcamp",
		buildUrl: searchUrl("https://bandcamp.com/search", "q"),
	},
	{
		id: "discogs",
		label: "Discogs",
		buildUrl: (query) =>
			`https://www.discogs.com/search?q=${encodeURIComponent(query)}&type=all`,
	},
	{
		id: "music-magpie",
		label: "Music Magpie",
		buildUrl: searchUrl("https://store.musicmagpie.co.uk/category/", "keyword"),
	},
];

/** True for Music Release notes flagged `to-buy: true`. */
export function isMusicToBuy(app: App, file: TFile): boolean {
	return (
		isFileCategory(app, file, "Music Release") &&
		getFrontmatterFlag(app, file, "to-buy")
	);
}

/** Open a store's search results for "{artists} - {title}" in the default browser. */
export function openStoreSearch(
	app: App,
	file: TFile,
	store: StoreSearch,
): void {
	window.open(store.buildUrl(getReleaseSummary(app, file)), "_blank");
}
