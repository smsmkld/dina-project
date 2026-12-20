# PulseCore accounts on Google Sheets (Apps Script)

1. New Google Sheet -> **Extensions -> Apps Script**.
2. Paste `Code.gs` (replace everything), save.
3. Run **setupDatabase** once (authorize the script). It creates the `Users` and `Profiles` tabs.
4. **Deploy -> New deployment -> Web app**. Execute as: **Me**. Who has access: **Anyone**. Copy the `/exec` URL.
5. Put the URL in `config.js`: `window.PULSECARE_AUTH = 'https://script.google.com/macros/s/.../exec';` and push.

After changing `Code.gs`: **Deploy -> Manage deployments -> Edit -> New version**.

- `Users`: id, username, salt, passwordHash, status (`active` / `blocked`), created, lastLogin, failedAttempts, lockedUntil, token, tokenExpires
- `Profiles`: id, name, age, condition, settings, updated
- Passwords are stored salted + hashed, never as plain text. Limit: 50 users. 5 wrong passwords lock the account for 10 minutes.
- Block someone: set `status` to `blocked`. Forgot password: edit and run `adminResetPassword`.
