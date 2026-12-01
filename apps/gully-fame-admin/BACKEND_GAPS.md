# Backend gaps for the admin panel

What the backend needs so that **everything in the app can be managed from the admin panel**.
Written from the admin panel's side, after reviewing the old `gullyfame-backend` code (30 Nov 2026).

All admin endpoints live under `/v1/api/admin/...` and answer with the usual envelope
`{ code, message, data }` (code `1` = success). The panel signs in with the httpOnly session cookie
plus the `X-GF-Admin: 1` header (see `lib/http.ts`).

Roles: **ADMIN** (platform admin) and **SPONSOR**. "Admin only" below means a sponsor token must get `403`.

---

## 1. Security: fix these first

These holes were in the old backend. Any new backend must not repeat them.

| # | Problem | Fix |
|---|---|---|
| S1 | `PUT admin/editProfile` saved the whole request body onto the admin record. A **sponsor could send `{ "role": "ADMIN" }` and become an admin**, or change `isActive` / `password`. | Accept only `name`. Ignore every other field. |
| S2 | `PATCH admin/resetPassword` and `PATCH admin/changePassword` accepted `subAdminId`. **Any panel token, including a sponsor's, could reset any admin's password.** | Always act on the signed-in account. Drop `subAdminId`. |
| S3 | `POST admin/register` only checked for "some panel token", so **sponsors could create admin accounts**. | Admin only. Validate email and password strength. |
| S4 | Content write routes only checked for a panel token, so **sponsors could edit app content**: `categories`, `banners`, `faqs`, `audio`, `filters`, `stickers`, `soundfx`, `termAndCondition`, `aboutUs`, `privacyPolicy`, `competitionRules`, `contactUs`, `DELETE reels/:id`, `POST public/logo`. | Admin only for every create / update / delete / activate. Sponsors still need `GET admin/categories` (to create a competition). |
| S5 | `GET admin/getDetails?adminId=<id>` returned **any** admin's record. | Return only the signed-in account. |

---

## 2. Error messages

The old `ResponseMiddleware` looked up `req.msg` in `util/messages.js`. When a handler put a readable
sentence in `req.msg` (for example "Enter a valid UPI ID"), it was not a known key, so the response had
**no `message` at all**. The panel then shows a generic "Request failed".

**Needed:** every `code != 1` response carries a human-readable `message`. The panel shows it as-is in a toast.

---

## 3. Platform settings: move business rules out of `.env`

Today these values can only be changed by editing the server `.env` and restarting. Admins need to
change them from a **Settings** page. Store them in the database. Keep the `.env` value as the default
when nothing is saved. Read them at request time, not into constants at startup.

### Endpoints

```
GET  admin/settings                                     admin only
PUT  admin/settings   { "values": { "<key>": value | null } }   admin only; null = back to default
GET  public/app-config                                  no auth; read by the mobile app
```

`GET admin/settings` response, used to draw the form:

```json
{
  "groups": [
    {
      "id": "withdrawals", "label": "Withdrawals", "description": "...",
      "fields": [
        { "key": "withdrawMinCoins", "type": "int", "label": "Minimum withdrawal",
          "help": "...", "unit": "coins", "min": 1, "max": 10000000,
          "value": 1000, "default": 1000, "overridden": false }
      ]
    }
  ],
  "updatedAt": "2026-11-30T10:00:00Z",
  "history": [ { "at": "...", "by": { "email": "..." }, "changes": { "withdrawMinCoins": { "from": 1000, "to": 500 } } } ]
}
```

Validate types and ranges. Answer `code 0` with a readable message for bad values. Also reject these combinations:
- minimum recharge greater than maximum recharge;
- minimum withdrawal greater than the monthly maximum;
- minimum app version newer than the latest app version.

Keep a short change history (who, when, from → to).

### Settings list

