import { App, Notice, TFile } from "obsidian";
import {
	showMeetingTypeSelector,
	MeetingType,
} from "src/choose-meeting-type-modal";
import { TextInputModal } from "src/text-input-modal";
import { createFileFromTemplate } from "src/utilities";

export type CreateMeetingOptions = { open?: boolean; initialName?: string };

export const createMeeting = async (
	app: App,
	options: CreateMeetingOptions = {},
): Promise<TFile | null> => {
	const open = options.open ?? true;
	const meetingType = await showMeetingTypeSelector(app);
	if (!meetingType) return null;

	const { value: meetingName } = await TextInputModal.show(app, {
		title: "Name of Meeting",
		placeholder: "Enter meeting name...",
		value: options.initialName || undefined,
	});

	const trimmedMeetingName = (meetingName ?? "").trim();
	if (!trimmedMeetingName) {
		new Notice("Meeting name cannot be blank");
		return null;
	}

	const sanitizedMeetingName = trimmedMeetingName
		.replace(/[:\\/]/g, "")
		.trim();
	if (!sanitizedMeetingName) {
		new Notice("Meeting name cannot be blank");
		return null;
	}

	const templateName = getMeetingTemplateName(meetingType);
	const fileName = getUniqueMeetingFileName(app, sanitizedMeetingName);
	const filePath = `Projects/Work/${fileName}.md`;

	const file = await createFileFromTemplate(app, filePath, templateName);
	if (!file) {
		new Notice("Failed to create meeting note. Template may be missing.");
		return null;
	}

	await app.fileManager.processFrontMatter(file, (fm) => {
		fm["date-of-event"] = "";
	});

	if (open) {
		app.workspace.getLeaf(false).openFile(file);
	}
	return file;
};

function getMeetingTemplateName(meetingType: MeetingType): string {
	switch (meetingType) {
		case "General":
			return "Meeting";
		case "Epic":
			return "Meeting - Epic";
		case "Project":
			return "Meeting - Project";
		default:
			return "Meeting";
	}
}

function getUniqueMeetingFileName(app: App, meetingName: string): string {
	const sanitizedName = meetingName;
	const basePath = `Projects/Work/${sanitizedName}.md`;
	if (!app.vault.getFileByPath(basePath)) {
		return sanitizedName;
	}

	let counter = 2;
	while (true) {
		const proposedName = `${sanitizedName} (${counter})`;
		const proposedPath = `Projects/Work/${proposedName}.md`;
		if (!app.vault.getFileByPath(proposedPath)) {
			return proposedName;
		}
		counter++;
	}
}
