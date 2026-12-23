import { App, Notice, TFile } from "obsidian";

import { ConductorSelectorModal } from "../conductor-selector-modal";
import type { ConductorSelectorOptions } from "../conductor-selector-modal";
import {
	createTopicFromQuery,
	getNotesForTopic,
	getTopics,
	getTopicsForNote,
	setTopicsForNote,
} from "../topics";
import type { Topic } from "../topics";
import { sanitizeFileName } from "../utilities";

type ExistingTopicChoice = Topic & { isNew?: false };
type NewTopicChoice = { name: string; path: string; file: null; isNew: true };
type TopicChoice = ExistingTopicChoice | NewTopicChoice;
type CreateTopicChoice = { kind: "create"; query: string };
type TopicPickerChoice = TopicChoice | CreateTopicChoice;

function isCreateTopicChoice(
	choice: TopicPickerChoice,
): choice is CreateTopicChoice {
	return "kind" in choice && choice.kind === "create";
}

function isNewTopicChoice(choice: TopicPickerChoice): choice is NewTopicChoice {
	return "isNew" in choice && choice.isNew === true;
}

/**
 * Opens the topic picker for a note and writes the confirmed selection.
 * Returns false when the picker is cancelled so callers can avoid side effects.
 *
 * New topics are staged in the picker (checked, marked "New topic") and only
 * created from the Topic template when the selection is confirmed.
 */
export async function editNoteTopics(app: App, file: TFile): Promise<boolean> {
	const topics = getTopics(app);
	const existingTopics: ExistingTopicChoice[] = topics.map((topic) => ({
		...topic,
		isNew: false,
	}));
	const byPath = new Map(existingTopics.map((topic) => [topic.path, topic]));
	const currentTopics = getTopicsForNote(app, file, topics)
		.map((topic) => byPath.get(topic.path))
		.filter((topic): topic is ExistingTopicChoice => Boolean(topic));

	const counts = new Map<string, number>();
	for (const topic of existingTopics) {
		counts.set(topic.path, getNotesForTopic(app, topic).length);
	}

	// Staged new topics join this list during picking, so they behave like any
	// other selectable topic (ticking, unticking, searching) without touching
	// the vault until confirmation.
	const items: TopicChoice[] = [...existingTopics];

	const options: ConductorSelectorOptions<TopicPickerChoice> = {
		items,
		initialSelection: currentTopics,
		getLeadingItems: (query) => {
			const trimmed = sanitizeFileName(query);
			if (!trimmed) return [];
			if (
				items.some(
					(choice) => choice.name.toLowerCase() === trimmed.toLowerCase(),
				)
			) {
				return [];
			}
			return [{ kind: "create", query: trimmed }];
		},
		promoteLeadingItem: (choice) => {
			if (!isCreateTopicChoice(choice)) return null;
			const name = sanitizeFileName(choice.query);
			if (!name) return null;
			const existing = items.find(
				(item) => item.name.toLowerCase() === name.toLowerCase(),
			);
			if (existing) return existing;
			const staged: NewTopicChoice = {
				name,
				path: "",
				file: null,
				isNew: true,
			};
			items.push(staged);
			return staged;
		},
		getText: (choice) =>
			isCreateTopicChoice(choice)
				? `+ Create “${choice.query}” Topic`
				: choice.name,
		getSearchText: (choice) =>
			isCreateTopicChoice(choice)
				? `${choice.query} create topic`
				: choice.name,
		getTitleRightMeta: (choice) => {
			if (isCreateTopicChoice(choice)) return null;
			if (isNewTopicChoice(choice)) return "New topic";
			return `${counts.get(choice.path) ?? 0}`;
		},
		getSubtext: (choice) =>
			isNewTopicChoice(choice)
				? "Will be created when you confirm"
				: null,
		placeholder: "Select topics...",
		emptyText: "No topics found",
		allowEmptySelection: true,
		confirmWithModEnter: true,
	};

	const selected =
		await ConductorSelectorModal.showMultiWithCancel<TopicPickerChoice>(
			app,
			options,
		);
	if (!selected) return false;

	const topicsToSet: Topic[] = [];
	const seenPaths = new Set<string>();
	for (const choice of selected) {
		if (isCreateTopicChoice(choice)) continue;
		let topic: Topic;
		if (isNewTopicChoice(choice)) {
			const created = await createTopicFromQuery(app, choice.name);
			if (!created) {
				new Notice(
					`Failed to create topic "${choice.name}". Is the 'Topic' template available?`,
				);
				continue;
			}
			topic = created;
		} else {
			topic = choice;
		}
		if (!topic.name || seenPaths.has(topic.path)) continue;
		seenPaths.add(topic.path);
		topicsToSet.push(topic);
	}

	await setTopicsForNote(app, file, topicsToSet);
	return true;
}

export async function showEditTopicsForCurrentNote(app: App): Promise<void> {
	const file = app.workspace.activeEditor?.file;
	if (!file) {
		new Notice("No note is open");
		return;
	}
	if (file.path.startsWith("_templates/")) {
		new Notice("Cannot edit topics for a template");
		return;
	}
	await editNoteTopics(app, file);
}

export async function setPrimaryTopicForNote(
	app: App,
	file: TFile,
): Promise<boolean> {
	const topics = getTopicsForNote(app, file);
	if (topics.length === 0) {
		new Notice("This note has no topics");
		return false;
	}

	const primary = topics[0];
	const selected = await ConductorSelectorModal.show(app, {
		items: topics,
		placeholder: "Select primary topic...",
		getText: (topic) =>
			topic.path === primary.path ? `${topic.name} ✓` : topic.name,
		getSearchText: (topic) => topic.name,
		initialSelectedItem: primary,
	});
	if (!selected || selected.path === primary.path) return false;

	const reordered = [
		selected,
		...topics.filter((topic) => topic.path !== selected.path),
	];
	await setTopicsForNote(app, file, reordered);
	return true;
}

export async function showSetPrimaryTopicForCurrentNote(
	app: App,
): Promise<void> {
	const file = app.workspace.activeEditor?.file;
	if (!file) {
		new Notice("No note is open");
		return;
	}
	if (file.path.startsWith("_templates/")) {
		new Notice("Cannot set a primary topic for a template");
		return;
	}
	await setPrimaryTopicForNote(app, file);
}