| Key | Type | Current `.env` / default | Where it is used | In `public/app-config` |
|---|---|---|---|---|
| `coinPurchaseEnabled` | bool | `COIN_PURCHASE_ENABLED` = false | wallet recharge | yes |
| `tippingEnabled` | bool | *(new)* true | tip a creator | yes |
| `withdrawalsEnabled` | bool | *(new)* true | new withdrawal requests | yes |
| `referralsEnabled` | bool | *(new)* true | entering a referral code | yes |
| `gamificationEnabled` | bool | `GAMIFICATION_ENABLED` = false | XP, levels, streaks, daily missions | yes |
| `coinsPerRupee` | int | `COINS_PER_RUPEE` = 10 | recharge | yes |
| `walletMinRecharge` | int (₹) | `WALLET_MIN_RECHARGE` = 1 | recharge | yes |
| `walletMaxRecharge` | int (₹) | `WALLET_MAX_RECHARGE` = 100000 | recharge | yes |
| `tipDailyLimit` | int (coins, 0 = none) | `TIP_DAILY_LIMIT` = 100 | tips | yes |
| `withdrawCoinValuePaise` | int | `WITHDRAW_COIN_VALUE_PAISE` = 10 | withdrawals | yes |
| `withdrawMinCoins` | int | `WITHDRAW_MIN_COINS` = 1000 | withdrawals | yes |
| `withdrawMonthlyMaxCoins` | int | `WITHDRAW_MONTHLY_MAX_COINS` = 100000 | withdrawals | yes |
| `withdrawMinAccountDays` | int | `WITHDRAW_MIN_ACCOUNT_DAYS` = 7 | withdrawals | yes |
| `referralReferrerCoins` | int | `REFERRAL_REFERRER_COINS` = 30 | referral reward | yes |
| `referralNewUserCoins` | int | `REFERRAL_NEW_USER_COINS` = 20 | referral reward | yes |
| `referralMonthlyLimit` | int (0 = none) | `REFERRAL_MONTHLY_LIMIT` = 5 | referral reward | no |
| `referralApplyDays` | int (0 = any time) | `REFERRAL_APPLY_DAYS` = 7 | entering a code | yes |
| `minAccountAgeHours` | int (0 = off) | `MIN_ACCOUNT_AGE_HOURS` = 72 | voting, tipping, referral rewards | no |
| `maintenanceMode` | bool | *(new)* false | see below | yes |
| `maintenanceMessage` | string ≤ 300 | *(new)* | maintenance screen | yes |
| `minAppVersion` | version, e.g. `1.2.0` | *(new)* empty | forced update in the app | yes |
| `latestAppVersion` | version | *(new)* empty | optional "update available" prompt | yes |
| `updateMessage` | string ≤ 300 | *(new)* | update prompt | yes |
| `androidStoreUrl` | https URL | *(new)* Play Store link | update prompt | yes |
| `iosStoreUrl` | https URL | *(new)* empty | update prompt | yes |

When a switch is off, the matching user action must fail with a readable message, for example
"Withdrawals are paused right now." Add a `WITHDRAWALS_PAUSED` blocker to
`GET user/withdrawals/summary` so the app can explain it.

### Maintenance mode

While `maintenanceMode` is on:
- every **user** API route answers **HTTP 503** with
  `{ "code": 6, "message": "<maintenanceMessage>", "data": { "maintenance": true, "message": "..." } }`;
- `admin/*`, `public/*` and the Razorpay webhook keep working.

The mobile app should read `public/app-config` at launch and on resume, then show a maintenance or
forced-update screen. That is mobile work, listed here so both sides agree on the contract.

---

## 4. Missing admin endpoints (pages the panel needs)

### 4.1 KYC review queue (admin only)

The panel can review one user's KYC (`GET/PUT admin/users/:id/kyc`, already there), but there is no
list of who is waiting.

```
GET admin/kyc?status=PENDING|APPROVED|REJECTED|all&q=<name/username/email/mobile>&page&limit
```

```json
{
  "items": [ { "id": "...", "userId": "...", "userName": "Asha K", "user": { "username": "...", "email": "..." },
               "docType": "aadhaar", "status": "PENDING", "reason": "", "submittedAt": "...",
               "reviewedAt": null, "reviewedBy": null, "frontImage": "<short-lived signed URL>" } ],
  "summary": { "PENDING": 12, "APPROVED": 340, "REJECTED": 9 },
  "pagination": { "total": 12, "page": 1, "limit": 20, "totalPages": 1 }
}
```

