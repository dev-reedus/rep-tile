/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/vanillajs" />

declare module "virtual:exercise-still-packs" {
  export const totalBytes: number;
  const packs: import("./platform/prefetchStills.ts").StillPack[];
  export default packs;
}
