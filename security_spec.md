# HealthPulse Security Specification (Payload-First TDD)

## 1. Data Invariants
1. **Strict Ownership & PII Isolation**: Every document under `/users/{userId}` and its subcollections (`meals`, `dailyActivity`, `sleepLogs`, `weightLogs`, `goalRecommendations`, `dailySummaries`) can only be read, listed, created, updated, or deleted by the authenticated owner whose `request.auth.uid == userId` and `request.auth.token.email_verified == true`.
2. **Identity Integrity**: `incoming().userId` must strictly equal `request.auth.uid` and `userId` path wildcard on creation, and remain immutable on updates.
3. **Strict Keys & No Shadow Fields**: Every `create` verifies `keys().hasAll(...) && keys().hasOnly(...)`. Every `update` invokes `isValid[Entity](incoming())` and strictly gates mutable fields via `affectedKeys().hasOnly(...)`.
4. **Temporal Integrity**: `createdAt` must equal `request.time` on creation and never change on update. `updatedAt` must equal `request.time` on creation and update.
5. **Path Variable Hardening & Volumetric Bounds**: All document IDs match `^[a-zA-Z0-9_\-]+$` (length ≤ 128), `dateKey` matches `^\d{4}-\d{2}-\d{2}$`, all strings enforce `.size()` bounds, all numeric health fields enforce realistic min/max bounds, and all lists enforce `.size() <= MAX` plus `[0]` type validation when non-empty.
6. **Parent Existence (Master Gate)**: Subcollection document creates verify `exists(/databases/$(database)/documents/users/$(userId))`.
7. **Secure List Queries**: Every `allow list` verifies `isOwner(userId)` and `resource.data.userId == request.auth.uid`.

## 2. The "Dirty Dozen" Attack Payloads (Must Return PERMISSION_DENIED)
1. **Cross-User Profile Read**: User B executes `get /users/userA`.
2. **Spoofed User ID on Meal Create**: User A writes `/users/userA/meals/m1` with `{ userId: "userB", ... }`.
3. **Shadow Field Injection on Profile**: User A creates `/users/userA` with extra field `isAdmin: true`.
4. **Unverified Email Token Write**: User A with `email_verified: false` attempts to write `/users/userA/meals/m1`.
5. **Orphaned Meal Without Profile**: User A creates `/users/userA/meals/m1` before `/users/userA` exists.
6. **ID Poisoning Attack**: User A writes `/users/userA/meals/${"a".repeat(200)}`.
7. **Client Timestamp Forgery**: User A writes `/users/userA/weightLogs/w1` with `createdAt: Timestamp(2020-01-01)`.
8. **Immutable Field Tampering**: User A updates `/users/userA/meals/m1` changing `userId` or `createdAt`.
9. **Value Poisoning on Update**: User A updates `/users/userA/dailyActivity/2027-01-01` setting `steps: -500` or `waterMl: 9999999`.
10. **Unbounded Array DoS**: User A creates `/users/userA/meals/m1` with `items` containing 25 elements (limit 20).
11. **Malformed Date Key**: User A creates `/users/userA/dailyActivity/not-a-date`.
12. **Unauthenticated List Scrape**: Unauthenticated client runs `list /users/userA/meals`.

## 3. Red Team Audit Summary
- **Identity Spoofing**: Closed via `isOwner(userId)` + `incoming().userId == userId` + immutable `userId` check on updates.
- **Email Spoofing**: Closed via `request.auth.token.email_verified == true` inside `isOwner()`.
- **PII Blanket Read**: Closed — no blanket `isSignedIn()` reads exist; root `/users/{userId}` restricts `get` strictly to `isOwner(userId)` and forbids `list` (`allow list: if false`).
- **Shadow Update / Value Poisoning**: Closed — every `allow update` begins with `isValid[Entity](incoming())` and uses `affectedKeys().hasOnly(...)`.
- **Query Trust Leak**: Closed — every `allow list` checks `isOwner(userId) && existing().userId == request.auth.uid`.
- **Resource Exhaustion / Denial of Wallet**: Closed — auth and static validation execute before `exists()` parent lookup; every string, number, and list is strictly bounded.
