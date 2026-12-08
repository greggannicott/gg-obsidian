import { App, Menu, Notice, TFile } from "obsidian";
import {
	getTask,
	TASK_STATUSES,
	TASK_PRIORITIES,
	outstandingTaskTypes,
} from "../tasks";
import {
	getProjectFromFile,
	getRelatedTicketIdForFile,
	ProjectStatus,
	outstandingProjectTypes,
} from "../projects";
import { TASK_SIZES } from "../tasks";
import {
	addTag,
	copyToClipboard,
	fileHasTag,
	getStatusDisplay,
	getPriorityDisplay,
	getSizeDisplay,
	isFileCategory,
} from "../utilities";
import { addListen } from "../commands/add-listen";
import { addViewing } from "../commands/add-viewing";
import { showAddToBacklog } from "../commands/add-to-backlog";
import {
	getRateableRelease,
	getReleaseFile,
	getReleaseInRotation,
	getReleaseRating,
	getReleaseSummary,
} from "../music-release";
import {
	RATING_OPTIONS,
	getRatingLabel,
	rateRelease,
} from "../commands/rate-release";
import { showRemoveFromRotation } from "../commands/add-to-rotation";
import { isGrowing, toggleGrowing } from "../commands/growing";
import {
	BacklogItemStatus,
	hasUnresolvedBacklogItems,
	getBacklogItemReleaseName,
	getBacklogItemStatus,
	markBacklogItemsSkipped,
	setBacklogItemStatus,
} from "../backlog";
import { setTaskStatus } from "../commands/set-status";
import { setTaskPriority } from "../commands/set-priority";
import { setTaskSize } from "../commands/set-size";
import { assignEpicToTask } from "../commands/assign-epic-to-task";
import { assignTaskGroupToTask } from "../commands/assign-task-group-to-task";
import {
	toggleForFocusing,
	isForFocusing,
} from "../commands/for-focusing";
import { touchTaskFiles } from "../commands/touch-task";
import { setProjectStatus } from "../commands/set-status";
import { convertNoteToTask } from "../commands/convert-note-to-task";
import {
	convertNoteToSong,
	isNoteConvertibleToSong,
} from "../commands/convert-note-to-song";
import { openRelatedLinearTicketForFile } from "../commands/linear";
import { getInboxTriageActions } from "../base-views/inbox-triage-actions";
import { getNoteActionsForFile, resolveActionContext } from "../note-actions/registry";
import type { NoteAction, NoteActionContext } from "../note-actions/types";

/** Notes can carry #inbox in frontmatter or as an inline tag. */
function hasInboxTag(app: App, file: TFile): boolean {
	return (
		fileHasTag(app, file, "inbox") ||
		app.metadataCache
			.getFileCache(file)
			?.tags?.some((tag) => tag.tag === "#inbox") === true
	);
}

function renderMenuAction(
	container: any,
	action: NoteAction,
	ctx: NoteActionContext,
): void {
	if (action.kind === "link") return;
	if (action.kind === "toggle") {
		container.addItem((item: any) => {
			item.setTitle(action.label);
			item.setChecked(action.get(ctx));
			if (action.icon) item.setIcon(action.icon);
			item.onClick(() => {
				void action.set(ctx, !action.get(ctx));
			});
		});
		return;
	}
	if (action.kind === "command") {
		container.addItem((item: any) => {
			item.setTitle(action.label);
			if (action.icon) item.setIcon(action.icon);
			if (action.enabled && !action.enabled(ctx)) {
				item.setDisabled(true);
			}
			item.onClick(() => {
				void action.run(ctx);
			});
		});
		return;
	}
	// choice
	container.addItem((item: any) => {
		item.setTitle(action.label);
		if (action.icon) item.setIcon(action.icon);
		const submenu = item.setSubmenu();
		const current = action.get(ctx);
		for (const opt of action.options) {
			submenu.addItem((subItem: any) => {
				subItem.setTitle(opt.label);
				subItem.setChecked(current === opt.value);
				subItem.onClick(() => {
					void action.set(ctx, opt.value);
				});
			});
		}
		if (action.clearable !== false) {
			submenu.addSeparator();
			submenu.addItem((subItem: any) => {
				subItem.setTitle(action.clearLabel ?? "Clear");
				subItem.onClick(() => {
					void action.set(ctx, null);
				});
			});
		}
	});
}

