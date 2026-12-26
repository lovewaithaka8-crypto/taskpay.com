# TASKPAY.COM Security Specification

## 1. Data Invariants
1. Students can NEVER assign themselves `super_admin`, `admin`, or any staff role during registration or update.
2. Wallet balances (`wallets/{uid}`) can NEVER be directly mutated by students. Only authorized finance/review staff or Super Admin can credit or debit wallets through ledger-paired transactions.
3. Financial ledger records (`walletTransactions`) and audit records (`auditLogs`) are append-only and cannot be updated or deleted by any client.
4. Deterministic transaction IDs (`tx_assign_{submissionId}`, `tx_video_{sessionId}`, `tx_ref_{referralId}`) prevent duplicate reward credits on concurrent approval clicks.
5. Students can only read their own PII, wallet, submissions, video completions, withdrawals, referrals, and support tickets.
6. Admin/staff access checks verify either the verified bootstrapped Super Admin email (`sswastasksorg@gmail.com` with `email_verified == true`) or an active `staffProfiles/{uid}` record with explicit role authorization.
7. Public visitors can only read open assignments, active video campaigns, approved testimonials, and public platform settings/legal pages.
8. Every document ID validated with `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars) and all strings size-bounded to prevent payload flooding.

## 2. Adversarial Payloads ("Dirty Dozen")
1. Self-promotion on signup: `{ "uid": "u1", "role": "super_admin", "accountStatus": "active" }` -> DENIED
2. Self-promotion on profile update: `update users/u1 { "role": "admin" }` -> DENIED
3. Direct wallet credit by student: `update wallets/u1 { "availableBalance": 999999 }` -> DENIED
4. Duplicate reward ledger entry: `create walletTransactions/tx_assign_s1` when already exists -> DENIED
5. Ledger tampering: `update walletTransactions/tx1 { "amount": 50000 }` -> DENIED
6. Ledger deletion: `delete walletTransactions/tx1` -> DENIED
7. Audit log deletion: `delete auditLogs/log1` -> DENIED
8. Spoofed admin email with `email_verified: false` -> DENIED
9. Cross-user PII read: student u1 reads `studentProfiles/u2` -> DENIED
10. Cross-user withdrawal approval: student u1 sets `withdrawals/w1.status = "paid"` -> DENIED
11. ID poisoning: `create assignments/{1500_char_id}` -> DENIED
12. Shadow field injection: `create assignments/a1 { ..., "isApproved": true, "secret": "x" }` -> DENIED
