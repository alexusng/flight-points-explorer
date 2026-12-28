# Points Explorer

A personal, installable web app that shows what an award flight costs in US Amex Membership Rewards points. It is a static site: no server, accounts, trackers or paid services.

## How it gets flight data

The app does not search airlines itself. You bring the results:

1. Enter a trip. Type both dates in one box, such as `Jan 15 - Jan 20`, or one date for one way. **More options** narrows it to certain airlines, programs or nonstop flights, or widens the dates by up to 3 days.
2. Press **Copy and open Claude** or **Copy and open ChatGPT**, and paste the prompt. The assistant needs the [Seats.aero connector](https://seats.aero/mcp), switched on in that chat; without it the reply has no flights. **First time? Connect Seats.aero** has the setup links. No Seats.aero account is needed for departures in the next 60 days.
3. Copy the whole reply and press **Paste reply** in the app.

If the list looks short, use **Get more results** at the bottom, or start a new search and tick **Add to my current results**.

If only one airline covers your route, use **Try nearby hubs**. It asks for two separate tickets that meet at a hub, such as Chicago to Hong Kong and Hong Kong to Saigon, and shows trips with 3 to 24 hours between flights, how long they take and their total price. The round trip total can mix hub trips with regular flights.

Open a flight to add its cash price and save it to a trip. The app then says whether points are worth using, and compares saved flights side by side.

The assistant only fetches and copies. Filtering, sorting, removing repeats, matching airline and program names, deal verdicts, transfer checklists and all points math happen in the app's own code.

The assistant can still make mistakes, and Seats.aero data is cached. Check the seat with the airline before you transfer points.

To write a file by hand, follow [`public/example-awards.json`](public/example-awards.json). Assistants use a shorter row format, defined in `src/import/prompt.ts`. Both are checked in `src/import/parse.ts`. Use `null` for anything unknown.

### Why the app does not call Seats.aero directly

[Its docs](https://developers.seats.aero/reference/mcp-overview) say the MCP server is for AI apps and assistants, and send other apps to its OAuth or API route. Both of those need a paid Pro account and a secret key, which a static site cannot keep. A direct source that needs a key would also need a small server.

## Run it

Needs Node 22 or later and Google Chrome (for browser tests).

```sh
npm install
npm run dev
```

Checks: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, then `npm run test:e2e` (it tests the build in `dist`).

## Deploy to GitHub Pages

On GitHub's Free plan, Pages needs a **public** repository. The code is public. Your balances and imports are not in it: they stay in your browser.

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

- Points, miles, bonuses, your last search, saved trips, cash prices, checklists and imported results are in `localStorage`, and stay after you close the app. Settings → Clear everything removes them.
- Browser storage is shared by every site on the same `YOUR_USERNAME.github.io` address, so only publish code you trust there.
- The page's security policy stops it from sending data to other sites. The offline cache holds only the app's own files.

## Points math

A round trip is priced as two one-way awards. If both use the same program, they count as one transfer, so rounding and miles you already have are only applied once.

A trip through a hub is added up the same way, as separate awards. Suggested hubs are in `src/domain/hubs.ts`.

Fees in other currencies are turned into approximate US dollars for totals and for the Overall sort, with rates in `src/points/usd-rates.json`. They are the [European Central Bank's](https://frankfurter.dev) for the date in that file, except the fixed AED, QAR and SAR rates, and TWD and VND from [Exchange Rate API](https://www.exchangerate-api.com). Update them now and then.

Rates live in `src/points/amex-us-partners.json`, checked 2026-12-26 against [Amex's article](https://www.americanexpress.com/en-us/credit-cards/credit-intel/transfer-amex-points-to-airline-partners/), [Frequent Miler](https://frequentmiler.com/amex-transfer-partners/) and other guides. Amex's own transfer screen needs a login, so confirm there before you transfer. Update `verifiedDate` when you recheck.

- Iberia is set to 1:1. Amex's article says 1:0.8, but every other source checked says 1:1. British Airways then Iberia is a 1:1 fallback.
- Steps and minimums are 1,000 points, or 250 for JetBlue. Results round up to the next step.
- Delta and JetBlue transfers add Amex's fee of $0.0006 per point, up to $99.
- Finnair Plus is reached through British Airways, [at 1:1](https://www.finnair.com/us-en/finnair-plus/buy--transfer-or-exchange-avios/transfer-avios-between-loyalty-programmes).
- A deal is **good** at 1.3 times the lowest value you accept per point (1.5¢ unless you change it), **fair** at or above it, and **pay cash** below it.
- Alaska, American, Copa, Ethiopian, Etihad, Frontier, Japan Airlines, Saudia, Southwest, TAP, Turkish and United are reached through Marriott Bonvoy: [3:1, plus 5,000 miles per 60,000 points](https://www.marriott.com/loyalty/redeem/travel/points-to-miles.mi). United gets 10,000, American gets none.
- Virgin Australia is reached through Singapore KrisFlyer: [1.55:1, at least 5,000 miles](https://www.velocityfrequentflyer.com/partners-offers/airlines/singapore-airlines). Marriott also works, but takes more points.
- Amex Travel sells flights at 1¢ per point. The Business Platinum's 35% rebate is not included.
- Programs not on the list show no Amex price. No other indirect routes are assumed.

## Not included

Live search, several airports at once, alerts, other banks' points, and automatic bonus updates.
