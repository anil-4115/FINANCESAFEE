# Deploy FinanceSafe: Render + Vercel + MongoDB Atlas

The browser loads the site from **Vercel** and sends requests to **the same Vercel domain**. Vercel forwards `/api/*` to **Render**, which runs Express and connects to **MongoDB Atlas**. This keeps cookies first-party on the domain where you sign in and keeps the database credential out of the browser.

```text
Browser → Vercel (HTML / CSS / JavaScript)
        → /api/* → Render (Express) → MongoDB Atlas (persistent data)
```

## 1. Prepare Atlas

- Use an Atlas cluster you already own, or choose the **Free** cluster option for this classroom demo. You do not need a separate cluster if the existing one is suitable. This app uses a separate database called `financesafee`.
- Create a **database user** for this app with the `readWrite` role limited to the `financesafee` database. An Atlas account login and an Atlas database user are different.
- Open **Connect → Drivers → Node.js** and use that connection string. Replace its password placeholder privately. If a password includes reserved URI characters, use a URL-encoded password.
- Keep the **complete** URI only in the Render secret field (and your local ignored `.env`, if needed). Do not paste it into chat, GitHub, HTML, Vercel or screenshots. If one has already been exposed, rotate the database user's password first.
- For access, add the Render service's regional **outbound IP ranges** to Atlas **Network Access → IP Access List**. If you also run the app locally, add your own current IP separately as needed. Do not open the database to all IP addresses just to complete a demo.

[Atlas driver setup](https://www.mongodb.com/docs/atlas/driver-connection/) · [Render outbound IP ranges](https://render.com/docs/outbound-ip-addresses)

## 2. Deploy Express on Render

1. In Render use **New → Blueprint**, then select the existing `anil-4115/FINANCESAFEE` GitHub repo on `main`. The Blueprint reads the checked-in `render.yaml`.
2. Verify the service says **Free** before creating it. In the secret prompt enter `MONGODB_URI`. Render provides `PORT`; do not set a fixed production port.
3. Open the service’s **Connect** menu and use the outbound ranges shown there in the Atlas access list. If the first deploy started before Atlas allowed those ranges, redeploy after adding them. If you create a Web Service manually instead of a Blueprint, use the values below.
4. Copy the actual `https://….onrender.com` URL assigned by Render. Open that URL with `/api/health` appended. Wait for a **200** and `{"status":"ok"}` before creating the Vercel deployment. This app starts listening only after Atlas is connected and the indexes exist.

| Render setting | Value |
| --- | --- |
| Build command | `npm ci --omit=dev` |
| Start command | `npm start` |
| Health check path | `/api/health` |
| Runtime | Node 24 |
| `NODE_ENV` | `production` |
| `DB_NAME` | `financesafee` |
| `TRUST_ONE_PROXY` | `true` (for the Render web service ingress) |
| `MONGODB_URI` | Your private Atlas driver URI |

[Render Blueprints](https://render.com/docs/infrastructure-as-code) · [Render free service limitations](https://render.com/docs/free). A free service can go idle; open the health URL before your demo so you can see that it has started.

## 3. Deploy the frontend on Vercel

1. Import the **existing** `anil-4115/FINANCESAFEE` GitHub repo in Vercel. Keep the project root at the repo root, not `public/`.
2. Add **`RENDER_API_ORIGIN`** as an environment variable for Production. Its value is the actual public HTTPS Render service URL, with **no** `/api` suffix and no password. Add it to Preview too only if you intend previews to use that same backend; otherwise use a separate test service for previews.
3. Deploy. The root `vercel.ts` reads that origin and names `public` as the static output directory. It rewrites `/api/*` to Render without redirecting the user's browser there. There is **no Atlas URI on Vercel**. If you change the origin, redeploy Vercel to rebuild the rewrite.
4. Open `<your-vercel-url>/api/health`. Then open the Vercel homepage, register a throwaway test account, scan the sample, add an expense, sign out and sign back in to verify the expense persisted. Signing into Render’s direct URL does not carry over the browser cookie to Vercel; use the Vercel URL for the demo.

[Vercel rewrites](https://vercel.com/docs/routing/rewrites) · [Vercel programmatic configuration](https://vercel.com/docs/project-configuration/vercel-ts)

## Troubleshooting

| What you see | Check first |
| --- | --- |
| Render never becomes healthy | Confirm `MONGODB_URI`, the database user role/password, and Atlas network access for the Render outbound ranges. |
| Render works but the Vercel build stops | Set the exact Render service root under `RENDER_API_ORIGIN` in the environment you are deploying and redeploy. |
| Vercel homepage works but `/api/health` fails | Test Render health directly, then confirm the Vercel rewrite has the correct URL. |
| Sign-in works on Render, not Vercel | Test from Vercel with browser cookies enabled. Don't switch domains mid-test. Inspect whether the auth response sets the session cookie without a Domain attribute. |
| Data appears empty after a new deploy | Confirm `DB_NAME` and that Render still targets the same Atlas cluster. A fresh database won't contain records from your computer or the old FinanceSafe. |
