import { BasesEntry, BasesPropertyId, QueryController, TFile } from "obsidian";

import { getReleaseCoverUrl } from "../music-release";
import { musicToBuyActions } from "../note-actions/definitions/music-release";
import { TriageActionDef, TriageView } from "./triage-view";

export const MUSIC_TO_BUY_VIEW_TYPE = "conductor-music-to-buy";

/** Compact row view for `to-buy` releases with cover art and store searches. */
export class MusicToBuyView extends TriageView {
	type = MUSIC_TO_BUY_VIEW_TYPE;

	constructor(controller: QueryController, containerEl: HTMLElement) {
		super(controller, containerEl);
		this.containerEl.addClass("conductor-music-to-buy");
	}

	protected getActions(): TriageActionDef[] {
		return musicToBuyActions;
	}

	protected showActionLabels(): boolean {
		return true;
	}

	// Artists and Title share an unlabelled header row above everything else;
	// artwork, year, reason fields and store buttons sit in the body below.
	protected renderEntryContent(
		itemEl: HTMLElement,
		entry: BasesEntry,
	): void {
		const headerEl = itemEl.createDiv({
			cls: "conductor-music-to-buy-header",
		});
		const artists = this.getPropertyValue(entry, "note.artists");
		if (artists) {
			artists.renderTo(
				headerEl.createSpan({
					cls: "conductor-music-to-buy-header-artists",
				}),
				this.app.renderContext,
			);
			headerEl.createSpan({
				cls: "conductor-music-to-buy-header-separator",
				text: " - ",
			});
		}
		this.createTitleLink(
			headerEl.createSpan({
				cls: "conductor-music-to-buy-header-title",
			}),
			entry.file,
			this.getTitle(entry.file),
		);

		const year = this.getPropertyValue(entry, "note.year");
		if (year) {
			const yearEl = headerEl.createSpan({
				cls: "conductor-music-to-buy-header-year",
			});
			yearEl.createSpan({ text: " (" });
			year.renderTo(yearEl.createSpan(), this.app.renderContext);
			yearEl.createSpan({ text: ")" });
		}

		const bodyEl = itemEl.createDiv({
			cls: "conductor-music-to-buy-body",
		});
		this.renderArtwork(bodyEl, entry.file);
		this.renderProperties(bodyEl, entry);
		this.renderActions(bodyEl, entry.file);
	}

	// Reason and Reason Links always get their own lines, even when empty.
	protected renderProperties(parentEl: HTMLElement, entry: BasesEntry): void {
		const fieldsEl = parentEl.createDiv({
			cls: "conductor-triage-fields conductor-music-to-buy-fields",
		});
		const rows: { label: string; propertyId: BasesPropertyId }[] = [
			{ label: "Reason", propertyId: "note.reason-comment" },
			{ label: "Links", propertyId: "note.reason-links" },
		];
		for (const row of rows) {
			const fieldEl = fieldsEl.createDiv({
				cls: "conductor-triage-field conductor-music-to-buy-field",
			});
			fieldEl.createSpan({
				cls: "conductor-triage-field-label",
				text: row.label,
			});
			const valueEl = fieldEl.createSpan({
				cls: "conductor-triage-field-value conductor-music-to-buy-field-value",
			});
			const value = this.getPropertyValue(entry, row.propertyId);
			if (value) {
				value.renderTo(valueEl, this.app.renderContext);
			} else {
				valueEl.setText("N/A");
				valueEl.addClass("conductor-music-to-buy-field-value--empty");
			}
		}
	}

	protected renderArtwork(parentEl: HTMLElement, file: TFile): void {
		const src = getReleaseCoverUrl(this.app, file);
		if (!src) return;
		const img = parentEl.createEl("img", {
			cls: "conductor-triage-artwork",
			attr: { alt: "", loading: "lazy" },
		});
		img.src = src;
		img.addEventListener("click", (evt) => {
			evt.preventDefault();
			void this.app.workspace.openLinkText(
				file.path,
				"",
				evt.ctrlKey || evt.metaKey,
			);
		});
	}
}
