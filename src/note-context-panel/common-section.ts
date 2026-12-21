import { Menu, setIcon, setTooltip } from "obsidian";

import { editNoteTopics } from "../commands/edit-note-topics";
import { ratingAction } from "../note-actions/definitions/rating";
import { resolveActionContext } from "../note-actions/types";
import { getTopicsForNote, setTopicsForNote } from "../topics";
import type { NoteContextPanelContext } from "./types";

function toRating(value: string | number | null): number {
	if (typeof value === "number") return value;
	if (typeof value === "string") {
		const parsed = Number(value.trim());
		return Number.isFinite(parsed) ? parsed : 0;
	}
	return 0;
}

function resolveRatingContext(context: NoteContextPanelContext) {
	return resolveActionContext(context.app, context.file, ratingAction);
}

function renderRating(
	sectionEl: HTMLElement,
	context: NoteContextPanelContext,
): void {
	const initialCtx = resolveRatingContext(context);
	if (!initialCtx) return;

	const ratingEl = sectionEl.createDiv({
		cls: "gg-note-context-panel-common-item gg-note-context-panel-rating",
		attr: { "aria-label": "Rating" },
	});

	let currentRating = toRating(ratingAction.get(initialCtx));
	let previewRating: number | null = null;
	const stars: HTMLElement[] = [];

	const updateStars = (): void => {
		const displayRating = previewRating ?? currentRating;
		stars.forEach((star, index) => {
			const value = index + 1;
			const filled = value <= displayRating;
			const hovered = previewRating !== null && value <= previewRating;
			star.setText(filled ? "★" : "☆");
			star.toggleClass("is-filled", filled);
			star.toggleClass("is-hovered", hovered);
			setTooltip(
				star,
				currentRating === value
					? `Clear rating (${value}/5)`
					: `Rate ${value}/5`,
			);
		});
	};

	for (let value = 1; value <= 5; value++) {
		const star = ratingEl.createSpan({
			cls: "gg-note-context-panel-rating-star",
			attr: {
				role: "button",
				tabindex: "0",
				"aria-label": `Rate ${value} out of 5`,
			},
		});
		stars.push(star);

		const setRating = (): void => {
			void (async () => {
				const ctx = resolveRatingContext(context);
				if (!ctx) return;
				const next =
					toRating(ratingAction.get(ctx)) === value ? null : value;
				await ratingAction.set(ctx, next);
				currentRating = next ?? 0;
				updateStars();
			})();
		};

		star.addEventListener("mouseenter", () => {
			previewRating = value;
			updateStars();
		});
		star.addEventListener("mouseleave", () => {
			previewRating = null;
			updateStars();
		});
		star.addEventListener("click", setRating);
		star.addEventListener("keydown", (evt) => {
			if (evt.key === "Enter" || evt.key === " ") {
				evt.preventDefault();
				setRating();
			}
		});
	}

	updateStars();
}

function renderTopics(
	sectionEl: HTMLElement,
	context: NoteContextPanelContext,
): void {
	const topicsEl = sectionEl.createDiv({
		cls: "gg-note-context-panel-common-item gg-note-context-panel-topics",
	});
	topicsEl.createSpan({
		cls: "gg-note-context-panel-topics-label",
		text: "Topics",
	});
	const valuesEl = topicsEl.createDiv({
		cls: "gg-note-context-panel-topics-values",
	});

	const showPicker = async (): Promise<void> => {
		const changed = await editNoteTopics(context.app, context.file);
		if (changed) render();
	};

	const render = (): void => {
		valuesEl.empty();
		const topics = getTopicsForNote(context.app, context.file);

		if (topics.length === 0) {
			const addButton = valuesEl.createEl("button", {
				cls: "gg-note-context-panel-topics-empty",
				text: "+ Add topics",
				attr: { type: "button" },
			});
			addButton.addEventListener("click", () => void showPicker());
			return;
		}

		for (const topic of topics) {
			const linkEl = valuesEl.createEl("a", {
				cls: "internal-link gg-note-context-panel-topic",
				text: topic.name,
				attr: { href: topic.path },
			});
			linkEl.addEventListener("click", (evt) => {
				evt.preventDefault();
				void context.app.workspace.openLinkText(
					topic.path,
					context.file.path,
					evt.ctrlKey || evt.metaKey,
				);
			});
			linkEl.addEventListener("contextmenu", (evt) => {
				evt.preventDefault();
				const currentTopics = getTopicsForNote(context.app, context.file);
				const isPrimary = currentTopics[0]?.path === topic.path;

				const menu = new Menu();
				menu.addItem((item) => {
					item
						.setTitle("Set as Primary Topic")
						.setDisabled(isPrimary)
						.onClick(() => {
							void (async () => {
								const latestTopics = getTopicsForNote(
									context.app,
									context.file,
								);
								const reordered = [
									topic,
									...latestTopics.filter(
										(existing) => existing.path !== topic.path,
									),
								];
								await setTopicsForNote(
									context.app,
									context.file,
									reordered,
								);
								render();
							})();
						});
				});
				menu.showAtMouseEvent(evt);
			});
		}

		const editButton = valuesEl.createEl("button", {
			cls: "gg-note-context-panel-topics-edit",
			attr: { type: "button" },
		});
		setIcon(editButton, "pencil");
		setTooltip(editButton, "Edit topics");
		editButton.addEventListener("click", () => void showPicker());
		editButton.addEventListener("contextmenu", (evt) => {
			evt.preventDefault();
			const menu = new Menu();
			menu.addItem((item) => {
				item
					.setTitle("Clear all topics")
					.setIcon("trash")
					.onClick(() => {
						void (async () => {
							await setTopicsForNote(context.app, context.file, []);
							render();
						})();
					});
			});
			menu.showAtMouseEvent(evt);
		});
	};

	render();
}

/**
 * Renders the properties that are common to every note: rating and topics.
 */
export function renderCommonNotePropertiesSection(
	panelEl: HTMLElement,
	context: NoteContextPanelContext,
): boolean {
	const { app, file } = context;
	if (file.extension !== "md" || file.path.startsWith("_templates/")) {
		return false;
	}

	const sectionEl = panelEl.createDiv({
		cls: "gg-note-context-panel-common",
	});

	// Topics are rendered first so they stay on the left; the rating has
	// `margin-left: auto` and therefore sits at the far right.
	renderTopics(sectionEl, context);
	renderRating(sectionEl, context);

	return true;
}

