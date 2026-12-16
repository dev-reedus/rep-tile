// @vitest-environment jsdom
import { Directory, Encoding } from "@capacitor/filesystem";
import { describe, expect, it, vi } from "vitest";
import { createFiles } from "./files.ts";

const FILE = {
  name: "reptile-2026-12-16.json",
  mime: "application/json",
  text: '{"app":"reptile"}',
};

function nativeDeps(shareError?: Error) {
  const writeFile = vi.fn(({ path }: { path: string }) =>
    Promise.resolve({ uri: `file:///dir/${path}` }),
  );
  const share = vi.fn(() =>
    shareError ? Promise.reject(shareError) : Promise.resolve({}),
  );
  return {
    deps: {
      native: true as const,
      filesystem: { writeFile },
      share: { share },
    },
    writeFile,
    share,
  };
}

describe("files on the phone", () => {
  it("share writes the file to the cache and opens the share sheet with it", async () => {
    const { deps, writeFile, share } = nativeDeps();
    expect(await createFiles(deps).share(FILE)).toBe("shared");
    expect(writeFile).toHaveBeenCalledWith({
      path: FILE.name,
      data: FILE.text,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
    });
    expect(share).toHaveBeenCalledWith({
      title: FILE.name,
      files: [`file:///dir/${FILE.name}`],
    });
  });

  it("a cancelled share sheet is reported as cancelled", async () => {
    const { deps } = nativeDeps(new Error("Share canceled"));
    expect(await createFiles(deps).share(FILE)).toBe("cancelled");
  });

  it("other share failures throw", async () => {
    const { deps } = nativeDeps(new Error("boom"));
    await expect(createFiles(deps).share(FILE)).rejects.toThrow("boom");
  });

  it("keep writes the file to Documents", async () => {
    const { deps, writeFile, share } = nativeDeps();
    expect(createFiles(deps).keepsIn).toBe("documents");
    expect(await createFiles(deps).keep(FILE)).toBe("documents");
    expect(writeFile).toHaveBeenCalledWith({
      path: FILE.name,
      data: FILE.text,
      directory: Directory.Documents,
      encoding: Encoding.UTF8,
      recursive: true,
    });
    expect(share).not.toHaveBeenCalled();
  });
});

describe("files on the web", () => {
  function webDeps() {
    const clicks: { href: string; download: string }[] = [];
    const doc = document.implementation.createHTMLDocument();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clicks.push({ href: this.href, download: this.download });
    });
    const url = {
      createObjectURL: vi.fn<(blob: Blob) => string>(() => "blob:fake"),
      revokeObjectURL: vi.fn(),
    };
    return { deps: { native: false as const, doc, url }, clicks, url };
  }

  it("share and keep download the file", async () => {
    vi.useFakeTimers();
    const { deps, clicks, url } = webDeps();
    const files = createFiles(deps);
    expect(await files.share(FILE)).toBe("shared");
    expect(files.keepsIn).toBe("downloads");
    expect(await files.keep(FILE)).toBe("downloads");
    expect(clicks).toEqual([
      { href: "blob:fake", download: FILE.name },
      { href: "blob:fake", download: FILE.name },
    ]);
    const blob = url.createObjectURL.mock.calls[0]?.[0];
    if (blob === undefined) throw new Error("no blob");
    expect(blob.type).toBe(FILE.mime);
    expect(await blob.text()).toBe(FILE.text);
    expect(url.revokeObjectURL).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(url.revokeObjectURL).toHaveBeenCalledWith("blob:fake");
    vi.useRealTimers();
    expect(deps.doc.querySelector("a")).toBe(null);
  });
});
