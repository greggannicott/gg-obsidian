import { App, Notice, TFile } from "obsidian";
import { ConductorSelectorModal } from "./conductor-selector-modal";
import { getFilesWithCategory, isFileType } from "./utilities";
import {
  searchApplePodcastEpisodes,
  resolveApplePodcastEpisode,
  createPodcastEpisodeNote as createPodcastEpisodeNoteRequest,
  ApplePodcastEpisode,
  PodcastEpisodeAlreadyExistsError,
  parseApplePodcastEpisodeUrl,
} from "./bff";
import { waitForVaultFile } from "./songs";

export function getPodcastEpisodeNotesBySource(app: App): Map<string, TFile> {
  const byUrl = new Map<string, TFile>();
  for (const file of getFilesWithCategory(app, "Show")) {
    if (!isFileType(app, file, "Podcast Episode")) continue;
    const fm = app.metadataCache.getFileCache(file)?.frontmatter;
    const source =
      (typeof fm?.["apple-podcast-url"] === "string" && fm["apple-podcast-url"].trim()) ||
      (typeof fm?.["apple-podcasts-url"] === "string" && fm["apple-podcasts-url"].trim()) ||
      "";
    if (!source) continue;
    const m = source.match(/[?&]i=(\d+)/);
    const key = m ? m[1] : source.trim();
    if (!byUrl.has(key)) byUrl.set(key, file);
  }
  return byUrl;
}

const PODCAST_SEARCH_MIN_LENGTH = 3;
const PODCAST_SEARCH_DEBOUNCE_MS = 500;
const PODCAST_SEARCH_LIMIT = 20;

export function podcastEpisodePickerOptions(
  app: App,
  overrides: { inVault?: Map<string, TFile> } & Partial<
    Parameters<typeof ConductorSelectorModal.show>[1]
  > = {},
): Parameters<typeof ConductorSelectorModal.show>[1] {
  const inVault = overrides.inVault ?? getPodcastEpisodeNotesBySource(app);
  const { inVault: _inVault, ...rest } = overrides;

  return {
    items: [],
    placeholder: "Search Apple Podcasts for an episode…",
    emptyText: `Type at least ${PODCAST_SEARCH_MIN_LENGTH} characters or paste an Apple Podcasts URL`,
    searchItems: (query: string) => {
      const parsed = parseApplePodcastEpisodeUrl(query);
      if (parsed) {
        return resolveApplePodcastEpisode(
          parsed.collectionId,
          parsed.trackId,
        ).then((v) => [v]);
      }
      return searchApplePodcastEpisodes(query, PODCAST_SEARCH_LIMIT);
    },
    searchMinLength: PODCAST_SEARCH_MIN_LENGTH,
    searchDebounceMs: PODCAST_SEARCH_DEBOUNCE_MS,
    getText: (episode: ApplePodcastEpisode) => episode.trackName,
    getSearchText: (episode: ApplePodcastEpisode) =>
      `${episode.trackName} ${episode.collectionName ?? ""}`.trim(),
    getSubtext: (episode: ApplePodcastEpisode) => episode.collectionName ?? null,
    getCover: (episode: ApplePodcastEpisode) =>
      episode.artworkUrl600 ?? null,
    getMeta: (episode: ApplePodcastEpisode) => {
      const meta: { value: string }[] = [];
      if (episode.collectionName) {
        meta.push({ value: episode.collectionName });
      }
      if (episode.releaseDate) {
        try {
          meta.push({ value: episode.releaseDate.slice(0, 10) });
        } catch {
          meta.push({ value: episode.releaseDate });
        }
      }
      if (episode.trackTimeMillis) {
        const total = Math.floor(episode.trackTimeMillis / 1000);
        const h = Math.floor(total / 3600);
        const m = Math.floor((total % 3600) / 60);
        const s = total % 60;
        meta.push({
          value:
            h > 0
              ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
              : `${m}:${String(s).padStart(2, "0")}`,
        });
      }
      return meta.length ? meta : null;
    },
    getBadges: (episode: ApplePodcastEpisode) =>
      inVault.has(String(episode.trackId)) || episode.notePath
        ? ["In vault"]
        : [],
    busyMessage: "Creating podcast episode note…",
    ...rest,
  };
}

export function showPodcastEpisodePicker(
  app: App,
  overrides: { inVault?: Map<string, TFile> } & Partial<
    Parameters<typeof ConductorSelectorModal.show>[1]
  > = {},
): Promise<ApplePodcastEpisode | null> {
  return ConductorSelectorModal.show(
    app,
    podcastEpisodePickerOptions(app, overrides),
  ) as Promise<ApplePodcastEpisode | null>;
}

export async function openOrCreatePodcastEpisodeNote(
  app: App,
  episode: ApplePodcastEpisode,
  inVault: Map<string, TFile>,
  options: { open?: boolean } = {},
): Promise<TFile | null> {
  const open = options.open ?? true;
  const existing =
    inVault.get(String(episode.trackId)) ??
    (episode.notePath
      ? (app.vault.getAbstractFileByPath(episode.notePath) as TFile | null)
      : null);
  if (existing instanceof TFile) {
    if (open) await app.workspace.getLeaf(false).openFile(existing);
    new Notice(`Podcast episode note already exists: ${existing.basename}`);
    return existing;
  }

  try {
    const result = await createPodcastEpisodeNoteRequest(episode.trackViewUrl);
    const file = await waitForVaultFile(app, result.notePath);
    if (!file) {
      new Notice(
        `Podcast episode note was created at ${result.notePath} but could not be opened.`,
      );
      return null;
    }
    if (open) await app.workspace.getLeaf(false).openFile(file);
    new Notice(`Podcast episode note created: ${file.basename}`);
    return file;
  } catch (error) {
    if (error instanceof PodcastEpisodeAlreadyExistsError) {
      const existingFile = error.notePath
        ? app.vault.getFileByPath(error.notePath)
        : null;
      if (existingFile) {
        if (open) await app.workspace.getLeaf(false).openFile(existingFile);
        new Notice(`Podcast episode note already exists: ${existingFile.basename}`);
        return existingFile;
      } else {
        new Notice(error.message);
        return null;
      }
    }
    new Notice(
      `Could not create podcast episode note: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
    return null;
  }
}

export { waitForVaultFile };