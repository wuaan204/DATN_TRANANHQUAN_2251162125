# Session Progress Log

## Current State

**Last Updated:** 2026-12-03
**Active Feature:** feat-025 - Phase 5B.2: Full-Width Schedule Tabs & Quicksand Rounded Font
**Workspace:** `my-app/` (Zalo Mini App) + `backend/` (NestJS API)

## Status

### What's Done

**Earlier phases (summary)**

- **Phase 1:** NestJS + Prisma + Neon scaffold, 4 models, `/api/health`, idempotent seed.
- **Phase 2:** Full REST API (clients, sessions, InBody, interactions, dashboard), 50/50 API checks.
- **Phase 3A:** Frontend fully connected to the API (`api.js`, AppContext rewrite, normalization, loading/error states, inline errors).
- **Phase 3B/3C:** Complete-session progress fix, zero-based `progressText`, sibling session sync, native goal/package pills, status sorting, full remaining MVP CRUD workflows.
- **Phase 4A (backend):** 2-role JWT auth (`/api/auth/login`, `/api/auth/me`), `JwtAuthGuard`/`RolesGuard`, PT-only admin APIs, masked availability, JWT-scoped client portal, reschedule request workflow with interactive transaction, `pendingRescheduleCount`, auto-provisioned client accounts.

**Phase 4B (earlier session) — Frontend auth, client portal, PT approval UI**

- [x] **`my-app/src/services/api.js`**
  - Token helpers `getAuthToken` / `setAuthToken` / `clearAuthToken` under `localStorage` key `pt_crm_token`.
  - `apiRequest` now attaches `Authorization: Bearer <token>`; a `401` on any non-login route clears the token and dispatches `pt-auth-expired` so the app returns to Login cleanly.
  - New helpers: `loginApi`, `fetchMeApi`, `fetchClientPortalProfileApi`, `fetchClientPortalSessionsApi`, `fetchClientPortalInBodyApi`, `fetchRescheduleRequestsApi`, `createRescheduleRequestApi`, `approveRescheduleRequestApi`, `rejectRescheduleRequestApi`.
- [x] **`AppContext.jsx` — role-based state isolation**
  - New states: `currentUser`, `isAuthChecking`, `rescheduleRequests`, `clientPortalProfile`, `clientPortalSessions`, `clientPortalInBody` (+ `authVersionRef` to ignore late responses from a previous login).
  - Bootstrap effect verifies a saved token via `GET /auth/me`; a `pt-auth-expired` listener performs a full in-memory reset.
  - `login()` saves the token, sets `currentUser`, then loads only that role's data.
  - `logout()` clears the token and resets **all** states (clients, sessions, inBody, dashboard, requests, portal data, selections, `apiError`).
  - `refreshAllData(userObj)` branches strictly: PT → `/clients`, `/sessions`, `/inbody`, `/dashboard`, `/reschedule-requests` (+ availability cache); CLIENT → only `/client-portal/profile`, `/client-portal/sessions`, `/client-portal/inbody`, `/reschedule-requests`.
  - Exposed `createRescheduleRequest`, `approveRescheduleRequest`, `rejectRescheduleRequest`.
  - `normalizeSession` now derives `date` from `dateLabel` first, so a PT-approved reschedule no longer stays in the old day group.
- [x] **Login screen (`pages/login.jsx`)**
  - Light Mode centered card, title “PT Manager CRM”, subtitle, phone + password, inline error banner, “Đăng nhập”.
  - Demo quick-fill pills: PT `0900000000 / 123456` and the first seeded client `0901 234 567 / 123456`.
  - Rendered automatically whenever `!currentUser` after `isAuthChecking` finishes; invalid/expired saved tokens auto-clear and show Login.
