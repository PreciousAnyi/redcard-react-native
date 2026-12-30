# RedCard

RedCard records exam offences fairly. An invigilator issues a card in the hall, three people sign it, the student sees it at once and can appeal, and the exams office decides.

It is a full rebuild, in React Native, of an earlier Kotlin app, with a new design and its own server.

**Live demo:** https://redcard.preciousifeanyi.com (choose **Try the demo**)

![Student record, issuing a card, a card's history, the admin home and dark mode](docs/screens.png)

## What it does

| Who | What they can do |
| --- | --- |
| Student | See points on a card that fills up, show an ID code, see exams, appeal a card within 7 days, follow a hearing |
| Invigilator | Take attendance by scanning ID codes or tapping names, issue a card with a note, a photo and three signatures, revoke a card within 24 hours, keep photos of paper attendance sheets |
| Administrator | Decide appeals, set hearings and record outcomes, approve staff, add exams, change offence points, post news, give password reset codes |

At 10 points a student holds a yellow card. At 20 a committee case opens by itself. Every card keeps its full history, and a PDF report can be made from it. All screens have a light and a dark look, and changes reach other phones live.

### What changed from the first version

- A revoked card used to be deleted while its points stayed. Now the points go and the record stays, with a reason.
- Anyone could read any student's cards. Now the server sends each person only what they may see.
- Invigilators could sign up and start at once. Now an administrator approves them.
- Students and administrators had no screens. Now they do.

## Run it

You need Node 24. No database is needed to try it: the server keeps data in memory until it stops.

```bash
npm install --legacy-peer-deps && npm --prefix server install
```

```bash
npm run server
```

In a second terminal:

```bash
npm run web
```

Open http://localhost:8090 and choose **Try the demo**. Each visitor gets a private school with made-up people, and can switch between the three roles in Account.

For a phone or emulator, run `npm run android` or `npm run ios`. The app finds the server on the same computer by itself. For any other server, set `EXPO_PUBLIC_API_URL`, for example `https://example.com/api`.

## The server

The API is described at http://localhost:4200/api/docs. Settings are environment variables:

| Name | Meaning |
| --- | --- |
| `DATABASE_URL` | PostgreSQL address. Without it, data is kept in memory. Required in production |
| `JWT_SECRET` | Signs sessions, 32 characters or more. Required in production |
| `DEMO` | `1` (default) gives each visitor a private demo. `0` runs one real school |
| `ADMIN_NUMBER`, `ADMIN_NAME`, `ADMIN_PASSWORD` | The first administrator of a real school |
| `PORT` | Default 4200 |
| `ORIGINS` | Other web addresses that may call the API, separated by commas |
| `PROXIES` | How many proxies stand in front, so limits see the real visitor |
| `WEB_DIR` | Folder of the exported web app, if the server should serve it |

`docker-compose.yml` runs the web app, the API and PostgreSQL together, behind a proxy that handles HTTPS. It needs `DB_PASSWORD` and `JWT_SECRET`, then `docker compose up -d --build`.

## Checks

```bash
npm run check
```

This runs the linter, the type checks, the tests of the rules and the tests of the API. To run the API tests on PostgreSQL, set `TEST_DATABASE_URL` to an empty database.

## How the code is laid out

- `shared/` holds the rules (points, appeals, who may do what) and the sample data. The app and the server use the same file, so they cannot disagree.
- `server/` is the API: Hono, PostgreSQL and a WebSocket for live changes.
- `src/app/` holds the screens, `src/components/` the shared parts, `src/lib/` the theme, data and helpers.

Built with Expo, React Native, TypeScript, Reanimated, Gesture Handler, Zustand and Phosphor icons.

## Limits

- The app needs a connection. There is no offline mode yet.
- News and notifications show inside the app. There are no push messages or emails.
- The three signers sign on the invigilator's phone. The app does not check who is holding it.
- Photos are stored in the database, which suits a school, not a whole country.

## Licence

MIT
