# RepTile changelog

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