Sort pending entries oldest first, so the queue is fair.

### 4.2 Reels moderation (admin only)

Today the panel can only delete a reel when it has been reported. Admins need to browse and moderate all reels.

```
GET    admin/reels?q&author&competitionId&state=live|hidden|deleted|all&sort=recent|votes|likes&page&limit
PATCH  admin/reels/:reelId   { "visible": false, "reason": "..." }   hide from the app (reversible)
DELETE admin/reels/:reelId   { "reason": "..." }                     permanent (already exists)
```

Each item needs:
- `id`, `videoUrl`, `thumbnailUrl`, `caption`, `author`, `authorName`;
- `competition { id, title, status }`;
- `stats { votes, likes, comments, shares, saves, tips }`;
- `state` (`live` / `hidden` / `deleted`), `openReports` (count), `createdAt`.

Also return `summary { live, hidden, deleted }`. "Hidden" = `isActive: false`, which the feed already filters out.

### 4.3 Admin team (admin only)

```
GET   admin/admins                                   list platform admins
POST  admin/admins   { email, password, name }       create (password: 8+ chars, a letter and a number)
PATCH admin/admins/:id { isActive?, name? }          activate / deactivate
```

Rules:
- An admin cannot deactivate their own account.
- The last active admin cannot be deactivated.
- Deactivating an admin ends their sessions.

Item shape: `{ id, email, name, role, isActive, lastLogin, createdAt }`.

### 4.4 My account (admins and sponsors)

```
GET admin/me                                         { id, email, name, role, isActive, lastLogin, createdAt, sponsorCode }
PUT admin/me            { name }
PUT admin/me/password   { currentPassword, newPassword }
```

Add a `name` field to the Admin model, and include `name` in `GET admin/session`. The sidebar and
dashboard greeting already show it when present.

### 4.5 Dashboard

The "Needs attention" list currently makes four list calls with `limit=1` just to read totals. One call would be better:

```
GET admin/dashboard/attention
→ { kycPending, withdrawalsPending, withdrawalsApproved, reelReports, userReports, competitionsPending }
```

For a trend chart on the dashboard:

```
GET admin/dashboard/trends?days=14     (7–90, days in Asia/Kolkata)
→ { days, series: [ { date: "2026-11-30", users, reels, tips } ], totals: { users, reels, tips } }
```

---

## 5. Contracts the current panel already relies on

Keep these working, or tell the panel team before changing them.

| Panel feature | Endpoint | Panel expects |
|---|---|---|
| Needs attention: withdrawals | `GET admin/withdrawals?status=PENDING&limit=1` | `data.summary.pending`, `data.summary.approved` |
| Needs attention: reel reports | `GET admin/reports?status=open&limit=1` | `data.pagination.total` (or `data.items` / `data.reports`) |
| Needs attention: user reports | `GET admin/user-reports?status=open&limit=1` | `data.total` or `data.pagination.total` |
| Needs attention: competitions to approve | `GET admin/competitions?status=CREATED&limit=1` | `data.total` |
| Dashboard numbers | `GET admin/dashboard/quick-stats` | `totalUsers, activeCompetitions, totalCompetitions, activeSponsors, tipsGiven, totalReels` |
| Dashboard lists | `GET admin/dashboard/recent-activity` | `newUsers[], latestCompetitions[], totalCompleted` |
| Session / role | `GET admin/session` | `data.admin { email, role: "ADMIN" \| "SPONSOR", name? }` |

A sponsor's new competition is created with status `CREATED`, and the panel labels that "Awaiting approval".

---

## 6. Other app features with no admin control yet

Lower priority. Each would need an endpoint and a panel page.

- **Comments:** list and remove any comment. Today a comment can only be removed when it is reported.
- **Chat:** no admin view, apart from reported chats.
- **Coin packages:** if purchases come back, the packages and prices shown in the app.
- **Daily missions:** mission definitions and rewards, while gamification is on.
- **Manual wallet adjustment:** credit or debit a user's coins with a reason, recorded as a transaction (for refunds and corrections).
- **Audit log:** who did what in the panel (approvals, payouts, bans, settings changes).
- **Export:** CSV of users, withdrawals and transactions for accounting.
