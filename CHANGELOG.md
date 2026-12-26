# RepTile changelog

## 0.11.0 beta

**Before upgrading**, back up your diary and server database. Update the API and all synced clients before enabling weight progression. Older versions can discard progression rules. This release writes format 4 backups and still imports formats 1–3.

- Import workouts from Strong and Hevy CSV files. Review exercise matches and units before saving. RepTile skips duplicate start times and saves a safety copy.
- Group exercises into supersets and circuits. Rest starts after the last set in each round.
- Calculate warm-up sets from your working weight and available plates. Set optional weight increases for each exercise in a routine when all prescribed sets reach the target reps.
- Swap exercises during a workout while keeping completed sets. Review training frequency, records by rep count and one-month or six-month chart ranges.
- Follow the rest countdown on the lock screen. Android 16 and later can show a Live Update. Other Android devices use an ongoing notification. iOS 16.2 and later supports Live Activities.
- Add, rename and revoke passkeys in Manage account on supported deployments. Email and password sign-in stays available. A password reset revokes all passkeys and sessions. See [passkey setup](README.md#passkeys) for mobile domain requirements.
- Check storage usage and get low-space warnings. Settings dialogs adapt to smaller screens, and the two-column exercise library keeps its scroll position more reliably.

## 0.10.0 beta

**Upgrading a server with accounts:** signup now uses six-digit codes, so new accounts need this version of both the app and the server. Signing in and resetting a password still work with the 0.9.1 app. The database migrates when the new server starts. Back it up first.

- History shows one month at a time. Coloured dots mark the body areas trained each day. Tap a day to see its workouts.
- Going back from a workout returns to the same month, day and scroll position in History.
- Signup codes have six digits, expire after 10 minutes and allow five attempts. You can request another after 60 seconds.
- On phones, content scrolls behind the floating tab bar.
- The privacy policy and account deletion instructions have public web pages in English and Italian. The policy now covers backup retention and server logs.
- Self-hosted servers can run encrypted nightly backups to S3-compatible storage such as Cloudflare R2, with a monthly restore test. Backups are off until configured. Set `BACKUP_ENABLED=false` to pause them. See the [backup guide](infra/backup/README.md).
- Server administrators can view account totals, look up accounts and delete them over SSH with `infra/admin.sh`.

## 0.9.1 beta

- On phones, swipe left or right to switch between Workout, History, Exercises and Settings. Swipes leave open workouts and detail pages in place.
- Fixed scroll jumps and a flashing back-to-top button after choosing a letter in the exercise library or workout picker.
- Fixed scroll position corrections in the two-column exercise library on desktop.
- Docker image publishing now retries failed pushes and lets each architecture finish independently.

## 0.9.0 beta

The first RepTile beta includes an offline-first web app and an optional self-hosted API. You can [run the web app with Docker](README.md#self-hosting-with-docker) and start logging workouts without an account.

- Log weights, reps, time and distance. Use the rest timer and plate calculator during a workout.
- Browse more than 1,200 exercises with demonstrations, create custom exercises and organize routines into plans.
- Review personal records, strength trends, plateau hints, routine comparisons and weekly or monthly sets by muscle.
- Back up and restore your diary with JSON, or export CSV for a spreadsheet.
- Optionally sync across devices using a self-hosted server. The server supports registration controls and email delivery through SMTP or Resend.

The interface is available in English and Italian. Server discovery reports API version 1. Before switching web origins or testing sync, export a JSON backup from **Settings → Your data**.
