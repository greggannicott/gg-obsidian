import { exceptionBreadcrumb } from "./controls/exception-breadcrumb";
import type { NoteContextPanelDefinition } from "./types";

export const projectNoteNoteContextPanel: NoteContextPanelDefinition = {
	categories: ["Project Note"],

	header: exceptionBreadcrumb("parents"),
};