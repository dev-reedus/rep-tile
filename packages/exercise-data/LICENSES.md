# Exercise data licenses

The original library and the self-hosted animations come from
[hasaneyldrm/exercises-dataset](https://github.com/hasaneyldrm/exercises-dataset),
pinned at commit `7455efae41b330c265e7cd4b78dfa848e7ce5ebd`. Two licences
apply, to different parts.

## MoveKit exercise data

Exercise data by [MoveKit](https://movekit.com/), used under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
`src/generated/movekit.json` adapts names, aliases, equipment and muscle groups
from [the public dataset and Italian translations](https://github.com/movekit-dev/exercise-database/tree/v1.0.20261224/data).
RepTile normalizes these fields, fills missing translations, assigns tracking
types and retains existing IDs for matching exercises. New IDs use UUIDv5
with RepTile's catalog namespace and `movekit:<numeric dataset id>`.
Both editions and the API use the same catalog metadata.

## Optional private MoveKit assets

Purchased MoveKit videos, their optimized copies and posters, and the
instruction text in the purchased metadata are covered by
the purchaser’s [MoveKit agreement](https://movekit.com/license). Keep the
original archive, its LICENSE.txt and the purchase record private. The import
command writes only under `private/movekit/`. Exclude those files from Git,
public build artifacts and container images. The default library is independent
of this optional import.

## Exercise media: Gym visual (not MIT)

The stills and animations in `media/` (WebP and MP4, converted from the
dataset's 180×180 images and GIFs with Gym visual's permission) are **not**
covered by RepTile's MIT licence or the dataset's.

Exercise media (images & GIFs) is © Gym visual and redistributed here with permission, at 180×180 resolution. Keep the © Gym visual — https://gymvisual.com/ attribution intact. Reuse is governed by Gym visual's Terms & Conditions; obtain your own license there before reusing the media.

Terms and conditions: https://gymvisual.com/content/3-terms-and-conditions-of-use

## Exercise data: MIT

Names, muscles, equipment and instruction text (English and Italian) in
`src/generated/` derive from the dataset's data, under its MIT licence. The
curation in `curation/exercises.json` (cleaned names, Italian names, merges,
muscle decisions, aliases) is RepTile's, under the project licence. So are the
steps in `curation/instructions.json`, written for the 472 exercises the dataset
does not have and copied into `src/generated/instructions.*.json`.

```text
MIT License

Copyright (c) 2026 Hasan Emir Yıldırım

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation and data files (the "Software"),
to deal in the Software without restriction, including without limitation the
rights to use, copy, modify, merge, publish, distribute, sublicense, and/or
sell copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
