import { App, TFile } from "obsidian";
import type {
	ConductorSelectorGrouping,
	ConductorSelectorOptions,
} from "../conductor-selector-modal";
import type { NoteAssociations } from "../note-associations";
import type { NoteAction } from "../note-actions/types";
import type { NoteContextPanelDefinition } from "../note-context-panel/types";

export const CATEGORY_GROUPS = [
	"Capture",
	"Work",
	"Journal",
	"Music",
	"Screen",
	"Podcasts",
	"Health & Fitness",
	"Self Improvement",
	"Periodic Notes",
	"Other",
] as const;

export type CategoryGroup = (typeof CATEGORY_GROUPS)[number];

export const DEFAULT_CATEGORY_GROUP: CategoryGroup = "Other";
export const DEFAULT_CATEGORY_DIRECTORY = "References/";

// The standalone category used by the picker's "Any Note" browse entry.
export const ANY_NOTE_CATEGORY = "Plain Note";

/** How notes in a category are rendered and searched by the selector. */
export type CategoryDisplayConfig = {
	getText: (app: App, file: TFile) => string;
	getSearchText?: (app: App, file: TFile) => string;
	getSearchTexts?: (app: App, file: TFile) => string[];
	getSubtext?: (app: App, file: TFile) => string | null;
	getTitleRightMeta?: (app: App, file: TFile) => string | null;
	getTitlePrefix?: (app: App, file: TFile) => string | null;
	getMeta?: (app: App, file: TFile) => { label?: string; value: string }[] | null;
	getBadges?: (app: App, file: TFile) => string[];
	sortItems?: (app: App, a: TFile, b: TFile) => number;
	rankGroupsByRelevance?: boolean;
	getGroupings?: (app: App) => ConductorSelectorGrouping<TFile>[];
};

export type BaseSelector =
	| string
	| ((app: App, file: TFile) => string | null);

export type BreadcrumbCrumbItem =
	| { kind: "file"; file: TFile }
	| { kind: "missing"; label: string };

export interface BreadcrumbCrumb {
	items: BreadcrumbCrumbItem[];
	separator?: string;
}

export type BreadcrumbAncestorInput =
	| string
	| { property: string; all?: boolean; separator?: string };

export interface CategoryBreadcrumbConfig {
	ancestors: BreadcrumbAncestorInput[];
	baseVia?: string;
}

export type CategoryContextPanelConfig = {
	base?: BaseSelector;
	breadcrumbs?: CategoryBreadcrumbConfig;
	panel?: Omit<NoteContextPanelDefinition, "categories">;
};

/** A note chosen from a picker, paired with the text the picker displayed. */
export interface SelectedNote {
	file: TFile;
	label: string;
}

export type CategorySelectorContext = {
	currentFile?: TFile | null;
	associations?: NoteAssociations | null;
};

export type CategorySelectorDefinition<T = any> = {
	options: ConductorSelectorOptions<T>;
	describe: (item: T) => SelectedNote | null;
};

export type CategorySelectorConfig = {
	/** Selector used by the combined open/create flow. */
	buildOptions?: (
		app: App,
		context: CategorySelectorContext,
	) => CategorySelectorDefinition<any> | null;
	/** Optional dedicated handler used by the open-only flow. */
	selectExisting?: (
		app: App,
		context: CategorySelectorContext,
	) => Promise<SelectedNote | null>;
	/**
	 * Allow `buildOptions` to be used by the open-only flow when there is no
	 * `selectExisting`. Defaults to true.
	 */
	useBuildOptionsForOpenOnly?: boolean;
};

export type CategoryCreateOptions = {
	open?: boolean;
	selectedText?: string;
	sourceFile?: TFile | null;
	variantId?: string;
};

export type CategoryCreateHandler = (
	app: App,
	query: string,
	options: CategoryCreateOptions,
) => Promise<TFile | null>;

export type CategoryCreateVariant = {
	id: string;
	label: (query: string) => string;
	meta?: string;
	create: CategoryCreateHandler;
};

export type CategoryCreationKind = "bespoke" | "spotify" | "template" | "none";

export type CategoryCreationConfig = {
	kind?: CategoryCreationKind;
	create?: CategoryCreateHandler;
	variants?: CategoryCreateVariant[];
	label?: (query: string) => string;
	meta?: string;
	template?: string;
	directory?: string;
	labelFromCreatedNote?: boolean;
};

/**
 * One canonical entry per category. Anything omitted inherits the defaults
 * applied by `getCategoryDefinition()`.
 */
export type CategoryDefinition = {
	group?: CategoryGroup;
	includeInPicker?: boolean;
	standalone?: boolean;
	/** Label shown in the open/create category picker (defaults to a pluralised name). */
	pickerLabel?: string;
	display?: CategoryDisplayConfig;
	selector?: CategorySelectorConfig;
	creation?: CategoryCreationConfig;
	contextPanel?: CategoryContextPanelConfig;
	actions?: NoteAction[];
};

export type EffectiveCategoryDefinition = {
	name: string;
	group: CategoryGroup;
	includeInPicker: boolean;
	standalone: boolean;
	pickerLabel: string;
	display: CategoryDisplayConfig;
	selector: CategorySelectorConfig | null;
	creation: Required<
		Omit<
			CategoryCreationConfig,
			"kind" | "create" | "label" | "meta" | "template" | "labelFromCreatedNote"
		>
	> & {
		kind?: CategoryCreationKind;
		create?: CategoryCreateHandler;
		label?: (query: string) => string;
		meta?: string;
		template?: string;
		labelFromCreatedNote?: boolean;
	};
	contextPanel: CategoryContextPanelConfig | null;
	actions: NoteAction[];
};
