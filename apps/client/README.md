# Using RepTile

[RepTile](../../README.md) · [Development](../../CONTRIBUTING.md) · [Self-hosting](../../infra/README.md) · [Privacy](../../PRIVACY.md)

On first launch, choose **Continue offline** to open your diary immediately. Builds with accounts enabled also offer **Create account** and **Sign in**. Opening the welcome screen or reading the privacy policy makes no account request. Signing in or continuing offline dismisses the screen on this device. Existing installations skip it. The choice stays out of backups.

[Plan a workout](#training-plans) · [Find exercises](#finding-and-logging-exercises) · [Review progress](#strength-trends) · [Import a diary](#importing-from-strong-or-hevy) · [Set up sync](#sync-across-devices)

## Training plans

In **Workout → New plan**, name the plan, add existing routines or create new ones, then arrange them in training order. Select a plan to start any routine. Open a routine to edit its exercises. Changes apply everywhere that routine is used. Deleting a plan keeps its routines and past workouts.

Choose a starter under **New routine** or **Browse starter plans** to add an editable copy of Full Body, Upper / Lower, Push / Pull / Legs, 5×5 A/B, PHUL, PHAT, Dumbbell Full Body, Arnold Split or the 5-Day Body Part Split. Compare suggested weekly frequency, experience and goals, then expand a preview for equipment and primary muscles by session. Each copy has its own routines. These simplified templates provide set and rep targets.

## Weight progression

Open **Workout**, select a routine and choose **Weight progression** on a weighted exercise. Set the starting reps, target reps and weight increase. Progression starts off for every exercise.

For example, with three sets of 6–8 reps and an increase of 2.5, completing all three at 100 kg for at least 8 reps each prefills 102.5 kg for 6 reps next time. You can edit the suggestions. If you miss a target, the completed sets carry over without an increase.

RepTile checks the last finished workout for that routine. The first prescribed working or failure sets count. Warm-ups, drop sets and extra sets don’t count. Each weight increases in its logged unit (kg or lb). Tap the progression summary to change the rule or turn it off.

## Warm-up calculator

During a workout, open a weighted exercise’s options and choose **Warm-up calculator**. It starts with the first unfinished working set that has a weight, falling back to the first weighted working set. You can enter a different weight for the calculation without changing the workout.

The calculator targets 40%, 60% and 80% for 8, 5 and 3 reps. Barbell loads use your bar and enabled plates. Other exercises round to 2.5 kg or 5 lb. The preview omits repeated loads and anything at or above the working weight. Adjust reps or uncheck a suggestion, then choose **Add warm-up sets**.

Existing warm-ups are kept. Undo removes only the newly added sets you haven’t completed. Warm-ups have separate rounds in supersets and circuits and don’t count toward records or training volume.

## Supersets and circuits

Choose **Group exercises** on a routine card or in an exercise’s options during a workout. Select two exercises for a superset or three or more for a circuit. Save to see labels such as **A1** and **A2**. Reorder the cards to change the order within each round. Use **Edit group** to add or remove members, or **Ungroup all** to keep the sets and train separately.

A round includes one set from each exercise that still has a set at that position. For example, with three sets of presses and two sets of rows, the third round is presses only. Ticking a set takes you to the next unfinished set. The exercise that completes the round determines the rest time, including the usual warm-up and drop-set rules. Unticking a set in that round cancels its rest.

Workouts started from a routine or copied from History keep their groups. Changing a group during a session leaves the original routine and past workouts unchanged.

## Lock-screen rest countdown

Allow notifications in the native app, complete a set that starts a rest and lock your phone. The countdown follows changes you make in the app. Skipping the rest, unticking the triggering set or ending the workout clears it. The countdown shows no exercise details. The separate **Rest over** alert can still show the exercise name.

- **Android 16 and later** can show the countdown as a Live Update on the lock screen and in the status bar. Allow notifications, **Live Updates** and the **Live rest countdown** channel in RepTile’s system notification settings. The phone controls placement. On older Android versions or when promotion is unavailable, the notification shows a large countdown in both the collapsed and expanded rows. It expires at the end of the rest. The countdown channel defaults to normal priority with no sound or vibration. If the countdown is hidden on the lock screen, check the phone’s lock-screen notification settings and the **Live rest countdown** channel. Existing custom channel preferences are retained. The **Rest timer** channel controls the completion alert separately.
- **iOS 16.2 and later** uses a Live Activity and shows the timer in the Dynamic Island on supported phones. Allow Live Activities for RepTile. If iOS suspends RepTile, the finished activity can stay visible until you reopen the app or dismiss it.
- **Web and earlier iOS versions** keep the countdown in the app.

## Training history

During a workout, open an exercise’s options and choose **Swap exercise**. Completed sets stay with the original exercise. The replacement uses its own previous performance for prefill. The saved routine stays unchanged.

**History** shows one month at a time. Each training day has a coloured dot for every body area trained. Tap a day to see only its workouts.

Open **History → Sets by muscle** to compare muscle groups for a Monday–Sunday week or a calendar month. Training days count each local date once overall and once per muscle trained, including secondary muscles. The map and bars scale to the most trained muscle in the selected period. Each completed set counts once for each primary muscle and half for each secondary muscle. Timed sets count too. Warm-ups and workouts still in progress are excluded. RepTile uses the workout’s saved local date.

After repeating a routine, the workout summary compares volume, completed sets and duration with the previous finished session of that routine. Tap the date to open the earlier workout. The comparison follows the routine even if you rename it.

## Strength trends

On an exercise page, expand **Records by rep count** to see the heaviest load for each exact number of reps and the date you first lifted it. Bodyweight exercises show added load or assistance. Records cover all sessions regardless of the chart period (1M, 3M, 6M, 1Y or All).

Open a weighted exercise to see how your estimated one-rep max is changing. RepTile uses the best estimate from each of the last six qualifying completed workouts, starting once you have three. Only working and failure sets of 1–12 reps qualify. The chart range and metric controls leave this recent trend unchanged.

RepTile fits a straight line through the estimates and divides its slope by their average. Changes within ±0.5% per workout count as steady. For a steady trend, a plateau hint appears if the last four qualifying workouts span at least 21 days and none of the last three beats the first.

## Finding and logging exercises

The library has 711 exercises, based on the [MoveKit](https://movekit.com/) exercise list. The official apps show MoveKit animations. Self-hosted copies have the same exercises with Gym visual animations, so several exercises may share one animation or show a similar variation. A caption identifies each variation. For loosely related clips, review the instructions and muscle map first, then choose **Show related exercise** to watch the other movement.

Tap a demonstration to open it full screen. Pause, drag the timeline or choose 0.25×, 0.5× or 1× speed. Closing the viewer keeps the playback position. In official builds, expand **Common mistakes** under **How to** for additional MoveKit guidance.

In the workout or routine picker, choose **Browse exercise families** to expand related variations. Unclassified exercises appear under **Other exercises**. Typing a search returns to individual results. Exercise pages and **Swap exercise** suggest related variations when available. Each variation keeps its own records, history and progression.

Use the menu beside search to show Favorites, Recent, Frequent or Legacy. Legacy lists retired exercises used in workouts or routines. Equivalent older names are searchable and share progress, records and previous sets with the current exercise. Backups preserve the original IDs. Tap a star in the library or workout picker to save an exercise. Recent and Frequent use finished workouts with at least one completed set of that exercise. Each workout counts once.

For assisted machine pull-ups and dips, enter the amount of assistance as a positive number. History treats it as a deduction. For carries, enter time and optionally weight. Older carry sets recorded in reps keep their original units.

Enter whole seconds for timed sets. Distance exercises also require whole metres. For example, enter 90 seconds and 400 metres for a lap. The summary shows **1:30 · 400 m**. Timed sets count toward the workout and appear in history. Strength records and lifting volume use rep-based sets.

## Offline media and storage

The web app automatically saves exercise thumbnails for offline use in the background. The official web app loads visible images first and fetches the rest in small batches during idle time. It skips background downloads when the browser reports Data Saver or a 2G connection. The first download on self-hosted builds uses eight packs (about 1.5 MB total). If interrupted, the app checks for missing thumbnails at the next launch. Small updates download individual images. Native builds made with `cap:sync` include the images and omit the packs.

**Settings → Storage** shows the allocated diary database size (including the exercise catalog), thumbnail and animation file sizes, and available space when reported. Settings warns below 50 MB of remaining browser quota or 500 MB of free device space. Browser quota is an estimate. Media sizes exclude cache overhead.

On the web, open **Settings → Storage → Exercise animations** to download videos for offline use. Stay on that screen while downloading. If interrupted, start again to fetch only missing files. Clearing animations keeps thumbnails and workouts. Native apps include all videos.

## Importing from Strong or Hevy

Open **Settings → Your data → Import** and choose a UTF-8 workout CSV. RepTile recognizes Strong’s comma and semicolon layouts and Hevy’s workout export. Choose the units if the file leaves them out. Dates without a time zone use the importing device’s local time zone.

Review the workout preview and any invalid rows. Tap an exercise to change the suggested match, search the library and your custom exercises, or skip all its sets. Unmatched exercises appear first. RepTile saves a JSON safety copy before adding workouts. On the web, check that it downloaded before continuing.

Workouts with an existing start time are skipped. Rows with the same start time and exercise name are grouped together. If you skip an exercise or import a workout with invalid rows, importing that workout again won’t fill in the missing sets. Check the preview before importing.

The importer reads the file on this device. Imported sets and notes follow your usual sync settings. Timed sets require positive seconds. Distances are rounded to whole metres. Assisted exercises store assistance as negative load. Hevy superset links are preserved when at least two members are imported. RPE, rest timers and routine templates are omitted.

## Accounts and sync

Open **Settings → Manage account** to register, verify your address, sign in, reset a password or sign out. Account actions require connectivity. The diary works offline. Sessions are separate from diary backups. The client keeps access tokens in memory and stores refresh credentials in a browser HttpOnly cookie, iOS Keychain or Android Keystore-backed storage.

### Choose a server on Android or iOS

On the welcome screen or under **Settings → Account**, choose **Use a custom server** or **Change server**. Tap **Scan QR code** or enter the HTTPS origin, for example `https://api.example.com`, without a path. Tap **Test connection**, check the displayed address and server name, then **Use this server**. The test contacts that address without credentials. A compatible response does not verify who runs the server. Choose an operator you trust with your credentials and any data you sync.

To share your server address, encode just the API origin as a plain-text QR code. For example, with `qrencode` installed, run `qrencode -t ANSIUTF8 'https://api.example.com'` in a terminal. Keep invitation codes and credentials separate. The app decodes frames on the device and fills in the address for review. Manual entry works without camera access.

Sign out before switching servers. The address stays on the device and is excluded from diary exports. Choose **Restore default server** to test and confirm the build's default, or **Remove custom server** if the build has no default. A failed connection never switches servers.

Signing in does not link a new diary. **Enable sync** is a separate choice. A previously linked diary stays bound to the original server and account even after sign-out. Switching servers preserves local workouts and does not transfer them.

### Passkeys

After signing in with your password, open **Settings → Manage account → Passkeys → Add a passkey**. Give it a name, confirm your current password and follow the device prompt. Next time, choose **Sign in with a passkey** and pick your account. Email and password sign-in stays available.

You can rename a passkey or confirm your password to remove it. Removal blocks future sign-ins with that credential. Existing sessions stay active. Resetting your password revokes all sessions and all registered passkeys. Your credential manager may still list removed keys. Diary backups and sync exclude passkeys.

### Sync across devices

Update the sync server and all connected clients before enabling weight progression. Older versions can discard the rule when saving a routine. JSON backups now use format 4 and the app can still import formats 1–3.

Make a JSON backup first. On each device, sign in to the same account and choose **Settings → Manage account → Enable sync**. This links that diary to one account and server. The first sync merges existing rows from both sides. A different account cannot upload that diary. The server operator can read the synced data, including notes and deleted records.

Use **Sync now** to check for changes. Automatic sync runs at startup, on return to the app, when connectivity returns, after a workout and every five minutes while the app is visible and online. While a workout is open, sync waits until you finish or discard it. If a request fails, edits stay queued for the next attempt. **Pause** and sign-out stop automatic sync. Re-enable sync to resume.

The server resolves conflicting edits per row, using edit age relative to server receipt for concurrent changes. It clears deleted content after 90 days, keeping the identifiers and deletion times needed by offline devices. Exercises and routines still used by visible entries keep their details. Keep independent backups, as sync also propagates edits and deletions.

### Export, sign out or delete an account

In **Settings → Manage account**, choose **Export server data (JSON)** to download the diary already synced to the server. You can import the file with the same Merge and Replace options as a local backup. If a workout is still uploading, finish syncing first. Use **Back up now** to include local changes.

**Sign out** ends this device’s session. **Delete account** requires your current password and permanently removes the account, sessions and synced data from the server. Local diaries on other devices and independent backups remain.

Both options keep the local diary by default. To erase it, select **Also remove the diary from this device** before confirming. This removes settings, unsynced changes and any active workout. The app restarts with a fresh diary. The option is unavailable if another account owns the local diary.
