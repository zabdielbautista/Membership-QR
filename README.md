# ICSO Membership System

A web-based membership registration and approval system for the ICSO Antipolo Chapter. It uses Google Sheets as the database and Google Apps Script as the backend.

## Public User Flow

1. A student opens the registration page, normally through the published membership QR code.
2. The student enters their first name, middle name, last name, section, year level, course, and email address.
3. The system validates the fields, capitalizes the submitted name and course, and checks for an existing registration in both pending and approved records.
4. If the student is not a duplicate, the system generates a 6-digit OTP and sends it to the student's email using the verification sender.
5. The student enters the OTP on the verification page within 15 minutes.
6. After successful verification, the registration is saved to the **Pending Registrations** Google Sheet tab with a `Pending` status.
7. The student waits for an officer to confirm a merch purchase and approve the registration.
8. Once approved, the student is moved to **Official Members** and receives a welcome email from the ICSO approval sender.
9. If the registration is rejected, it remains in the pending tab with a `Rejected` status and can no longer match the normal duplicate check.

### Duplicate Prevention

The backend treats a pending or approved record as a duplicate when its full name or email address matches a new submission. Rejected registrations are excluded from pending duplicate matching, allowing a student to submit again if appropriate.

## Admin Flow

1. An officer opens the hidden `/admin/` page.
2. The officer enters an approved officer email and the shared admin password.
3. The backend verifies the officer against the `OFFICERS` Apps Script property.
4. After valid password entry, the system sends a 6-digit 2FA code to that officer.
5. The officer enters the 2FA code within 5 minutes.
6. Successful 2FA creates a server-side session token that expires after 6 hours of inactivity.
7. The officer opens the **Pending** tab to review:
   - Name
   - Year level
   - Section
   - Course
   - Email
   - Merch purchase confirmation
8. To approve, the officer confirms that at least one merch item was purchased and presses **Approve**.
9. The system locks the record while processing, adds the member to **Official Members**, records the officer and approval time, and sends the welcome email.
10. To reject, the officer presses **Reject** and confirms the action.
11. The **Members** tab displays approved members and supports CSV download and failed welcome-email resend.
12. The pending list automatically checks for new submissions every 10 seconds, shows a toast notification, and plays the notification sound.
13. The officer can sign out at any time. Signing out removes the server-side session token.

## Real-time Behavior

The admin dashboard uses 10-second polling against the Apps Script backend while the Pending tab is open. It is near-real-time rather than a WebSocket connection:

- New pending registrations display an in-app notification.
- The Pending and Members counts update during refreshes.
- Manual refresh is also available.
- The browser may block notification sounds until the officer interacts with the page.

## System Data

Google Sheets contains these tabs:

| Tab | Purpose |
|---|---|
| `Pending Registrations` | Verified submissions awaiting approval or rejection |
| `Official Members` | Approved member records |
| `Admin Logs` | Login, registration, approval, rejection, and email activity |

`Admin Logs` is also used to track successful and failed Brevo email sends.

## Email Services

The system uses separate Brevo sender configurations:

- **Verification sender:** student registration OTPs and admin login 2FA.
- **Approved sender:** official welcome emails after approval and resend operations.

Both services are configured through Apps Script properties and Brevo API keys. Keep all API keys private.

## Admin Access

The public registration page and admin dashboard use the same deployed Apps Script backend.

- Public registration page: root deployment path
- Admin dashboard: `/admin/`
- Session duration: 6 hours
- Student OTP validity: 15 minutes
- Admin 2FA validity: 5 minutes
- Failed admin login limit: 5 attempts before a 15-minute lock

## Tech Stack
- **Frontend:** HTML5, CSS, JavaScript (Vanilla)
- **Backend:** Google Apps Script (Web App)
- **Database:** Google Sheets (Pending Registrations, Official Members, Admin Logs)
- **Email Sender:** Brevo (via API)
- **Security:** Session tokens, 2FA for Admins, OTP for Students, Server-side validation.

## Setup Instructions (For New Cycles)

### 1. Google Sheet Setup
- Create a new Google Sheet.
- Create three tabs: `Pending Registrations`, `Official Members`, and `Admin Logs`.
- Copy the contents of `script/Auth.gs`, `script/Approved.gs`, and any remaining Apps Script files into the sheet's Apps Script project.
- Run `setup()` once. The function creates or verifies the required sheet headers.

### 2. Apps Script Setup
- Open **Extensions > Apps Script**.
- Add all files from the `script/` folder to the Apps Script project.
- Run `setup()` once to create and format the required sheet tabs.
- In **Project Settings > Script Properties**, configure:
  - `ADMIN_PASSWORD`: the shared admin password
  - `OFFICERS`: comma-separated allowed officer email addresses
  - `CODE_SENDER_EMAIL`: verified sender for registration OTP and admin 2FA
  - `CODE_SENDER_NAME`: display name for the verification sender
  - `BREVO_API_KEY_CODE_SENDER`: Brevo API key for the verification sender
  - `APPROVED_SENDER_EMAIL`: verified sender for welcome emails
  - `APPROVED_SENDER_NAME`: display name for the welcome sender
  - `BREVO_API_KEY_APPROVED_SENDER`: Brevo API key for the welcome sender

### 3. Brevo Setup
- Create a Brevo account.
- Verify both sender email addresses in Brevo.
- Generate separate API keys or assign them according to the sender configuration above.
- Do not commit API keys or passwords to this repository.

### 4. Deployment (Web App)
- Deploy > New Deployment.
- Select type: **Web App**.
- Execute as: **Me**.
- Who has access: **Anyone**.
- Copy the Web App URL ending in `/exec` and update `API_URL` in `js/script.js`.
- Publish the frontend files through the chosen static hosting service.
- After changing Apps Script files, deploy a new version through **Deploy > Manage deployments > Edit > New version**.
- The existing Web App URL can remain in `js/script.js` when redeploying the same Apps Script project.

## Important Security & Sustainability Notes
- **Brevo Free Tier:** Limited to 300 emails/day. Monitor this limit during heavy registration days.
- **Admin Link:** Keep the Admin Panel URL (`/admin`) hidden from students. Security is enforced by the Apps Script backend, but hiding the link prevents unnecessary traffic.
- **Session Timeout:** Admin sessions expire after 6 hours of inactivity.
- **Email Failure Recovery:** Use the Members tab's resend action if a welcome email fails.
- **Reset for a New Cycle:** Review duplicate records, reset test data, verify sender limits, and test the complete public and admin flows before reopening registration.