export function createFileMenuHandler(app: App, linearBaseUrl?: string) {
	return (menu: Menu, file: TFile) => {
		if (!(file instanceof TFile)) return;

		const metadata = app.metadataCache.getFileCache(file);
		const categories = metadata?.frontmatter?.categories;
		const isTask =
			categories &&
			Array.isArray(categories) &&
			categories.includes("[[Task]]");
		const isProject =
			categories &&
			Array.isArray(categories) &&
			categories.includes("[[Project]]");

		let musicSubmenu: any = null;
		let musicItemCount = 0;
		let musicLastSeparatorAt = 0;
		const ensureMusicSubmenu = (): any => {
			if (!musicSubmenu) {
				menu.addItem((item: any) => {
					item.setTitle("Music");
					musicSubmenu = item.setSubmenu();
				});
			}
			return musicSubmenu;
		};
		const addMusicItem = (fn: (item: any) => void): void => {
			ensureMusicSubmenu().addItem(fn);
			musicItemCount++;
		};
		const addMusicSeparator = (): void => {
			if (!musicSubmenu || musicItemCount === 0 || musicLastSeparatorAt === musicItemCount) {
				return;
			}
			musicSubmenu.addSeparator();
			musicLastSeparatorAt = musicItemCount;
		};

		if (isTask) {
			const task = getTask(app, file.path);

			menu.addItem((item) => {
				item.setTitle("Set Status");
				const submenu = (item as any).setSubmenu();
				TASK_STATUSES.forEach((status, index) => {
					if (index === outstandingTaskTypes.length) {
						submenu.addSeparator();
					}
					submenu.addItem((subItem: any) => {
						subItem.setTitle(getStatusDisplay(status));
						if (task && task.status === status) {
							subItem.setChecked(true);
						}
						subItem.onClick(() => {
							setTaskStatus(app, file, status);
						});
					});
				});
			});

			menu.addItem((item) => {
				item.setTitle("Set Priority");
				const submenu = (item as any).setSubmenu();
				for (const priority of TASK_PRIORITIES) {
					submenu.addItem((subItem: any) => {
						subItem.setTitle(getPriorityDisplay(priority));
						if (task && task.priority === priority) {
							subItem.setChecked(true);
						}
						subItem.onClick(() => {
							setTaskPriority(app, file, priority);
						});
					});
				}
			});

			menu.addItem((item) => {
				item.setTitle("Set Size");
				const submenu = (item as any).setSubmenu();
				for (const size of TASK_SIZES) {
					submenu.addItem((subItem: any) => {
						subItem.setTitle(getSizeDisplay(size));
						if (task && task.size === size) {
							subItem.setChecked(true);
						}
						subItem.onClick(() => {
							setTaskSize(app, file, size);
						});
					});
				}
			});

			menu.addItem((item) => {
				item.setTitle("Assign Epic");
				item.onClick(() => {
					void assignEpicToTask(app, file);
				});
			});

			menu.addItem((item) => {
				item.setTitle("Assign Task Group");
				item.onClick(() => {
					void assignTaskGroupToTask(app, file);
				});
			});

			menu.addItem((item) => {
				item.setTitle("Touch Task");
				item.onClick(() => {
					void touchTaskFiles(app, [file]);
				});
			});
		}

		if (isProject) {
			const project = getProjectFromFile(app, file);

			menu.addItem((item) => {
				item.setTitle("Set Status");
				const submenu = (item as any).setSubmenu();
				TASK_STATUSES.forEach((status, index) => {
					// ProjectStatus values mirror TaskStatus values exactly.
					const projectStatus = status as unknown as ProjectStatus;
					if (index === outstandingProjectTypes.length) {
						submenu.addSeparator();
					}
					submenu.addItem((subItem: any) => {
						subItem.setTitle(getStatusDisplay(projectStatus));
						if (project && project.status === projectStatus) {
							subItem.setChecked(true);
						}
						subItem.onClick(() => {
							setProjectStatus(app, file, projectStatus);
						});
					});
				});
			});
		}

		// Show the item whenever the file resolves to a Linear ticket — that
		// includes project notes and any other note whose `parents` include a
		// project with a jira-id.
		const ticketId = getRelatedTicketIdForFile(app, file);

		if (ticketId) {
			menu.addItem((item) => {
				item.setTitle("Open Related Linear Ticket");
				item.onClick(() => {
					openRelatedLinearTicketForFile(app, file, linearBaseUrl);
				});
			});
		}

		const isJournal =
			categories &&
			Array.isArray(categories) &&
			categories.includes("[[Journal]]");

		if (isJournal) {
			menu.addItem((item) => {
				item.setTitle("Add '#reflected' Tag");
				item.onClick(() => {
					addTag(app, file, "reflected");
				});
			});
		}

		const isMovie =
			file.extension === "md" && isFileCategory(app, file, "Movie");

		if (isMovie) {
			menu.addItem((item) => {
				item.setTitle("Record Viewing");
				item.onClick(() => {
					void addViewing(app, file);
				});
			});
		}

		// Note Actions (category-driven). Render grouped actions under their
		// named submenus first, then top-level actions. Presentation details
		// (disabled/checked/submenu) are derived from each action's kind.
		const noteActions = getNoteActionsForFile(app, file).filter((a) =>
			(a.surfaces && a.surfaces.length > 0 ? a.surfaces : ["menu", "panel"]).includes("menu"),
		);

		// Grouped actions -> submenus (e.g. "Music").
		const grouped = new Map<string, typeof noteActions>();
		for (const action of noteActions) {
			const placement = action.placement ?? { kind: "top-level" };
			if (placement.kind !== "group") continue;
			if (!grouped.has(placement.name)) grouped.set(placement.name, []);
			grouped.get(placement.name)!.push(action);
		}
		for (const [groupName, groupActions] of grouped) {
			let submenu: any = null;
			let itemCount = 0;
			let lastSection: string | undefined;
			const ensureSubmenu = (): any => {
				if (!submenu) {
					menu.addItem((item: any) => {
						item.setTitle(groupName);
						submenu = item.setSubmenu();
					});
				}
				return submenu;
			};
			const addSeparatorIfNeeded = (section?: string): void => {
				if (!submenu || itemCount === 0) return;
				if (section !== undefined && section === lastSection) return;
				if (section === undefined && lastSection === undefined) return;
				// Insert a separator between distinct sections.
				if (section !== lastSection) {
					submenu.addSeparator();
				}
			};
			for (const action of groupActions) {
				const ctx = resolveActionContext(app, file, action);
				if (!ctx) continue;
				ensureSubmenu();
				addSeparatorIfNeeded(action.section);
				renderMenuAction(submenu, action, ctx);
				itemCount++;
				lastSection = action.section;
			}
		}

		// Top-level actions (e.g. Rate).
		for (const action of noteActions) {
			const placement = action.placement ?? { kind: "top-level" };
			if (placement.kind !== "top-level") continue;
			const ctx = resolveActionContext(app, file, action);
			if (!ctx) continue;
			renderMenuAction(menu, action, ctx);
		}

		if (
			file.extension === "md" &&
			!isTask &&
			!isProject &&
			!file.path.startsWith("_templates/")
		) {
			menu.addItem((item) => {
				item.setTitle("Convert to Task");
				item.onClick(() => {
					void convertNoteToTask(app, file);
				});
			});
		}

		if (isNoteConvertibleToSong(app, file)) {
			menu.addItem((item) => {
				item.setTitle("Convert to Song Note");
				item.onClick(() => {
					void convertNoteToSong(app, file);
				});
			});
		}

		if (!file.path.startsWith("References/")) {
			menu.addItem((item) => {
				item.setTitle("Move to References");
				item.onClick(async () => {
					const refFolder = app.vault.getAbstractFileByPath("References");
					if (!refFolder) {
						await app.vault.createFolder("References");
					}

					let newPath = `References/${file.name}`;
					let counter = 1;
					while (app.vault.getFileByPath(newPath)) {
						const ext = file.extension ? `.${file.extension}` : "";
						const baseName = file.basename;
						newPath = `References/${baseName} ${counter}${ext}`;
						counter++;
					}

					await app.vault.rename(file, newPath);
					new Notice(`Moved to ${newPath}`);
				});
			});
		}

		// Only inbox notes get the triage submenu, so other file menus are
		// unaffected when the view uses Obsidian's built-in menu.
		if (hasInboxTag(app, file)) {
			menu.addItem((item) => {
				// Leave the section unset so Triage sits with the other
				// Conductor items (e.g. "Move to References").
				item.setTitle("Triage").setIcon("inbox");
				const submenu = (item as any).setSubmenu() as Menu;
				for (const action of getInboxTriageActions(app)) {
					const rawTitle = action.menuTitle ?? action.tooltip;
					const title =
						typeof rawTitle === "function"
							? rawTitle(file)
							: rawTitle;
					submenu.addItem((subItem) => {
						subItem
							.setTitle(title)
							.setIcon(action.icon)
							.setDisabled(action.disabled?.(file) ?? false)
							.setWarning(action.warning ?? false)
							.setChecked(action.active?.(file) ?? false)
							.onClick(() => {
								void action.run(file);
							});
					});
				}
			});
		}
	};
}
