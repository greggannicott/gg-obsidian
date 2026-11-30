import { App, parseFrontMatterStringArray, TFile } from "obsidian";

import { showFileContextMenu } from "../../base-views/file-context-menu";
import { getLinkTarget, getNoteTitle } from "../../utilities";
import type {
	NoteContextPanelContext,
	NoteContextPanelField,
} from "../types";

interface NoteLinkFieldOptions {
	label: string;
	/** Frontmatter property holding a link (e.g. "parents" or "epic"). */
	property: string;
}

function getFirstLinkedNote(
	app: App,
	file: TFile,
	property: string,
): TFile | null {
	const frontmatter = app.metadataCache.getFileCache(file)?.frontmatter;
	const links = parseFrontMatterStringArray(frontmatter, property) ?? [];

	for (const link of links) {
		const name = getLinkTarget(link);
		if (!name) continue;

		const target = app.metadataCache.getFirstLinkpathDest(name, file.path);
		if (target) return target;
	}

	return null;
}

/**
 * A field that displays another note and opens it when clicked. Shared by
 * fields such as Parent and Epic, which only differ by their frontmatter key.
 */
export function noteLinkField({
	label,
	property,
}: NoteLinkFieldOptions): NoteContextPanelField {
	return {
		render(container, context: NoteContextPanelContext) {
			const fieldEl = container.createDiv({
				cls: "gg-note-context-panel-field",
			});
			fieldEl.createSpan({
				cls: "gg-note-context-panel-field-label",
				text: label,
			});

			const target = getFirstLinkedNote(
				context.app,
				context.file,
				property,
			);
			if (!target) {
				fieldEl.createSpan({
					cls: "gg-note-context-panel-field-value is-empty",
					text: "N/A",
				});
				return;
			}

			const linkEl = fieldEl.createEl("a", {
				cls: "gg-note-context-panel-field-value internal-link",
				text: getNoteTitle(context.app, target),
				href: target.path,
			});
			linkEl.addEventListener("click", (evt) => {
				evt.preventDefault();
				void context.app.workspace.openLinkText(
					target.path,
					context.file.path,
					evt.ctrlKey || evt.metaKey,
				);
			});
			linkEl.addEventListener("contextmenu", (evt) => {
				evt.preventDefault();
				evt.stopPropagation();
				showFileContextMenu(context.app, target, evt);
			});
		},
	};
}
