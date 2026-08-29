# Security Specification: Notebookly (Zero-Trust ABAC)

## 1. Data Invariants
- Teachers can only access, create, read, update, or delete their own data (`userId == request.auth.uid`).
- Classes, Students, and CheckingSessions require a valid `userId` matching `request.auth.uid`.
- Document IDs must conform to `isValidId()` (alphanumeric with dashes and underscores, size <= 128).
- String length boundaries and array size constraints are strictly enforced to prevent Denial of Wallet attacks.
- Email verification / Auth token checks ensure unverified or malicious spoof requests are blocked.
- Default-deny catch-all rule `match /{document=**} { allow read, write: if false; }` prevents unprotected document access.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Read on /classes**: Anonymous/unauthenticated `get` or `list` on teacher classes -> Rejected with PERMISSION_DENIED.
2. **Identity Spoofing on Class Create**: Authenticated teacher `user_A` creates class with `userId: 'user_B'` -> Rejected with PERMISSION_DENIED.
3. **Cross-Tenant Class Read**: `user_B` attempts to read `/classes/{classId}` owned by `user_A` -> Rejected with PERMISSION_DENIED.
4. **Cross-Tenant Student Mutation**: `user_B` attempts to update `/students/{studentId}` owned by `user_A` -> Rejected with PERMISSION_DENIED.
5. **ID Poisoning Attack**: Attempt to create `/classes/invalid$$$name@@@` with non-matching regex or oversized ID -> Rejected with PERMISSION_DENIED.
6. **Denial of Wallet Payload**: Attempt to write a student with 2MB note string or 5,000 array elements -> Rejected with PERMISSION_DENIED.
7. **Shadow Field Injection**: Attempt to write undeclared fields (`isAdmin: true`, `role: 'superadmin'`) on class creation -> Rejected with PERMISSION_DENIED.
8. **Orphaned Student Write**: Attempt to create a student referencing a non-existent or foreign `classId` -> Rejected with PERMISSION_DENIED.
9. **PII Leak on /users**: `user_B` attempts to read `/users/{user_A_id}` -> Rejected with PERMISSION_DENIED.
10. **Terminal State Tampering**: Unauthorized mutation of immutable `userId` or `createdAt` fields on update -> Rejected with PERMISSION_DENIED.
11. **Blanket Query Scraping**: `list` query across `/students` without filtering by `userId == request.auth.uid` -> Rejected with PERMISSION_DENIED.
12. **Checking Session Record Poisoning**: Attempt to insert negative or malformed counts on a session -> Rejected with PERMISSION_DENIED.

## 3. Test Runner
All payloads tested against `firestore.rules` must consistently return PERMISSION_DENIED unless user is authenticated and verified owner of the resource.
