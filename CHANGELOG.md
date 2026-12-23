# RepTile changelog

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
