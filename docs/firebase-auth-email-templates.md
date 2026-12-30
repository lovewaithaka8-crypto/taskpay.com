# TASKPAY Firebase Authentication Email Templates & Console Setup

Firebase Authentication email templates are hosted inside Firebase Console and cannot be deployed or activated from client-side React code. Follow the steps below to activate the branded TASKPAY templates in your existing Firebase project (`gen-lang-client-0294736023`).

## Required Firebase Console Checklist (No Custom Domain Required)

Your existing Vercel production URL works directly with Firebase Authentication — you do **not** need to purchase a custom domain.

1. **Authentication → Sign-in method**: Confirm **Email/Password** is **Enabled**.
2. **Authentication → Settings → Authorized domains**: Add the exact hostname:
   ```
   taskpaycom.vercel.app
   ```
   *(If you use a separate Vercel project domain, add that exact `.vercel.app` hostname matching `APP_BASE_URL`.)*
3. **Authentication → Templates → Customize action URL**: Set the exact action URL to:
   ```
   https://taskpaycom.vercel.app/auth/action
   ```
   The app routes `/auth/action` directly to `AuthActionPage.tsx` (handling both `verifyEmail` and `resetPassword` codes via `applyActionCode`, `verifyPasswordResetCode`, and `confirmPasswordReset`), and verification links initiated by `sendEmailVerification()` return to `https://taskpaycom.vercel.app/verify-email` (`handleCodeInApp: true`).
4. Paste the **Email Address Verification** and **Password Reset** HTML templates below into Firebase Console → Authentication → Templates. Note that Firebase preserves `%LINK%`, `%EMAIL%`, and `%APP_NAME%`.

---

## 1. Email Address Verification Template

- **Sender name**: `TASKPAY`
- **Subject**: `Verify Your TASKPAY Email Address`

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Verify Your TASKPAY Email</title>
</head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" border="0" style="padding:40px 15px;background:#f1f5f9;">
<tr>
<td align="center">
<table width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden;">
<tr>
<td align="center" style="background:#0b1728;padding:32px 20px;">
<h1 style="margin:0;color:#ffffff;font-size:28px;">TASK<span style="color:#00d98b;">PAY</span></h1>
<p style="margin:10px 0 0;color:#94a3b8;font-size:13px;">Secure. Simple. Reliable.</p>
</td>
</tr>
<tr>
<td style="padding:38px 30px;color:#334155;">
<h2 style="margin:0 0 20px;color:#0f172a;font-size:23px;">Verify Your Email Address</h2>
<p style="font-size:15px;line-height:1.7;">Hello,</p>
<p style="font-size:15px;line-height:1.7;">Welcome to %APP_NAME%! Thank you for creating your account. To complete your registration, please verify your email address.</p>
<p style="font-size:14px;font-weight:bold;color:#0f172a;background:#f1f5f9;padding:14px;border-radius:8px;">%EMAIL%</p>
<p style="font-size:15px;line-height:1.7;margin:25px 0;">Click the button below to confirm that this email address belongs to you.</p>
<table align="center" cellpadding="0" cellspacing="0" border="0">
<tr>
<td align="center" style="background:#00b981;border-radius:9px;">
<a href="%LINK%" style="display:inline-block;padding:16px 32px;color:#ffffff;text-decoration:none;font-size:15px;font-weight:bold;">VERIFY MY EMAIL</a>
</td>
</tr>
</table>
<p style="font-size:13px;color:#64748b;line-height:1.7;margin-top:28px;">If the button does not work, copy and paste this link into your browser:</p>
<p style="font-size:12px;line-height:1.6;word-break:break-all;"><a href="%LINK%" style="color:#0891b2;">%LINK%</a></p>
<hr style="border:none;border-top:1px solid #e2e8f0;margin:28px 0;">
<p style="font-size:13px;color:#64748b;line-height:1.7;">If you did not create a TASKPAY account, you can safely ignore this email.</p>
<p style="font-size:14px;line-height:1.7;">Thank you for choosing TASKPAY.</p>
<p style="font-size:14px;font-weight:bold;color:#0f172a;">TASKPAY Support Team</p>
</td>
</tr>
<tr>
<td align="center" style="background:#0b1728;padding:22px;">
<p style="margin:0 0 8px;color:#94a3b8;font-size:12px;">© TASKPAY. All rights reserved.</p>
<p style="margin:0;color:#64748b;font-size:11px;">This is an automated account verification email. Please do not reply.</p>
</td>
</tr>
</table>
</td>
</tr>
</table>
</body>
</html>
```

---

## 2. Password Reset Template

- **Sender name**: `TASKPAY`
- **Subject**: `Reset Your TASKPAY Password`

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Reset Your TASKPAY Password</title>
</head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" border="0" style="padding:40px 15px;background:#f1f5f9;">
<tr>
<td align="center">
<table width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden;">
<tr>
<td align="center" style="background:#0b1728;padding:32px 20px;">
<h1 style="margin:0;color:#ffffff;font-size:28px;">TASK<span style="color:#00d98b;">PAY</span></h1>
<p style="margin:10px 0 0;color:#94a3b8;font-size:13px;">Secure. Simple. Reliable.</p>
</td>
</tr>
<tr>
<td style="padding:38px 30px;color:#334155;">
<h2 style="margin:0 0 20px;color:#0f172a;font-size:23px;">Reset Your Password</h2>
<p style="font-size:15px;line-height:1.7;">Hello,</p>
<p style="font-size:15px;line-height:1.7;">We received a request to reset the password for your %APP_NAME% account:</p>
<p style="font-size:14px;font-weight:bold;color:#0f172a;background:#f1f5f9;padding:14px;border-radius:8px;">%EMAIL%</p>
<p style="font-size:15px;line-height:1.7;margin:25px 0;">Click the button below to choose a new secure password. This link expires automatically for your security.</p>
<table align="center" cellpadding="0" cellspacing="0" border="0">
<tr>
<td align="center" style="background:#00b981;border-radius:9px;">
<a href="%LINK%" style="display:inline-block;padding:16px 32px;color:#ffffff;text-decoration:none;font-size:15px;font-weight:bold;">RESET MY PASSWORD</a>
</td>
</tr>
</table>
<p style="font-size:13px;color:#64748b;line-height:1.7;margin-top:28px;">If the button does not work, copy and paste this link into your browser:</p>
<p style="font-size:12px;line-height:1.6;word-break:break-all;"><a href="%LINK%" style="color:#0891b2;">%LINK%</a></p>
<hr style="border:none;border-top:1px solid #e2e8f0;margin:28px 0;">
<p style="font-size:13px;color:#64748b;line-height:1.7;">If you did not request a password reset, you can safely ignore this email — your password will remain unchanged.</p>
<p style="font-size:14px;line-height:1.7;">Stay safe,</p>
<p style="font-size:14px;font-weight:bold;color:#0f172a;">TASKPAY Support Team</p>
</td>
</tr>
<tr>
<td align="center" style="background:#0b1728;padding:22px;">
<p style="margin:0 0 8px;color:#94a3b8;font-size:12px;">© TASKPAY. All rights reserved.</p>
<p style="margin:0;color:#64748b;font-size:11px;">This is an automated security notification. Please do not reply.</p>
</td>
</tr>
</table>
</td>
</tr>
</table>
</body>
</html>
```