- [x] **Client portal (`pages/client/*`, shell in `layout.jsx`)**
  - Dedicated 3-tab namespace `/client/sessions`, `/client/inbody`, `/client/profile`; left sidebar on PC (`>= 768px`), fixed bottom bar on mobile, safe-area sticky headers, single scroll per page, 100% Light Mode.
  - **Lịch tập:** sessions sorted upcoming-first/completed-last; “Xin đổi lịch” opens an inline panel (Hôm nay / Ngày mai / date picker → 7 slots from `/sessions/availability` with green “Ca trống” vs gray “Đã có lịch”, optional reason → submit). “Yêu cầu đổi lịch của tôi” lists PENDING (amber), APPROVED (emerald), REJECTED (red) with `ptNote`.
  - **InBody:** read-only latest 4 metrics + delta badges vs the previous measurement + full history; empty state; no edit/delete.
  - **Hồ sơ:** name/phone/goal/status, package progress bar (`packageUsed/packageTotal`), remaining sessions, real `<a href="https://zalo.me/0900000000">` PT contact, “Đăng xuất”.
- [x] **PT interface updates**
  - “Đăng xuất” in the PC sidebar footer and the Mobile Dashboard header.
  - Dashboard amber banner “Có X yêu cầu đổi lịch mới từ học viên” with a button to `/workouts` when `pendingRescheduleCount > 0`.
  - `/workouts` pending panel: client name/phone, current slot → requested slot, reason, “Duyệt đổi lịch” (409 conflicts shown inline) and “Từ chối” (inline `ptNote` + confirm). Approving refreshes sessions, requests, dashboard and the slot matrix.
  - `ClientAddView` now shows the default-password notice below the phone input.
- [x] **Routing fix:** client-portal detection uses `/client` or `/client/...`, so PT child routes `/client-add` and `/client-detail` are no longer redirected to Dashboard by the PT shell.

**Phase 4C (previous session) — Simulated 1-way Zalo OA outbound message flow**

- [x] **Backend `POST /api/client-portal/zalo-message`**
  - New DTO `send-zalo-message.dto.ts` validates `messageText` with `@IsString()` + `@IsNotEmpty()`.
  - Controller keeps `JwtAuthGuard` + `RolesGuard` + `@Roles('CLIENT')`; `clientId` is read only from `req.user.clientId` (never from the body).
  - Service runs one `prisma.$transaction`: update `Client` (`hasUnreadZalo: true`, `lastZaloMessage`, `lastZaloTime: "Vừa xong"`, `lastInteractionAt`) and create an `InteractionLog` with content `"[Zalo OA - Học viên nhắn]: " + messageText` and `nextAction: "Phản hồi tin nhắn Zalo của học viên"`.
  - Returns `{ success: true, message: "Đã gửi tin nhắn tới hệ thống CRM của PT" }`.
  - `GET /api/client-portal/profile` now also selects `hasUnreadZalo`, `lastZaloMessage`, `lastZaloTime`.
- [x] **API + Context**
  - `api.js`: `sendClientZaloMessageApi(messageText)` → `POST /client-portal/zalo-message`.
  - `AppContext`: `sendClientZaloMessage(messageText)` calls the API then `refreshAllData(currentUser)`; exposed to screens.
- [x] **Client UI**
  - Shared `components/client/zalo-message-panel.jsx` (native HTML + Tailwind, no `zmp-ui` Modal/Card/Badge): full-screen `bg-black/40` overlay, white rounded header “Nhắn tin tới Zalo OA Phòng Gym” + “Đóng”, thesis scope notice box, latest-message card with amber “Đang chờ PT tiếp nhận” / emerald “PT đã tiếp nhận”, 3 quick sample pills, textarea, “Gửi tới PT” (disabled when empty/submitting), inline emerald success banner, panel stays open after send.
  - Tab 3 (`client/profile.jsx`): old hard-coded `zalo.me` anchor replaced by full-width primary “Nhắn tin cho PT (Zalo OA)”.
  - Tab 1 (`client/sessions.jsx`): compact secondary “Nhắn tin cho PT” in the sticky header action bar. Both tabs open the same panel.

**Phase 4D (this session) — 5-button Client bottom bar + new Tổng quan tab**

