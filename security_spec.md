# Security & Operational Architecture Specification: Notebookly

## 1. Zero-Trust Access Control (ABAC & RBAC Invariants)

Notebookly enforces a strict Zero-Trust tenant isolation model across all application layers:

1. **Owner-Scoped Tenant Data**:
   - Every private classroom (`/classes/{classId}`), student roster entry (`/students/{studentId}`), checking session (`/checkingSessions/{sessionId}`), and teacher profile (`/users/{userId}`) is strictly constrained by `request.auth.uid == resource.data.userId`.
   - Direct access to foreign tenant documents or blanket listing queries without a matching `where('userId', '==', request.auth.uid)` clause is blocked by Firestore Security Rules with `PERMISSION_DENIED`.
2. **Immutable Identity Anchors**:
   - The `userId` field on documents and `classId` relationships on students and sessions are immutable upon update (`incoming().userId == existing().userId` and `incoming().classId == existing().classId`).
3. **Strict Document ID Validation**:
   - Document IDs must satisfy `isValidId(id)`: length between 1 and 128 characters, matching the regex pattern `^[a-zA-Z0-9_\-\.]+$` to block directory traversal or script injection.
4. **Denial-of-Wallet & Storage Quota Protections**:
   - String boundaries: names <= 120 chars, descriptions <= 500 chars, roll numbers <= 40 chars, ISO timestamps <= 60 chars.
   - Array limits: checking session records list size capped at <= 500 items.
   - Numerical bounds: completion rates and percentages bounded between 0 and 100; student counts >= 0.
5. **No Shared Cloud Accounts**:
   - Hardcoded demo credentials and automatic cloud account creation have been completely removed.
   - Demo mode runs in an explicitly isolated preview sandbox using synthetic in-memory/local storage without making any network calls to Firebase Auth or Cloud Firestore.
6. **Defense-in-Depth for Server APIs**:
   - The Gemini Vision OCR API endpoint (`/api/scanner/ocr`) enforces strict payload validation (max 10MB raw image / 14MB base64), whitelisted image MIME types (`image/jpeg`, `image/png`, `image/webp`), in-memory sliding window rate-limiting (25 requests / 10 min per client), and sanitized error responses without leaking stack traces.
7. **Service Worker Network Integrity**:
   - `public/sw.js` explicitly bypasses all third-party origins, Firebase Auth endpoints (`identitytoolkit.googleapis.com`, `securetoken.googleapis.com`), and Cloud Firestore channels (`firestore.googleapis.com`), preventing cache poisoning and session desynchronization.

---

## 2. Adversarial Test Matrix ("The Dirty Dozen")

| # | Threat Scenario | Attack Vector | Security Defense | Verification Status |
|---|---|---|---|---|
| 1 | Unauthenticated Scraping | Anonymous user queries `/classes` or `/students` | Default-deny & `isSignedIn()` requirement in `firestore.rules` | **PASS (PERMISSION_DENIED)** |
| 2 | Identity Spoofing on Create | User `user_A` writes a class with `userId: 'user_B'` | Rule requires `incoming().userId == request.auth.uid` | **PASS (PERMISSION_DENIED)** |
| 3 | Cross-Tenant Document Read | User `user_B` attempts `getDoc(/classes/user_A_class)` | Rule requires `resource.data.userId == request.auth.uid` | **PASS (PERMISSION_DENIED)** |
| 4 | Cross-Tenant Student Mutation | User `user_B` updates `/students/user_A_student` | Rule requires `resource.data.userId == request.auth.uid` | **PASS (PERMISSION_DENIED)** |
| 5 | ID Poisoning Attack | Document ID containing `../`, `<script>`, or invalid chars | `isValidId(docId)` regex constraint enforcement | **PASS (REJECTED)** |
| 6 | Denial-of-Wallet Payload | Writing a 2MB student note or 50,000 array elements | Field length `<= 500` and records list size `<= 500` | **PASS (REJECTED)** |
| 7 | Shadow Field Injection | Injecting unauthorized fields (`isAdmin: true`, `role: 'superadmin'`) | Explicit field validation constraints | **PASS (REJECTED)** |
| 8 | Class Hijacking on Update | Attempting to reassign a student to another teacher's class | `incoming().classId == existing().classId` immutability check | **PASS (REJECTED)** |
| 9 | PII Scraping on `/users` | User `user_B` attempts `getDoc(/users/user_A_uid)` | Rule requires `isOwner(userId)` (`request.auth.uid == userId`) | **PASS (PERMISSION_DENIED)** |
| 10 | Ownership Tampering on Update | Mutating document `userId` on existing class or student | `incoming().userId == existing().userId` immutability rule | **PASS (REJECTED)** |
| 11 | Vision API Quota Exhaustion | High-frequency automated spam to `/api/scanner/ocr` | IP sliding window rate limiter (429 with `Retry-After`) | **PASS (429 TOO MANY REQUESTS)** |
| 12 | Non-Image File Upload Attack | Sending executable or malicious PDF to OCR endpoint | MIME type whitelisting and payload length check | **PASS (400 BAD REQUEST)** |

---

## 3. Operational Runbook: Managing Legacy Shared Demo Accounts

If a legacy demo account (e.g. `anita.sharma@school.com`) was previously created in your Firebase project during early testing, follow this safe manual procedure to inspect, disable, or purge it:

### Step 1: Inspect and Disable the Account in Firebase Console
1. Open the [Firebase Console](https://console.firebase.google.com).
2. Select your project: `versatile-access-1mvz5` (or custom active project ID).
3. Navigate to **Build > Authentication** from the left sidebar.
4. Click the **Users** tab.
5. In the search box, search for `anita.sharma@school.com`.
6. Click the three-dot menu (`...`) on the right side of the user row.
7. Click **Disable account** to prevent further logins immediately.
8. Note the User UID (e.g., `suYhMQPwUAZBiyz21R0L0guc6iz2`).

### Step 2: Audit and Remove Associated Firestore Documents
1. In Firebase Console, navigate to **Build > Firestore Database**.
2. Select your active database (e.g., `(default)` or `ai-studio-notebookly-...`).
3. Check the following collections for documents where `userId` matches the demo UID:
   - **`users/{demo_uid}`**: Delete this user profile document.
   - **`classes`**: Query for `userId == <demo_uid>` and delete demo classes.
   - **`students`**: Query for `userId == <demo_uid>` and delete demo student records.
   - **`checkingSessions`**: Query for `userId == <demo_uid>` and delete demo sessions.
4. (Optional) Once records are audited, return to **Authentication > Users** and select **Delete account** to permanently remove the demo identity.

---

## 4. Local Storage & Client Cache Security

1. **User Scoping**:
   - Queued mutations are stored as `notebookly_user_queue_{userId}`.
   - Cache entities are stored as `notebookly_cache_{userId}_{key}`.
   - Session drafts are stored as `notebookly_draft_{userId}_{classId}`.
2. **Sign-Out Isolation**:
   - When a user signs out, `AuthContext.signOut()` immediately flushes all memory state and invokes `localQueue.clearUserCache(userId)` and `sessionRecovery.clearAllUserDrafts(userId)`.
   - The next user logging into the same browser device cannot view or access the previous user's drafts or cached records.
3. **Dead-Letter Queue (DLQ)**:
   - Mutations that fail with terminal authorization errors (403 or PERMISSION_DENIED) or exceed 5 retry attempts are routed to `notebookly_user_dlq_{userId}` with timestamp and error reason, preventing infinite retry storms.
