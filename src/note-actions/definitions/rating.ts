import { App, Notice, TFile } from "obsidian";

import { getNoteTitle } from "../../utilities";
import { getRateableRelease, getReleaseRating } from "../../music-release";
import type { ChoiceNoteAction } from "../types";

export const ratingAction: ChoiceNoteAction = {
	id: "rating",
	label: "Rating",
	kind: "choice",
	order: 2,
	// The panel renders rating as the dedicated star control in the common
	// properties section; keep this action for the file menu only.
	surfaces: ["menu"],
	clearable: true,
	clearLabel: "Clear",
	resolveTarget: (app: App, file: TFile) => {
		if (file.extension !== "md") return null;
		if (file.path.startsWith("_templates/")) return null;
		const release = getRateableRelease(app, file);
		return release ?? file;
	},
	options: [1, 2, 3, 4, 5].map((n) => ({
		value: n,
		label: "★".repeat(n),
	})),
	get: (ctx) => {
		const rating = getReleaseRating(ctx.app, ctx.target);
		return rating && rating > 0 ? rating : null;
	},
	set: async (ctx, value) => {
		const rating = value === null ? 0 : Number(value);
		if (rating < 0 || rating > 5) return;
		await ctx.app.fileManager.processFrontMatter(ctx.target, (fm) => {
			fm["rating"] = rating;
		});
		const title = getNoteTitle(ctx.app, ctx.target);
		new Notice(
			rating > 0
				? `Rated "${title}" ${"★".repeat(rating)}`
				: `Cleared rating for "${title}"`,
		);
	},
};
