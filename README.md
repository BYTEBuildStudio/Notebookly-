# Notebookly 📓

> **Simplifying the way teachers manage their classrooms.**  
> *Built with care by ByteBuild.*

Notebookly is a teacher-first classroom management, notebook checking, and student progress tracking Progressive Web Application (PWA). It transforms slow, repetitive pen-and-paper notebook checking workflows into instant, single-tap digital records with offline persistence, real-time analytics, and Gemini Vision AI document scanning.

---

## 🌟 Core Features

- **⚡ Fast Notebook Checking Engine**:
  - **Swipe/Card Mode**: Step through student roster with 1-tap Complete, Incomplete, Not Submitted, or Absent status.
  - **Quick List Mode**: Rapid bulk status marking with quick-fill actions and immediate remark tags.
  - **Session Auto-Drafting**: Real-time auto-saving prevents data loss if a teacher is interrupted or closes their browser.
  - **Haptic Tactile Feedback**: Light vibration feedback on mobile devices for rapid, accurate marking.

- **🤖 Smart Register OCR Scanner**:
  - Powered by **Gemini 3.7 Flash Vision API** to scan paper attendance registers, class rosters, or notebook stacks.
  - Automatic student name cleaning (Title Case) and 2-digit roll number normalization.
  - Pre-import editing review screen to verify student rosters before saving.

- **📊 Instant Analytics & Reports**:
  - Real-time class completion rate tracking, submission streaks, and deficit monitoring.
  - Student-level profiles showing historical submission percentage, remarks log, and trend lines.
  - CSV export for report cards, academic reviews, and administrative records.

- **📱 Offline-First & Progressive Web App (PWA)**:
  - Full offline support via Service Worker (`sw.js`) and persistent local queue (`localQueue.ts`).
  - Seamless offline checking with optimistic updates that automatically synchronize when network connectivity returns.
  - Standalone PWA installable on iOS, Android Chrome, macOS, and Windows with custom icons and splash screen.

- **🔒 Enterprise-Grade Security & Isolation**:
  - Multi-tenant Firestore security rules (`firestore.rules`) enforcing strict user ownership (`userId == request.auth.uid`).
  - Cross-user data isolation preventing unauthorized access to classes, students, or checking histories.
  - Server-side Gemini API proxy keeping API keys secure.

---

## 🛠️ Tech Stack

- **Frontend**: React 18, TypeScript, Tailwind CSS, Lucide Icons, Canvas Confetti
- **Backend / API**: Express 4 / Node.js, Vercel Serverless Functions (`/api/*`)
- **Database & Auth**: Google Cloud Firestore, Firebase Authentication (Email/Password & Google Identity)
- **AI & Vision**: `@google/genai` (Gemini 3.7 Flash Vision)
- **PWA**: Custom Service Worker, Web App Manifest (`manifest.webmanifest`), Cache Storage API

---

## 🚀 Getting Started Locally

### Prerequisites

- Node.js 18+ or 20+
- npm or yarn

### Installation

```bash
# 1. Clone the repository
git clone https://github.com/your-org/notebookly.git
cd notebookly

# 2. Install dependencies
npm install

# 3. Configure environment variables
cp .env.example .env
# Edit .env and supply your GEMINI_API_KEY and Firebase variables

# 4. Start local development server
npm run dev
```

The application will be accessible at `http://localhost:3000`.

---

## 🔑 Environment Variables

Declare the following in `.env` (refer to `.env.example`):

| Variable | Description |
| :--- | :--- |
| `GEMINI_API_KEY` | Server-side Gemini API key for OCR register scanning |
| `APP_URL` | Base application URL (e.g., `https://notebooklyv1.vercel.app`) |
| `VITE_FIREBASE_API_KEY` | Firebase Web API key |
| `VITE_FIREBASE_AUTH_DOMAIN` | Firebase Authentication domain |
| `VITE_FIREBASE_PROJECT_ID` | Firebase Project ID |
| `VITE_FIREBASE_STORAGE_BUCKET` | Firebase Storage Bucket |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | Firebase Sender ID |
| `VITE_FIREBASE_APP_ID` | Firebase Application ID |
| `VITE_FIREBASE_FIRESTORE_DATABASE_ID` | Firestore Database ID (`(default)` or custom) |

---

## 📦 Production Build & Deployment

### Build Command

```bash
npm run build
```

This compiles the client-side SPA into `dist/` and bundles the standalone production server into `dist/server.cjs`.

### Deploying to Vercel

1. Import the repository into Vercel.
2. The included `vercel.json` and `/api` directory will automatically route serverless requests to `/api/scanner/ocr` and `/api/health`.
3. Set the Environment Variables (`GEMINI_API_KEY`, `VITE_FIREBASE_*`) in the Vercel Project Settings.
4. Deploy!

### Deploying to Cloud Run / Docker

Run using the production start command:
```bash
npm run start
```

---

## 🛡️ Firestore Security Rules

Deploy rules to your Firebase project:
```bash
firebase deploy --only firestore:rules
```

Rules enforce:
1. `users`: Only authenticated teachers can read/write their own profile.
2. `classes`: Scoped strictly by `userId == request.auth.uid`.
3. `students`: Scoped strictly by `userId == request.auth.uid`.
4. `checkingSessions`: Scoped strictly by `userId == request.auth.uid`.

---

---

## 🧪 Automated Testing

Notebookly includes a comprehensive test suite powered by Vitest, testing authentication error mappings, input payload validators, rate-limiting algorithms, user-scoped offline queues, session draft isolation, and security invariants.

```bash
# Run all unit and integration tests
npm test
```

Test coverage includes:
- `tests/authErrors.test.ts`: Error code sanitization and friendly user messaging.
- `tests/scannerValidator.test.ts`: 10MB payload size limits, MIME type whitelist, and sliding window rate limiting.
- `tests/localQueue.test.ts`: User-scoped queues, deduplication, retry count tracking, dead-letter queue, and tenant isolation.
- `tests/sessionRecovery.test.ts`: User-scoped auto-save drafts, 72-hour expiration, and cross-user isolation.
- `tests/securityInvariants.test.ts`: Document ID regex safety, string boundary constraints, and recursive undefined pruning.

---

## 📋 Production Readiness Checklist

- [x] Full user flow tested (Signup -> Onboarding -> Classes -> Students -> Checking -> Summary -> Reports -> Profile)
- [x] Google Login & Email Authentication verified with duplicate prevention & concurrency guards
- [x] Shared demo account risks eliminated; safe synthetic preview mode enabled
- [x] Offline queue & reconnection auto-sync verified with dead-letter queue handling
- [x] Tenant-isolated local storage and draft cache with sign-out purging
- [x] Security headers configured (X-Content-Type-Options, X-Frame-Options, Referrer-Policy, Permissions-Policy)
- [x] Gemini 3.7 Flash Vision OCR live endpoint hardened with rate limiting and payload validation
- [x] PWA manifest & Service Worker active with Firebase/external origin bypass
- [x] 25 Automated tests passing in Vitest
- [x] Strict TypeScript types with 0 compile errors
- [x] Clean ByteBuild creator branding in layout, footer, and settings

---

*Crafted for teachers worldwide by **ByteBuild**.*
