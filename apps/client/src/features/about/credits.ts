import { hostedMedia } from "../../sync/media.ts";
import { ATTRIBUTION, OFFICIAL } from "@reptile/exercise-data";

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
  adapted: string;
  permission: string;
  logo: string;
}): Credit[] {
  return [
    {
      work: labels.logo,
      author: "jabrele",
      sourceUrl: "https://jabrele.artstation.com/",
    },
    ...(OFFICIAL || hostedMedia
      ? [
          {
            work: labels.media,
            author: "MoveKit",
            license: labels.permission,
            sourceUrl: "https://movekit.com/",
          },
        ]
      : []),
    {
      work: labels.adapted,
      author: "MoveKit",
      license: "CC BY 4.0",
      sourceUrl: "https://movekit.com/",
      notice: "https://creativecommons.org/licenses/by/4.0/",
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
