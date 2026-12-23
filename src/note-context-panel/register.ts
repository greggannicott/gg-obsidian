import { App, MarkdownView, Plugin, TFile } from "obsidian";

import {
	createNoteContextPanel,
	NOTE_CONTEXT_PANEL_CLASS,
} from "./note-context-panel";

interface PanelHost {
	parent: HTMLElement;
	anchor: HTMLElement | null;
	/** Insert the panel before `anchor` rather than after it. */
	before?: boolean;
}

function removePanel(parent: HTMLElement): void {
	parent
		.querySelectorAll<HTMLElement>(`:scope > .${NOTE_CONTEXT_PANEL_CLASS}`)
		.forEach((el) => el.remove());
	// Panel may live inside mod-header (reading view) when parent is the sizer.
	const header = parent.querySelector<HTMLElement>(":scope > .mod-header");
	if (header) {
		header
			.querySelectorAll<HTMLElement>(`:scope > .${NOTE_CONTEXT_PANEL_CLASS}`)
			.forEach((el) => el.remove());
	}
	// Panel may live inside metadata-container (live preview) when parent is cm-sizer.
	const metadata = parent.querySelector<HTMLElement>(":scope > .metadata-container");
	if (metadata) {
		metadata
			.querySelectorAll<HTMLElement>(`:scope > .${NOTE_CONTEXT_PANEL_CLASS}`)
			.forEach((el) => el.remove());
	}
}

function getCleanupRoots(parent: HTMLElement): HTMLElement[] {
	const roots = [parent];
	if (parent.classList.contains("mod-header")) {
		const sizer = parent.parentElement;
		if (sizer?.classList.contains("markdown-preview-sizer")) roots.push(sizer);
	} else if (parent.classList.contains("markdown-preview-sizer")) {
		const header = parent.querySelector<HTMLElement>(":scope > .mod-header");
		if (header) roots.push(header);
	} else if (parent.classList.contains("metadata-container")) {
		const sizer = parent.parentElement;
		if (sizer?.classList.contains("cm-sizer")) roots.push(sizer);
	} else if (parent.classList.contains("cm-sizer")) {
		const metadata = parent.querySelector<HTMLElement>(":scope > .metadata-container");
		if (metadata) roots.push(metadata);
	}
	return roots;
}

function mountPanel(
	app: App,
	host: PanelHost,
	file: TFile,
	force: boolean,
): void {
	const cleanupRoots = getCleanupRoots(host.parent);
	const existing = host.parent.querySelector<HTMLElement>(
		`:scope > .${NOTE_CONTEXT_PANEL_CLASS}`,
	);
	if (existing && !force && existing.dataset.path === file.path) {
		for (const root of cleanupRoots) {
			root
				.querySelectorAll<HTMLElement>(`:scope > .${NOTE_CONTEXT_PANEL_CLASS}`)
				.forEach((el) => {
					if (el !== existing) el.remove();
				});
		}
		return;
	}

	for (const root of cleanupRoots) removePanel(root);
	const panelEl = createNoteContextPanel(app, file);
	if (!panelEl) return;

	if (!host.anchor) {
		host.parent.append(panelEl);
		return;
	}
	if (host.before) {
		host.parent.insertBefore(panelEl, host.anchor);
	} else {
		host.anchor.after(panelEl);
	}
}

function getReadingViewHost(view: MarkdownView): PanelHost | null {
	const sizer = view.containerEl.querySelector<HTMLElement>(
		".markdown-reading-view > .markdown-preview-view > .markdown-preview-sizer",
	);
	if (!sizer) return null;

	// Mount inside mod-header so the panel stays in the header area and
	// doesn't interfere with Obsidian's embedded-backlinks placement (which
	// can be inserted as a sizer sibling in newer Obsidian versions).
	const header = sizer.querySelector<HTMLElement>(":scope > .mod-header");
	if (header) return { parent: header, anchor: null };

	// Fallback for older/unusual DOM: keep panel before note content and
	// before embedded backlinks if present.
	const backlinks = sizer.querySelector<HTMLElement>(
		":scope > .embedded-backlinks",
	);
	if (backlinks) return { parent: sizer, anchor: backlinks, before: true };

	const pusher = sizer.querySelector<HTMLElement>(
		":scope > .markdown-preview-pusher",
	);
	return { parent: sizer, anchor: pusher };
}

