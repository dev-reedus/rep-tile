import { ATTRIBUTION } from "@reptile/exercise-data";

/** One line of the Image credits sheet. */
export type Credit = {
  work: string;
  author: string;
  /** Absent for work made for RepTile, with no licence to name. */
  license?: string;
  sourceUrl: string;
  /** Text the licence requires verbatim. */
  notice?: string;
};

/** The logo artist and every bundled third-party work, with its credit (AGENT.md §7). */
export function buildCredits(labels: {
  map: string;
  media: string;
  data: string;
  permission: string;
  logo: string;
}): Credit[] {
  return [
    {
      work: labels.logo,
      author: "jabrele",
      sourceUrl: "https://jabrele.artstation.com/",
    },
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
