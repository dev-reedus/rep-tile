import {
  Directory,
  Encoding,
  type FilesystemPlugin,
} from "@capacitor/filesystem";
import type { SharePlugin } from "@capacitor/share";

export type OutFile = { name: string; mime: string; text: string };

export type Files = {
  /**
   * Hands a file to the user: the share sheet on the phone (save to Files,
   * send, AirDrop…), a download on the web. "cancelled" only on the phone.
   */
  share(file: OutFile): Promise<"shared" | "cancelled">;
  /** Where keep() puts files, known up front so the UI can say so. */
  keepsIn: "documents" | "downloads";
  /** Keeps a copy without asking: the phone's Documents folder, or a download. */
  keep(file: OutFile): Promise<"documents" | "downloads">;
};

type Deps =
  | {
      native: true;
      filesystem: Pick<
        FilesystemPlugin,
        "writeFile" | "deleteFile" | "requestPermissions"
      >;
      share: Pick<SharePlugin, "share">;
    }
  | {
      native: false;
      doc: Document;
      url: Pick<typeof URL, "createObjectURL" | "revokeObjectURL">;
    };

/**
 * Both platforms reject a dismissed share sheet with "Share canceled"
 * (checked against @capacitor/share 9.0.2, SharePlugin.swift and
 * SharePlugin.java). Re-check this match when upgrading the plugin.
 */
const isCancel = (e: unknown) =>
  e instanceof Error && /cancel/i.test(e.message);

export function createFiles(deps: Deps): Files {
  if (deps.native) {
    const { filesystem, share } = deps;
    return {
      keepsIn: "documents",
      async share(file) {
        const { uri } = await filesystem.writeFile({
          path: file.name,
          data: file.text,
          directory: Directory.Cache,
          encoding: Encoding.UTF8,
        });
        try {
          await share.share({ title: file.name, files: [uri] });
          return "shared";
        } catch (e) {
          if (isCancel(e)) return "cancelled";
          throw e;
        } finally {
          // The sheet has handed the file on (or was closed): drop our copy.
          await filesystem
            .deleteFile({ path: file.name, directory: Directory.Cache })
            .catch(() => undefined);
        }
      },
      async keep(file) {
        // Android 8–10 need the storage permission for the public Documents
        // folder; iOS and newer Android answer "granted" straight away.
        const { publicStorage } = await filesystem.requestPermissions();
        if (publicStorage !== "granted")
          throw new Error("no permission to write to Documents");
        await filesystem.writeFile({
          path: file.name,
          data: file.text,
          directory: Directory.Documents,
          encoding: Encoding.UTF8,
          recursive: true,
        });
        return "documents";
      },
    };
  }

  const { doc, url } = deps;
  const download = (file: OutFile) => {
    const href = url.createObjectURL(
      new Blob([file.text], { type: file.mime }),
    );
    const a = doc.createElement("a");
    a.href = href;
    a.download = file.name;
    a.hidden = true;
    doc.body.append(a);
    a.click();
    a.remove();
    // Give the browser a moment to start the download before freeing it.
    setTimeout(() => {
      url.revokeObjectURL(href);
    }, 1000);
  };
  return {
    keepsIn: "downloads",
    share(file) {
      download(file);
      return Promise.resolve("shared");
    },
    keep(file) {
      download(file);
      return Promise.resolve("downloads");
    },
  };
}
