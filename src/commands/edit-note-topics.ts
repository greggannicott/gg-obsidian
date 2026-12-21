import { App, Notice, TFile } from "obsidian";

import { ConductorSelectorModal } from "../conductor-selector-modal";
import {
	createTopicFromQuery,
	getNotesForTopic,
	getTopics,
	getTopicsForNote,
	setTopicsForNote,
} from "../topics";
import type { Topic } from "../topics";

type CreateTopicChoice = { kind: "create"; query: string };
type TopicPickerChoice = Topic | CreateTopicChoice;

function isCreateTopicChoice(
	choice: TopicPickerChoice,
): choice is CreateTopicChoice {
	return "kind" in choice && choice.kind === "create";
}

/**
 * Opens the topic picker for a note and writes the confirmed selection.
 * Returns false when the picker is cancelled so callers can avoid side effects.
 */
export async function editNoteTopics(app: App, file: TFile): Promise<boolean> {
	const allTopics = getTopics(app);
	const currentTopics = getTopicsForNote(app, file, allTopics);
	const counts = new Map<string, number>();
	for (const topic of allTopics) {
		counts.set(topic.path, getNotesForTopic(app, topic).length);
	}

	const selected =
		await ConductorSelectorModal.showMultiWithCancel<TopicPickerChoice>(app, {
			items: allTopics,
			initialSelection: currentTopics,
			getLeadingItems: (query) => {
				const trimmed = query.trim();
				if (!trimmed) return [];
				if (
					allTopics.some(
						(topic) =>
							topic.name.toLowerCase() === trimmed.toLowerCase(),
					)
				) {
					return [];
				}
				return [{ kind: "create", query: trimmed }];
			},
			getText: (choice) =>
				isCreateTopicChoice(choice)
					? `+ Create “${choice.query}” topic…`
					: choice.name,
			getSearchText: (choice) =>
				isCreateTopicChoice(choice)
					? `${choice.query} create topic`
					: choice.name,
			getTitleRightMeta: (choice) =>
				isCreateTopicChoice(choice)
					? null
					: `${counts.get(choice.path) ?? 0}`,
			placeholder: "Select topics...",
			emptyText: "No topics found",
			allowEmptySelection: true,
		});
	if (!selected) return false;

	const topicsToSet: Topic[] = [];
	const seenPaths = new Set<string>();
	for (const choice of selected) {
		let topic: Topic | null;
		if (isCreateTopicChoice(choice)) {
			const query = choice.query.trim();
			if (!query) continue;
			topic = await createTopicFromQuery(app, query);
			if (!topic) {
				new Notice(
					`Failed to create topic "${query}". Is the 'Topic' template available?`,
				);
			}
		} else {
			topic = choice;
		}
		if (!topic || seenPaths.has(topic.path)) continue;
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
