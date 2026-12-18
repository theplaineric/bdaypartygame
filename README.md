# Brainrot Kahoot (multiplayer)

Kahoot-style party quiz. One laptop runs the host screen on a TV, and everyone joins from their phone with a PIN or QR code. A PartyKit server keeps the game state and scores.

This branch has the multiplayer version. `main` has the single-device static quiz that deploys to GitHub Pages.

## Run it on your Wi‑Fi

```bash
pnpm install
pnpm party --port 1999   # game server (src/party/game.ts)
pnpm dev                  # Next.js app on port 3000
```

Open `http://<laptop-wifi-ip>:3000/host` on the laptop, not `localhost`, so the QR code and phones point at your laptop. Phones join at `/play`.

If the auto-detected addresses are wrong, set them in `.env.local`:

```text
NEXT_PUBLIC_APP_URL=http://192.168.1.25:3000
NEXT_PUBLIC_PARTYKIT_HOST=192.168.1.25:1999
```

## How a game runs

The host starts the game from the lobby. Each question shows a get-ready screen, then the question. The reveal comes when everyone has answered or the timer runs out. The host then steps through the leaderboard to the next question and finally the podium. Chaos rounds (double points, speed demon, blind round, reverse scoring, sabotage vote) come from the `chaos` field in `src/lib/questions.ts`.

Players who refresh or lose Wi‑Fi rejoin automatically. They can also rejoin by entering the same name again.

## Customizing

- Questions, media and audio: `src/lib/questions.ts` and `public/`.
- Scoring rules: `src/lib/scoring.ts` and `src/lib/constants.ts`.