- [x] **New client Tổng quan screen (`pages/client/home.jsx`)**
  - Sticky welcome header “Tổng quan” + “Xin chào, {name}”.
  - Package progress card with `packageUsed/packageTotal`, blue progress bar, remaining sessions and used percentage.
  - “Buổi tập kế tiếp” card that filters `Sắp tới` / `Cần nhắc lịch`, sorts by `dateLabel` (Hôm nay → Ngày mai → DD/MM/YYYY) then time, and shows an empty state.
  - “Tin nhắn Zalo OA” card with the latest message, `lastZaloTime`, amber/emerald delivery pill, and a “Nhắn tin cho PT” shortcut.
- [x] **`ClientPortalShell` navigation redesign (`components/layout.jsx`)**
  - `CLIENT_TABS` now has 4 tabs: Tổng quan `/client/home`, Lịch tập, InBody, Hồ sơ; `/client` and unknown paths redirect to `/client/home`.
  - Mobile bottom bar: `fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 overflow-visible md:hidden pb-[env(safe-area-inset-bottom)]`, inner `grid grid-cols-5 items-end h-16`.
  - Exact centre slot is a raised `-mt-5 w-14 h-14 rounded-full bg-blue-600 text-white shadow-lg ring-4 ring-white ... active:scale-95` button with a white inline SVG chat bubble and the blue “Nhắn tin” label under it. It opens the Zalo OA overlay from every client tab.
  - Desktop sidebar keeps the 4 links, adds a prominent blue “Nhắn tin cho PT” button with the same inline SVG chat icon, and keeps “Đăng xuất”.
  - The overlay is now mounted once in `ClientPortalShell`; Tab 1 and Tab 3 receive an `onOpenZaloMessage` prop instead of owning duplicate panel state.
- [x] **Scroll padding**
  - All four client scroll containers use `pb-24 md:pb-6`; measured `96px` bottom padding at a 390px viewport so the raised button never covers content.

**Phase 5A — Backend: PT Working Schedule (T2–CN) & Blocked Slots Engine**

- [x] **Prisma models**
  - `WorkSchedule` (7 rows, `dayOfWeek @unique`, `dayLabel`, `isWorking`, `activeSlots String[]`, `updatedAt`).
  - `BlockedSlot` (`normalizedDate` in `DD/MM/YYYY`, `time` = `ALL` or a standard slot, `reason`, `createdAt`) with `@@unique([normalizedDate, time])`.
  - `prisma db push` applied both tables to the live Neon database.
- [x] **Vietnam UTC+7 date resolver (`backend/src/sessions/date-utils.ts`)**
  - `resolveDateLabel()` turns `Hôm nay` / `Ngày mai` / `DD/MM/YYYY` into `{ normalizedDate, dayOfWeek, dayLabel }`, using a fixed +7 offset (Vietnam has no DST), real-date validation, and `Date.UTC` for the weekday.
  - `getSameDayLabels()` returns the exact date plus `Hôm nay` / `Ngày mai` when they point to the same calendar day, so a block on `03/12/2026` also blocks `Ngày mai` when tomorrow is that date.
- [x] **Work Schedule module (`/api/work-schedule`, Controller → Service → PrismaService)**
  - `GET` (PT + CLIENT): auto-creates the 7 defaults when missing, returns `{ schedules, blockedSlots }`; schedules are sorted T2 → T7 → CN and blocks by `createdAt desc`.
  - `PUT` (PT): requires exactly 7 unique days, validates every `activeSlots` entry against `STANDARD_TIME_SLOTS`, updates all rows in one `prisma.$transaction(...)`.
  - `POST /blocked-slots` (PT): resolves the Vietnam date, rejects duplicates with the exact `409 Ngày hoặc khung giờ này đã được chặn trước đó` message, and stores `ALL` or a standard slot.
  - `DELETE /blocked-slots/:id` (PT): reopens a blocked day/slot; missing IDs return 404.
- [x] **Shared Availability Engine (`backend/src/sessions/slot-availability.ts`)**
  - One helper evaluates all 7 standard slots with the required priority: PT day off → outside `activeSlots` → PT blocked slot (reason + `blockedSlotId`) → booked session (`Đã có lịch` / real PT-side name + `sessionId`) → available.
  - Returns `normalizedDate`, `dayOfWeek`, `unavailableReason`, `blockedSlotId`, `bookedBy`, `sessionId` alongside the existing fields.
