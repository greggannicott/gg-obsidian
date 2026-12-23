import { App, ButtonComponent, Modal } from "obsidian";

export type MovieFlags = {
	toWatch: boolean;
	watched: boolean;
};

// Prompts for the two movie status flags before a Movie note is created. Both
// start unchecked and can be toggled independently (including both at once).
export class MovieFlagsModal extends Modal {
	private resolve: ((flags: MovieFlags | null) => void) | null = null;
	private submitted = false;
	private toWatch = false;
	private watched = false;

	constructor(app: App, private movieTitle: string) {
		super(app);
		this.modalEl.addClass("movie-flags-modal");
	}

	onOpen(): void {
		super.onOpen();
		this.setTitle("Add Movie Note");
		this.contentEl.createEl("p", {
			text: `Choose the status for “${this.movieTitle}”.`,
		});

		const toggles = this.contentEl.createDiv({ cls: "movie-flags-toggles" });
		this.addToggle(toggles, "To Watch", (checked) => {
			this.toWatch = checked;
		});
		this.addToggle(toggles, "Watched", (checked) => {
			this.watched = checked;
		});

		const buttons = this.contentEl.createDiv({
			cls: "modal-button-container",
		});
		new ButtonComponent(buttons)
			.setButtonText("Cancel")
			.onClick(() => this.close());
		new ButtonComponent(buttons)
			.setButtonText("Create")
			.setCta()
			.onClick(() => this.finish());

		this.contentEl.addEventListener("keydown", (evt) => {
			if (evt.key === "Enter") {
				evt.preventDefault();
				this.finish();
			}
		});
	}

	private addToggle(
		container: HTMLElement,
		label: string,
		onChange: (checked: boolean) => void,
	): void {
		const row = container.createDiv({ cls: "movie-flags-row" });
		const checkbox = row.createEl("input", {
			attr: { type: "checkbox", id: `movie-flag-${label.toLowerCase().replace(/\s+/g, "-")}` },
		});
		checkbox.addEventListener("change", () => onChange(checkbox.checked));
		row.createEl("label", {
			text: label,
			attr: { for: checkbox.id },
		});
	}

	private finish(): void {
		if (this.submitted) return;
		this.submitted = true;
		this.resolve?.({ toWatch: this.toWatch, watched: this.watched });
		this.resolve = null;
		this.close();
	}

	onClose(): void {
		if (!this.submitted) {
			this.resolve?.(null);
			this.resolve = null;
		}
		super.onClose();
	}

	static show(app: App, movieTitle: string): Promise<MovieFlags | null> {
		return new Promise((resolve) => {
			const modal = new MovieFlagsModal(app, movieTitle);
			modal.resolve = resolve;
			modal.open();
		});
	}
}