function getLivePreviewHost(view: MarkdownView): PanelHost | null {
	const sourceView = view.containerEl.querySelector<HTMLElement>(
		".markdown-source-view",
	);
	if (!sourceView?.classList.contains("is-live-preview")) return null;

	const sizer = sourceView.querySelector<HTMLElement>(".cm-sizer");
	if (!sizer) return null;

	// Mount inside metadata-container when present so we don't alter the
	// cm-sizer sibling order (newer Obsidian places embedded backlinks as a
	// sizer sibling; inserting our panel there can push the body below them).
	const metadata = sizer.querySelector<HTMLElement>(
		":scope > .metadata-container",
	);
	if (metadata) return { parent: metadata, anchor: null };

	const title = sizer.querySelector<HTMLElement>(":scope > .inline-title");
	if (title) return { parent: sizer, anchor: title };

	const content = sizer.querySelector<HTMLElement>(
		":scope > .cm-contentContainer",
	);
	const backlinks = sizer.querySelector<HTMLElement>(
		":scope > .embedded-backlinks",
	);
	if (backlinks && content && backlinks.compareDocumentPosition(content) & Node.DOCUMENT_POSITION_FOLLOWING) {
		// Backlinks are before content (unexpected) — keep panel before content.
		return { parent: sizer, anchor: content, before: true };
	}
	return { parent: sizer, anchor: content, before: Boolean(content) };
}

function refreshView(app: App, view: MarkdownView, force: boolean): void {
	const file = view.file;

	if (view.getMode() === "source") {
		// The hidden preview DOM can linger while source mode is active.
		const previewSizer = view.containerEl.querySelector<HTMLElement>(
			".markdown-preview-sizer",
		);
		if (previewSizer) removePanel(previewSizer);

		const livePreviewHost = getLivePreviewHost(view);
		if (livePreviewHost) {
			if (file) mountPanel(app, livePreviewHost, file, force);
			else removePanel(livePreviewHost.parent);
			return;
		}

		// Raw source mode: drop any stale panel.
		const sizer = view.containerEl.querySelector<HTMLElement>(".cm-sizer");
		if (sizer) removePanel(sizer);
		return;
	}

	// Reading view. The hidden live-preview DOM can linger too, so clear its
	// panel before placing the one for the preview.
	const sourceSizer = view.containerEl.querySelector<HTMLElement>(
		".markdown-source-view .cm-sizer",
	);
	if (sourceSizer) removePanel(sourceSizer);

	const readingViewHost = getReadingViewHost(view);
	if (readingViewHost) {
		if (file) mountPanel(app, readingViewHost, file, force);
		else removePanel(readingViewHost.parent);
	}
}

export function refreshNoteContextPanels(app: App): void {
	for (const leaf of app.workspace.getLeavesOfType("markdown")) {
		const view = leaf.view;
		if (view instanceof MarkdownView) refreshView(app, view, true);
	}
}

export function registerNoteContextPanel(plugin: Plugin): void {
	const app = plugin.app;
	let refreshTimer: number | undefined;

	const scheduleRefresh = (): void => {
		if (refreshTimer !== undefined) window.clearTimeout(refreshTimer);
		refreshTimer = window.setTimeout(() => {
			refreshTimer = undefined;
			refreshNoteContextPanels(app);
		}, 0);
	};

	plugin.register(() => {
		if (refreshTimer !== undefined) window.clearTimeout(refreshTimer);
	});

	plugin.registerEvent(app.workspace.on("layout-change", scheduleRefresh));
	plugin.registerEvent(app.workspace.on("file-open", scheduleRefresh));
	plugin.registerEvent(app.workspace.on("active-leaf-change", scheduleRefresh));
	plugin.registerEvent(
		app.metadataCache.on("changed", (file: TFile) => {
			const isOpen = app.workspace
				.getLeavesOfType("markdown")
				.some(
					(leaf) =>
						(leaf.view as MarkdownView).file?.path === file.path,
				);
			if (isOpen) scheduleRefresh();
		}),
	);

	// Reading view re-renders replace the preview's DOM, so put the panel back
	// whenever a rendered note asks for one. Embedded notes are left alone.
	plugin.registerMarkdownPostProcessor((el, ctx) => {
		if (el.closest(".internal-embed, .markdown-embed")) return;

		const readingView = el.closest(".markdown-reading-view");
		const sizer = el.closest(".markdown-preview-sizer") as HTMLElement | null;
		if (!readingView || !sizer) return;

		const file = app.vault.getAbstractFileByPath(ctx.sourcePath);
		if (!(file instanceof TFile)) return;

		const header = sizer.querySelector<HTMLElement>(":scope > .mod-header");
		if (header) {
			mountPanel(app, { parent: header, anchor: null }, file, false);
			return;
		}
		const backlinks = sizer.querySelector<HTMLElement>(
			":scope > .embedded-backlinks",
		);
		if (backlinks) {
			mountPanel(app, { parent: sizer, anchor: backlinks, before: true }, file, false);
			return;
		}
		const pusher = sizer.querySelector<HTMLElement>(
			":scope > .markdown-preview-pusher",
		);
		mountPanel(app, { parent: sizer, anchor: pusher }, file, false);
	});

	// Pick up notes that are already open when the plugin loads.
	scheduleRefresh();
}