- [x] **Enforcement**
  - `SessionsService.getSlotAvailability()` (renamed from `getAvailability`, route unchanged) uses the engine.
  - `SessionsService.create()`, `SessionsService.reschedule()`, `RescheduleRequestsService.create()` and the PT approval re-check now call `assertSlotBookable()`; disabled days, outside-hours slots and blocked slots return 409 with the exact Vietnamese reason.
  - Existing JWT + `RolesGuard` protections are unchanged: GET work-schedule is PT/CLIENT, every write route is PT-only.
- [x] **Seed**
  - `seedWorkSchedules()` in `src/common/seed-data.ts` upserts all 7 rows (T2–T7 working with all 7 slots, CN disabled with `[]`); `prisma/seed.ts` calls it.
  - Runtime idempotency check: ran the helper twice, still exactly 7 rows and client/session/request counts unchanged.

**Phase 5B (this session) — PT Working Schedule UI & Real Calendar Synchronization**

- [x] **Real calendar helper (`my-app/src/utils/dateHelper.js`)**
  - `parseYMDToLocalDate()` splits `YYYY-MM-DD` and builds `new Date(y, m - 1, d)` in local time, avoiding the UTC-offset bug of `new Date("YYYY-MM-DD")`.
  - `formatDateToDDMMYYYY()`, `formatDateToYYYYMMDD()`, `getVietnameseDayName()`, `formatDateToDateLabel()`.
  - `getNext7DaysCalendar()` returns 7 real days with `dateLabel`, `ddmm`, `fullDate`, `dayName`, `shortTitle`, matching the backend contract (`Hôm nay`, `Ngày mai`, then `DD/MM/YYYY`).
  - `resolveDisplayDayInfo()` renders headers such as `Hôm nay (T5, 03/12/2026)` or `T5, 10/12/2026`.
- [x] **API + Context**
  - `api.js`: `fetchWorkScheduleApi`, `updateWorkScheduleApi`, `createBlockedSlotApi`, `deleteBlockedSlotApi`.
  - `AppContext`: `workSchedules` + `blockedSlots` state, fetched inside `refreshAllData()` for both PT and CLIENT, cleared on logout.
  - Exposed `saveWorkSchedules(schedules)`, `addBlockedSlot(payload)`, `removeBlockedSlot(id)`; each refreshes work-schedule data and the today/tomorrow slot cache after success.
- [x] **PT `workouts.jsx` — Lịch tập**
  - Segmented `Lịch tập | Lịch làm việc` tab bar with `role=tablist`, `aria-selected`, roving tabIndex and ArrowLeft/ArrowRight support.
  - Real 7-day calendar strip + native `Chọn ngày khác` date input; header `Lịch ngày Hôm nay (T5, 03/12/2026)`.
  - Live `GET /sessions/availability` on every date change.
  - Slot cards: green free slots with `+ Xếp lịch` and `Chặn giờ`; blue booked slots with client name; rose blocked slots with reason + `Mở lại`; grey day-off/outside-hours slots with the exact backend reason.
  - Top `Chặn giờ` action beside `+ Tạo buổi tập mới` with an inline form for `ALL` or one standard slot on any date.
- [x] **PT `Lịch làm việc` tab (`components/work-schedule-panel.jsx`)**
  - Header + subtitle explaining synchronization with student booking screens.
  - `Mở T2 - T6 (Tất cả 7 ca)` preset.
  - 7 day rows (T2..CN) with native ON/OFF toggle, 7 slot pills per working day, `Không làm việc (Nghỉ)` state and `Sao chép sang tất cả ngày làm việc`.
  - Blocked-day form (date, `Cả ngày (Nghỉ)` / specific slot, reason) and blocked list with real weekday formatting + `Xóa`.
  - Save bar with amber `Có thay đổi chưa lưu` / emerald `Đã lưu` and `Lưu thay đổi` calling `PUT /api/work-schedule`.
  - Both tab panels stay mounted, so switching tabs does not discard unsaved schedule edits.
