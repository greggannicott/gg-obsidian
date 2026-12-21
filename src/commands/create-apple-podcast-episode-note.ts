import { App, Notice, MarkdownView, TFile } from "obsidian";
import {
  createPodcastEpisodeNote as createPodcastEpisodeNoteRequest,
  ApplePodcastEpisode,
  PodcastEpisodeAlreadyExistsError,
} from "../bff";
import {
  getPodcastEpisodeNotesBySource,
  showPodcastEpisodePicker,
} from "../apple-podcasts";
import { readClipboardText } from "../utilities";
import { waitForVaultFile } from "../songs";

export type CreatePodcastEpisodeNoteOptions = { open?: boolean; replaceSelection?: boolean; query?: string };

export const createPodcastEpisodeNote = async (
  app: App,
  options: CreatePodcastEpisodeNoteOptions = {},
): Promise<TFile | null> => {
  const open = options.open ?? true;
  const replaceSelection = options.replaceSelection ?? true;
  const activeView = app.workspace.getActiveViewOfType(MarkdownView);
  const editor = activeView?.editor;
  const selectedText = editor?.getSelection() ?? "";
  const selectedRange = editor?.listSelections()?.[0];

  const inVault = getPodcastEpisodeNotesBySource(app);

  let initialValue = "";
  const trimmedQuery = options.query?.trim();
  if (trimmedQuery) {
    initialValue = trimmedQuery;
  } else if (selectedText.trim()) {
    const parsed = selectedText.trim().match(/podcasts\.apple\.com/i);
    if (parsed) initialValue = selectedText.trim();
  } else {
    const clipboard = await readClipboardText();
    if (clipboard.trim().match(/podcasts\.apple\.com/i)) {
      initialValue = clipboard.trim();
    }
  }

  let capturedFile: TFile | null = null;

  await showPodcastEpisodePicker(app, {
    initialValue,
    inVault,
    onSelectAsync: async (episode: ApplePodcastEpisode) => {
      const existing = inVault.get(String(episode.trackId));
      if (existing) {
        capturedFile = existing;
        if (open) {
          await app.workspace.getLeaf(false).openFile(existing);
        }
        new Notice(`Podcast episode note already exists: ${existing.basename}`);
        return true;
      }

      try {
        const result = await createPodcastEpisodeNoteRequest(episode.trackViewUrl);
        const file = await waitForVaultFile(app, result.notePath);
        if (!file) {
          new Notice(
            `Podcast episode note was created at ${result.notePath} but could not be opened.`,
          );
          return true;
        }

        capturedFile = file;
        if (replaceSelection && editor && selectedRange && selectedText.trim()) {
          editor.replaceRange(
            `[[${file.basename}]]`,
            selectedRange.anchor,
            selectedRange.head,
          );
          try {
            await activeView?.save();
          } catch {
            // best effort
          }
        }

        if (open) {
          await app.workspace.getLeaf(false).openFile(file);
        }
        new Notice(`Podcast episode note created: ${file.basename}`);
        return true;
      } catch (error) {
        if (error instanceof PodcastEpisodeAlreadyExistsError) {
          const existingFile = error.notePath
            ? app.vault.getFileByPath(error.notePath)
            : null;
          if (existingFile) {
            capturedFile = existingFile;
            if (open) {
              await app.workspace.getLeaf(false).openFile(existingFile);
            }
            new Notice(
              `Podcast episode note already exists: ${existingFile.basename}`,
            );
          } else {
            new Notice(error.message);
          }
          return true;
        }

        new Notice(
          `Could not create podcast episode note: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
        return false;
      }
    },
  });
  return capturedFile;
};