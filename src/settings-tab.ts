import { App, PluginSettingTab, Setting } from "obsidian";
import type ConductorObsidian from "./main";

const GITHUB_REPO = "greggannicott/gg-obsidian";
const RELEASES_URL = `https://github.com/${GITHUB_REPO}/releases`;
const LATEST_RELEASE_API = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;
const CACHE_TTL_MS = 10 * 60 * 1000;

type CachedLatest = {
	version: string;
	url: string;
	checkedAt: number;
};

let latestCache: CachedLatest | null = null;

function compareVersions(a: string, b: string): number {
	const parse = (v: string) =>
		v
			.replace(/^v/i, "")
			.split("-")[0]
			.split(".")
			.map((part) => {
				const n = parseInt(part, 10);
				return Number.isNaN(n) ? 0 : n;
			});
	const pa = parse(a);
	const pb = parse(b);
	const len = Math.max(pa.length, pb.length);
	for (let i = 0; i < len; i++) {
		const x = pa[i] ?? 0;
		const y = pb[i] ?? 0;
		if (x !== y) return x - y;
	}
	return 0;
}

async function fetchLatestVersion(
	force: boolean,
): Promise<CachedLatest> {
	const now = Date.now();
	if (!force && latestCache && now - latestCache.checkedAt < CACHE_TTL_MS) {
		return latestCache;
	}

	const response = await fetch(LATEST_RELEASE_API, {
		method: "GET",
		headers: { Accept: "application/vnd.github+json" },
	});
	if (!response.ok) {
		throw new Error(`GitHub returned ${response.status} ${response.statusText}`);
	}

	const body = (await response.json()) as {
		tag_name?: unknown;
		html_url?: unknown;
	};
	if (typeof body.tag_name !== "string" || !body.tag_name) {
		throw new Error("GitHub response did not include a release tag");
	}

	const cached: CachedLatest = {
		version: body.tag_name.replace(/^v/i, ""),
		url: typeof body.html_url === "string" && body.html_url
			? body.html_url
			: RELEASES_URL,
		checkedAt: Date.now(),
	};
	latestCache = cached;
	return cached;
}

export class GgSettingsTab extends PluginSettingTab {
	plugin: ConductorObsidian;
	private latestSetting: Setting | null = null;

	constructor(app: App, plugin: ConductorObsidian) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();

		new Setting(containerEl)
			.setName("Installed version")
			.setDesc(this.plugin.manifest.version);

		this.latestSetting = new Setting(containerEl)
			.setName("Latest version")
			.setDesc("Checking…");

		this.latestSetting.addButton((button) =>
			button
				.setButtonText("Check again")
				.onClick(() => void this.refreshLatest(true)),
		);

		const releasesDesc = document.createDocumentFragment();
		releasesDesc.append("View all releases on ");
		const link = document.createElement("a");
		link.href = RELEASES_URL;
		link.textContent = "GitHub";
		releasesDesc.append(link);
		new Setting(containerEl).setName("Release history").setDesc(releasesDesc);

		void this.refreshLatest(false);
	}

	private async refreshLatest(force: boolean): Promise<void> {
		const setting = this.latestSetting;
		if (!setting) return;

		setting.setDesc("Checking…");
		try {
			const latest = await fetchLatestVersion(force);
			const cmp = compareVersions(latest.version, this.plugin.manifest.version);
			if (cmp > 0) {
				setting.setDesc(
					`Update available: ${latest.version} (installed ${this.plugin.manifest.version})`,
				);
			} else {
				setting.setDesc(
					`You're up to date (${this.plugin.manifest.version})`,
				);
			}
		} catch (error) {
			const reason = error instanceof Error ? error.message : String(error);
			setting.setDesc(`Couldn't check for updates: ${reason}`);
		}
	}
}