- [x] **Client portal `Xin đổi lịch`**
  - Same real 7-day calendar strip + `Chọn ngày khác` input; selected header includes the real weekday.
  - Live availability fetch on date change.
  - Whole-day-off banner `PT không làm việc vào ngày này. Vui lòng chọn ngày khác.` when all 7 slots are `PT nghỉ ngày này`.
  - Unavailable pills show safe reasons only: `Ngoài giờ làm việc`, `PT đã chặn giờ`, `Đã có lịch`; client names are never exposed.
- [x] **PT reschedule + add-session forms**
  - `RescheduleWorkoutPanel` and `WorkoutAddView` also use the real calendar strip and live availability, so PT schedules cannot drift from the client view.

**Phase 5B.1 — Full-Width Schedule Tabs & Unified Filter Pills**

- [x] **`workouts.jsx` — Lịch tập / Lịch làm việc tabs**
  - Outer wrapper is now `w-full grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200`.
  - Both tabs are `w-full py-2 px-3 rounded-lg text-sm whitespace-nowrap flex items-center justify-center text-center transition-colors`.
  - Inactive: `bg-transparent text-slate-600 font-medium hover:text-slate-900`; active: `bg-white text-blue-700 font-semibold shadow-sm border border-slate-200/80`.
  - Verified at a 390px iframe: the tablist filled its full available header content width and each tab took exactly half.
- [x] **Unified filter pills — PT sessions, clients, InBody**
  - `workouts.jsx` session filters (`Tất cả`, `Hôm nay`, `Cần nhắc lịch`, `Đã hoàn thành`).
  - `clients.jsx` CRM priority filters (`Tất cả`, `Chờ phản hồi Zalo`, `Vắng mặt >= 7 ngày`, `Sắp hết gói`, `Đang tập`).
  - `progress.jsx` client selector pills for InBody.
  - Inactive pills use `bg-slate-100 text-slate-600 border-slate-200 font-medium hover:bg-slate-200/70`; active pills use `bg-blue-600 text-white border-blue-600 font-semibold shadow-sm`.
  - Count badges are dedicated `<span>` chips: inactive `bg-white text-slate-700 border border-slate-200/90`, active `bg-white text-blue-700`; counts now always sit on a crisp contrasting background.
  - All filter rows use `flex items-center gap-2 overflow-x-auto w-full pb-1` with hidden scrollbars, so pills never squish or wrap on iPhone.
- [x] **Audit result**
  - `dashboard.jsx` and the Client Portal pages do not contain a count/filter pill bar; their navigation, date strip and status badges were intentionally left unchanged. No `zmp-ui` Badge/Tag/Card/Modal/Select/Icon was introduced.

**Phase 5B.2 (this session) — Capsule-Safe Full-Width Tabs & Quicksand Rounded Font**

- [x] **`workouts.jsx` — sticky header split into two rows**
  - Row 1 (Back button + `Lịch & Buổi tập` title) keeps `pl-4 pr-24 md:pl-8 md:pr-24`, so only the title row avoids Zalo’s top-right capsule.
  - Row 2 wraps the tab bar in `w-full px-4 md:px-8 pt-3 pb-2.5` with no capsule padding.
  - Tablist: `w-full grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200`.
  - Tabs: `w-full py-2 px-3 rounded-lg text-sm whitespace-nowrap flex items-center justify-center text-center`.
  - `#workouts-panel-schedule` and `#workouts-panel-working` now use `px-4 md:px-8`, so tab edges align exactly with the cards below (16px on iPhone, 32px on desktop).
- [x] **Quicksand font**
  - `index.html`: Google Fonts `preconnect` + `Quicksand:wght@500;600;700&display=swap`.
  - `tailwind.config.js`: default `sans` stack is `Quicksand, SF Pro Rounded, Nunito, ui-rounded, system-ui, sans-serif`.
  - `src/css/app.scss`: body/form controls use the same stack, `font-weight: 500`, `-webkit-font-smoothing: antialiased`, `-moz-osx-font-smoothing: grayscale`, and `font-variant-numeric: tabular-nums`.
