import { ATTRIBUTION } from "@reptile/exercise-data";

/** One line of the Image credits sheet. */
export type Credit = {
  work: string;
  author: string;
  license: string;
  sourceUrl: string;
  /** Text the licence requires verbatim. */
  notice?: string;
};

/** Every bundled third-party work shown in the app and its credit (AGENT.md §7). */
export function buildCredits(labels: {
  map: string;
  media: string;
  data: string;
  permission: string;
}): Credit[] {
  return [
    {
      work: labels.media,
      author: "Gym visual",
      license: labels.permission,
      sourceUrl: "https://gymvisual.com/",
      notice: ATTRIBUTION,
    },
    {
      work: labels.data,
      author: "Hasan Emir Yıldırım",
      license: "MIT",
      sourceUrl: "https://github.com/hasaneyldrm/exercises-dataset",
    },
    {
      work: labels.map,
      author: "GV79",
      license: "MIT",
      sourceUrl: "https://github.com/GV79/react-body-highlighter",
    },
  ];
}
