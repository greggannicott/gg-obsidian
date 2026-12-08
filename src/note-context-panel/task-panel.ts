import { exceptionBreadcrumb } from "./controls/exception-breadcrumb";
import type { NoteContextPanelDefinition } from "./types";

export const taskNoteContextPanel: NoteContextPanelDefinition = {
	categories: ["Task"],

	header: exceptionBreadcrumb("parents"),
};