- [x] **Mobile text-wrap audit**
  - Added `whitespace-nowrap` to short tabs, date pills, status badges, preset pills, slot pills and count badges across PT and Client pages.
  - Touched `workouts.jsx`, `clients.jsx`, `progress.jsx`, `dashboard.jsx`, `components/work-schedule-panel.jsx`, and `pages/client/{home,inbody,profile,sessions}.jsx`.

### What's In Progress

- [ ] None. Phase 5B.2 is implemented and verified (build + computed font/width checks at 375px, 390px and 440px).

### What's Next

1. Port the same live-calendar / `unavailableReason` rendering into `pages/clients.jsx` quick reschedule, which still reads the older `getSlotAvailability` cache.
2. Optional: filter past `BlockedSlot` rows from the GET response, or add a soft “history” flag.
3. Persist `sessionDate` when PT approves a reschedule (frontend grouping is correct via `dateLabel`, but the backend `sessionDate` stays old — see Risks).
4. Backfill `User` accounts for clients created before Phase 4A (only seed clients + clients created via `POST /api/clients` can log in).
5. Optional: allow clients to change their password after the default `123456`.
6. Optional: extract the repeated filter-pill / nowrap classes into shared components if more bars are added.
7. Optional: bundle the Quicksand font locally if Google Fonts is unavailable in the demo network.
8. Optional: code-split the >500 kB bundle, persist workout-session notes, extend InBody metrics, add Jest/Supertest + component tests.

## Blockers / Risks

- [ ] Quicksand is loaded from Google Fonts; if the demo network blocks it, the app falls back to `SF Pro Rounded`, `Nunito`, `ui-rounded`, then `system-ui`. A local font file would remove this dependency.
- [ ] `pages/clients.jsx` still uses the older `getSlotAvailability` cache for its quick-reschedule panel; custom dates beyond today/tomorrow can miss `unavailableReason` / `blockedSlotId` until Phase 5C or a follow-up.
- [ ] The `Lịch làm việc` save bar is static (not sticky) to avoid covering the blocked-slot form; PT may need to scroll to the bottom before saving.
- [ ] `BlockedSlot` dates are `DD/MM/YYYY` strings by design; any future SQL date-range query must convert them or add a real `DateTime` column.
- [ ] `WorkSchedule` is global (one PT). If the thesis later supports multiple PTs, both `WorkSchedule` and `BlockedSlot` need a `ptId` foreign key.
- [ ] The Zalo OA flow is explicitly simulated: no real Zalo OA business account or webhook is registered, so the student message is written straight to the CRM tables. This must be stated as a scope limitation during the defense.
- [ ] `sessionDate` in PostgreSQL is unchanged after `/reschedule-requests/:id/approve`; the UI now groups/displayes by `dateLabel`, but any future feature that relies on `sessionDate` must handle this.
- [ ] Tokens are stored in `localStorage` (thesis scope); Zalo `nativeStorage` would be preferable for production.
- [ ] Demo credentials and the demo `JWT_SECRET` must be replaced before real deployment.
- [ ] Existing non-seed clients (3 leftover test clients in the live DB) have no login account.
- [ ] Archived clients cannot log in, but a token issued before archiving stays valid for up to 7 days.
- [ ] The API base URL in `my-app/.env` currently points at a Cloudflare tunnel (`VITE_API_URL`); the local backend must be reachable through that URL for browser demos.
- [ ] No automated frontend tests — verification is manual browser E2E.

## Decisions Made

