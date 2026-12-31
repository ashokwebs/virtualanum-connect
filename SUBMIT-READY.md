# SUBMIT-READY — `evensonarisnord` (`HoustonHacks2026`)

## Checklist Before Submitting on Devpost
- [x] **Event Verified:** [evensonarisnord.devpost.com](https://evensonarisnord.devpost.com/) · Themes: `Communication`, `Databases` · Deadline: **Jan 1, 2027 @ 10:15 AM IST**
- [x] **Unit & DB Tests:** `npm test` (`20/20` PostgreSQL checks passing)
- [x] **Production Build:** `npm run build` (`0` TypeScript/Vite build errors)
- [x] **Live Deployment (Currently Private behind Vercel SSO):** https://virtualanum.vercel.app (also claimed: `https://ecolanum.vercel.app`, `https://virtualanum-connect.vercel.app` — Playwright QA passed with `0` console/page errors)
- [x] **Demo Video:** `artifacts/Virtualanum_Connect_Demo.mp4` (upload to YouTube/Vimeo or directly on Devpost)
- [ ] **Make Vercel & GitHub Public Right Before Submitting:**
  ```bash
  gh repo edit ashokwebs/virtualanum-connect --visibility public
  echo '{"ssoProtection":{"deploymentType":"all_except_custom_domains"}}' | vercel api /v9/projects/virtualanum-connect -X PATCH --input -
  ```
- [ ] **Submit on Devpost:** https://devpost.com/submit-to/27097-evensonarisnord/manage/submissions

---

## Devpost Form Fields (Copy-Paste)

### Project Name
```text
Virtualanum Connect
```

### Tagline
```text
Offline-first school & community communication powered by real in-browser PostgreSQL, EcoPay QR receipts, and a SHA-256 hash-chained audit ledger.
```

### Built With Tags
```text
postgresql, pglite, typescript, react, vite, indexeddb, qrcode, web-crypto
```

### Try It Out Links
- Live App: `https://virtualanum.vercel.app` (primary; `https://ecolanum.vercel.app` & `https://virtualanum-connect.vercel.app` also aliased)
- GitHub Repo: `https://github.com/ashokwebs/virtualanum-connect` *(make public first)*

### Story / Description
Use the full copy from [SUBMISSION.md](./SUBMISSION.md).
