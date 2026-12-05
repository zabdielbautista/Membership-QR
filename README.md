# Algorithm Knights Membership System

A web-based system for student registration and membership approval, built to be reusable for every membership cycle.

## System Overview

### User Flow
1. Students scan the provided QR code, which directs them to the public registration form.
2. Students fill out the form (Name, Year Level, Section, Course, Email).
3. The system sends a 6-digit OTP to the student's email for **verification**.
4. After verification, the registration is placed in the "Pending Registrations" tab.
5. On membership day, students must purchase at least 1 merch item.
6. An officer approves the registration via the Admin Panel.
7. Upon approval, data is moved to the "Official Members" tab, and the student receives an "Officially Registered" email via Brevo.

## 🔑 Testing & Access Information

Use the following credentials to test the system and receive emails.

**1. Gmail Account (For Receiving OTPs & Brevo Sender):**
- **Email:** `algorithmknights877@gmail.com`
- **Password:** `gozonbautista6969`

**2. Admin Panel Login:**
- **URL (Local):** `http://127.0.0.1:3000/admin` *(or your local folder path)*
- **URL (Live/GitHub):** `https://<your-username>.github.io/Membership-QR/admin/`
- **Password:** `admin123`

*(⚠️ Security Reminder: Remember to change `admin123` in the Apps Script Properties before the actual launch.)*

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
- Paste the headers exactly as defined in `code.gs`.

### 2. Apps Script Setup
- Open Extensions > Apps Script.
- Paste the contents of `code.gs`.
- Run the `setup()` function once to format the sheets.
- **Script Properties:** Go to Project Settings > Script Properties and add:
  - `ADMIN_PASSWORD`: `admin123` *(Change for production)*
  - `BREVO_API_KEY`: Your Brevo API key.
  - `SENDER_EMAIL`: `algorithmknights877@gmail.com`

### 3. Brevo Setup
- Create a Brevo account.
- Verify your Gmail address (`algorithmknights877@gmail.com`) as a sender.
- Generate an API key (v3).

### 4. Deployment (Web App)
- Deploy > New Deployment.
- Select type: **Web App**.
- Execute as: **Me**.
- Who has access: **Anyone**.
- Copy the Web App URL (ends in `/exec`) and paste it into `API_URL` in `js/script.js`.
- After changing `code.gs`, update the live app through Deploy > Manage deployments > Edit > New version > Deploy. The existing Web App URL can remain in `API_URL`.

## Important Security & Sustainability Notes
- **Brevo Free Tier:** Limited to 300 emails/day. Monitor this limit during heavy registration days.
- **Admin Link:** Keep the Admin Panel URL (`/admin`) hidden from students. Security is enforced by the Apps Script backend, but hiding the link prevents unnecessary traffic.
- **Session Timeout:** Admin sessions expire after 6 hours of inactivity.