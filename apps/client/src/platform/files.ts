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
      filesystem: Pick<FilesystemPlugin, "writeFile">;
      share: Pick<SharePlugin, "share">;
    }
  | {
      native: false;
      doc: Document;
      url: Pick<typeof URL, "createObjectURL" | "revokeObjectURL">;
    };

/** Both platforms report a dismissed share sheet as this rejection. */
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
        }
      },
      async keep(file) {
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
