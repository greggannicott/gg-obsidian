import { App, TFile } from "obsidian";

import { breadcrumbControl } from "./controls/breadcrumb-control";
import type { NoteContextPanelDefinition } from "./types";
import {
	getCategoryBreadcrumbConfig,
	getCategoryBreadcrumbCrumbs,
} from "./category-bases";

export function getCategoryBreadcrumbPanel(
	app: App,
	file: TFile,
): NoteContextPanelDefinition | null {
	const crumbs = getCategoryBreadcrumbCrumbs(app, file);
	const configured = getCategoryBreadcrumbConfig(app, file) !== null;
	if (crumbs.length === 0 && !configured) return null;

	return {
		categories: [],
		header: breadcrumbControl({ getCrumbs: () => crumbs }),
	};
}

// Backwards-compatible alias.
export const getCategoryBasePanel = getCategoryBreadcrumbPanel;