- **The Zalo capsule clearance (`pr-24`) now lives only on the title row**, so the tab bar and cards can share symmetric 16px mobile gutters.
- **The tab row has its own `px-4 md:px-8` wrapper**, and the content panels use the same padding; this is what guarantees left/right alignment from 375px to 440px.
- **Quicksand is loaded globally with `display=swap` and rounded fallbacks**, so text remains readable if the Google Fonts request is slow or blocked.
- **Body copy uses weight 500 with antialiasing**, while headings/buttons keep their explicit Tailwind weights; tabular numerals keep times, package counts and InBody values aligned.
- **Short pills and badges use `whitespace-nowrap`**, preventing Quicksand’s slightly wider glyphs from wrapping labels onto two lines.
- **One filter-pill visual contract** (slate inactive, blue active, white count badge) is applied to every real filter bar, so PT can scan counts even on a small iPhone screen.
- **Counts always render in a dedicated badge `<span>`**, never as plain `(X)` text, so the number has its own contrasting surface in both states.
- **The schedule tab bar uses the same full-width 2-column grid at every breakpoint**; no `md:inline-flex md:w-auto` override is needed and mobile behavior stays predictable.
- **Local-time calendar math** uses explicit `new Date(y, m - 1, d)` construction, never `new Date("YYYY-MM-DD")`, because the ISO string form is parsed as UTC and can shift the displayed day.
- **Relative labels are resolved on the client too**, so `getNext7DaysCalendar()` always starts from the real device clock and produces the same `Hôm nay` / `Ngày mai` / `DD/MM/YYYY` contract as the backend.
- **Live availability is fetched on every selected date change** in the PT matrix, PT reschedule panel, PT add form and Client request panel, instead of relying only on the two-day cache.
- **Both PT tab panels stay mounted**; `hidden` only changes visibility, preserving unsaved working-schedule edits when PT switches tabs.
- **Client-facing blocked reasons are generic** (`PT đã chặn giờ`) while PT sees the real reason; this prevents leaking private notes and never exposes another client's name.
- **All new controls are native HTML + Tailwind** (buttons, date inputs, select, toggles with `aria-pressed`); no zmp-ui Switch/Modal/Select/Card/Badge/Icon was added.
- **Vietnam time is a fixed UTC+7 offset** (no DST since 1975), so date math is deterministic and does not depend on the server timezone.
- **One normalized string (`DD/MM/YYYY`) is the source of truth** for blocking and matching; `Hôm nay` / `Ngày mai` are resolved at request time, never stored.
- **One shared Availability Engine** (`buildSlotAvailability` / `assertSlotBookable`) is used by the GET endpoint, PT create/reschedule, Client request creation and PT approval. This keeps the priority order identical everywhere and avoids service-to-service coupling.
- **Priority is evaluated exactly as specified:** day off → outside active hours → blocked slot → booked session → available.
- **`@@unique([normalizedDate, time])`** backs the duplicate check so two concurrent block requests cannot create duplicates.
- **GET auto-initializes missing schedule rows** (`createMany({ skipDuplicates: true })`) while the seed also upserts them, making both a fresh DB and an existing DB safe.
- **Work schedule is global** because the MVP has exactly one PT; this keeps the thesis schema simple and explainable.
- **Role-branched refresh instead of endpoint filtering on the client:** a CLIENT session never calls `/clients` or `/dashboard`, which is the core data-isolation story for the defense.
- **Single `RootShell`** decides between `isAuthChecking` → Login → ClientPortalShell → AppShell; the router never mounts PT pages for a client.
- **`authVersionRef`** discards in-flight responses from a previous login, preventing leakage when switching roles quickly during the demo.
- **A 401 event** in `api.js` keeps logout logic in one place (AppContext) while keeping the service layer framework-free.
- **Client portal uses only native HTML + Tailwind** (no zmp-ui Select/Modal/Card/Badge); all buttons/badges centered.
- **Pending requests live at the top of `/workouts`** so the slot matrix, request cards and session list update together after approval.
- **Frontend date priority = `dateLabel`**, matching the backend's reschedule contract.
- **1-way simulated Zalo OA instead of 2-way chat:** the student sends one message into the PT's CRM; there is no real-time conversation, no socket and no message thread. This keeps the thesis scope small and explainable.
- **`clientId` comes only from the JWT** on the new endpoint, so a student can never post a message under another student's profile.
- **One shared overlay component** (`zalo-message-panel.jsx`) is reused by Tab 1 and Tab 3, avoiding duplicated state and ensuring both entry points behave identically.
- **Overlay lives in `ClientPortalShell`, not in the pages:** the raised centre button can open it from any tab; Tab 1 and Tab 3 only receive an `onOpenZaloMessage` callback.
- **A dedicated Tổng quan tab** gives the client a landing page (package progress + next session + latest Zalo status) and makes the 5-slot bar meaningful: 4 destinations plus one action.
- **Mobile bar is a plain CSS grid** (`grid-cols-5`) rather than absolute positioning, so the 4 tabs stay balanced while the centre action uses a negative top margin to protrude.

