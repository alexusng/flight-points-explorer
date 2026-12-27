# Points Explorer

A personal, installable web app that shows what an award flight costs in US Amex Membership Rewards points. It is a static site: no server, accounts, trackers or paid services.

## How it gets flight data

The app does not search airlines itself.

- **Demo** makes up flights so you can try the app. They are always labeled DEMO.
- **My results** shows results you import:
  1. Fill in the search and press **Copy search prompt**.
  2. Paste it into an AI assistant that has the [Seats.aero connector](https://seats.aero/mcp). No Seats.aero account is needed for departures in the next 60 days.
  3. Paste the reply back into the app.

The assistant can make mistakes, and Seats.aero data is cached. Check the seat with the airline before you transfer points.

The import format is in [`public/example-awards.json`](public/example-awards.json) and enforced in `src/providers/manual.ts`. Use `null` for anything unknown.

### Why the app does not call Seats.aero directly

[Its docs](https://developers.seats.aero/reference/mcp-overview) say the MCP server is for AI apps and assistants, and send other apps to its OAuth or API route. Both of those need a paid Pro account and a secret key, which a static site cannot keep. To add a direct source later, implement `AwardProvider` in `src/domain/types.ts`; a source that needs a key also needs a small server.

## Run it

Needs Node 22 or later and Google Chrome (for browser tests).

```sh
npm install
npm run dev
```

Checks: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, then `npm run test:e2e` (it tests the build in `dist`).

## Deploy to GitHub Pages

On GitHub's Free plan, Pages needs a **public** repository. The code and demo data are public. Your balances and imports are not in either: they stay in your browser.

1. On your personal GitHub account, create an empty public repository named `flight-points-explorer`.
2. In that repository, open Settings → Pages and set Source to **GitHub Actions**.
3. Use your personal identity for this folder, then push:

   ```sh
   git config user.name "YOUR_NAME"
   git config user.email "YOUR_ID+YOUR_USERNAME@users.noreply.github.com"
   git add .
   git commit -m "Points Explorer"
   git remote add origin https://github.com/YOUR_USERNAME/flight-points-explorer.git
   git push -u origin main
   ```

Every push to `main` runs the checks and then publishes to `https://YOUR_USERNAME.github.io/flight-points-explorer/`.

To roll back, run `git revert HEAD` and push.

### Check on your phone

- [ ] Install from Safari (Share → Add to Home Screen) or Chrome, and open it from the icon.
- [ ] Copy a prompt, switch to your assistant, and paste the reply back.
- [ ] Set a balance, close the app, reopen it: the balance is still there.
- [ ] Turn on airplane mode and reopen it: the app still loads.
- [ ] Push a small change and reopen it: the change appears.

## Privacy

- Points, miles and bonuses are in `localStorage`; imports are in `sessionStorage`. Settings → Clear everything removes both.
- Browser storage is shared by every site on the same `YOUR_USERNAME.github.io` address, so only publish code you trust there.
- The page's security policy stops it from sending data to other sites. The offline cache holds only the app's own files.

## Points math

Ratios, the 1,000-point minimum and the 1,000-point steps come from [Amex's article](https://www.americanexpress.com/en-us/credit-cards/credit-intel/transfer-amex-points-to-airline-partners/), checked 2026-12-26. They live in `src/points/amex-us-partners.json`; update `verifiedDate` when you recheck them.

- Results round up to the next step.
- The Delta and JetBlue excise tax fee is mentioned but not calculated, because the article gives no amount.
- The article gives no transfer maximums or per-program exceptions.
- Programs not on the list show no Amex price. The app never guesses indirect transfers.

## Not included

Live search, round trips, several airports at once, alerts, other banks' points, and automatic bonus updates.
