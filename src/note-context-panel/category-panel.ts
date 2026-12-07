import { App, TFile } from "obsidian";

import { breadcrumbControl } from "./controls/breadcrumb-control";
import type { NoteContextPanelDefinition } from "./types";
import { getCategoryBaseFile } from "./category-bases";

export function getCategoryBasePanel(
	app: App,
	file: TFile,
): NoteContextPanelDefinition | null {
	const base = getCategoryBaseFile(app, file);
	if (!base) return null;

	return {
		categories: [],
		header: breadcrumbControl({ getParent: () => base }),
	};
}