## Files Modified This Session

- `my-app/index.html` — Quicksand preconnect + stylesheet
- `my-app/tailwind.config.js` — Quicksand-first default `sans` stack
- `my-app/src/css/app.scss` — body font weight 500, antialiasing, tabular numerals
- `my-app/src/pages/workouts.jsx` — title-row-only capsule padding, full-width second-row tabs, matching content gutters, nowrap audit
- `my-app/src/pages/clients.jsx`, `progress.jsx`, `dashboard.jsx` — nowrap on short pills/badges
- `my-app/src/components/work-schedule-panel.jsx` — nowrap on day/slot pills
- `my-app/src/pages/client/{home,inbody,profile,sessions}.jsx` — nowrap on short status/delta badges
- `my-app/progress.md`, `my-app/feature_list.json`

## Verification Evidence

- `npm run build` in `my-app/` → **passed**: 537 modules, built in 9.33s, “Build Done!” (only the pre-existing >500 kB chunk warning).
- Built `www/index.html` contains the Google Fonts preconnect links and Quicksand stylesheet; built CSS contains `Quicksand`, `font-variant-numeric:tabular-nums`, `font-size-adjust:from-font` and `-webkit-font-smoothing:antialiased`.
- Browser computed-style check on `localhost:3000` (Zalo iframe `localhost:2999`):
  - `body` font family resolved to `Quicksand, "SF Pro Rounded", Nunito, ui-rounded, system-ui, sans-serif`.
  - Body weight `500`, antialiasing `antialiased`, numeric variant `tabular-nums`, and `document.fonts.check('500 16px Quicksand') === true` (font loaded).
  - Header structure: title row `pl-4 pr-24 md:pl-8 md:pr-24`; tab row `w-full px-4 md:px-8 pt-3 pb-2.5`; tablist full-width grid; content panels `px-4 md:px-8`.
  - At 375px viewport: tablist 343px wide (375 - 16 - 16), tabs 164.5px each.
  - At 390px viewport: tablist 358px wide, tabs 172px each.
  - At 440px viewport: tablist 408px wide, tabs 197px each.
  - Content card padding-left/right measured 16px on mobile, matching the tab row exactly.
- `dark:` grep across modified page files → 0 matches.
- Forbidden hooks grep → 0 matches.
- No browser console errors during the layout/font check.

## Previous Session Highlights

- Phase 5B.1: full-width schedule tab bar and unified high-contrast filter pills across PT sessions, clients and InBody.
- Phase 5B: PT working-schedule UI, real calendar synchronization for PT/Client, live availability, blocked-slot management (537 modules build; browser E2E).
- Phase 5A: backend `WorkSchedule` + `BlockedSlot`, Vietnam UTC+7 resolver, shared Availability Engine, protected work-schedule routes, seed defaults (backend build + 35/35 live API checks + idempotent seed check).
- Phase 4D: client 5-button bottom bar, raised centre Zalo OA action, new Tổng quan screen (535 modules build; desktop + 390px browser E2E).
- Phase 4C: simulated 1-way Zalo OA message endpoint, profile status fields, and the shared message overlay (534 modules build; runtime API checks for 401/400, delivery fields, interaction log, acknowledgement pill).
- Phase 4B: frontend 2-role auth, login screen, 3-tab client portal, PT reschedule approve/reject, dashboard pending banner (533 modules build; full browser E2E with role-isolation fetch instrumentation).
- Phase 4A: backend 2-role JWT auth, RBAC, data isolation, reschedule transaction, seed accounts (37/37 API checks).
- Phase 3B: client edit/renew/archive, interaction timeline, cancel/no-show, InBody edit/delete, dashboard today-sessions.
- Phase 3C: zero-based session progress, sibling session sync, instant completion counts, status sorting.
- Phase 3A: full API integration, dashboard stats, InBody/Bulk/Zalo workflows, 50/50 API E2E.
