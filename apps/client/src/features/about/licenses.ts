/** One shipped package and its license, as the licenses script writes it. */
export type LicenseEntry = {
  name: string;
  version: string;
  license: string;
  author: string | null;
  homepage: string | null;
  text: string | null;
  notice: string | null;
};

/** The license list, as its own chunk: loaded only when the screen opens. */
export async function loadLicenses(): Promise<LicenseEntry[]> {
  return (await import("./licenses.json")).default;
}
