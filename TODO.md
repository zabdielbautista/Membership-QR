- [✅] Create Google Sheet for Database
- [✅] Setup Pending Registrations, Official Members, and Admin Logs tabs
- [✅] Setup Apps Script project and connect to Google Sheet
- [✅] Store Brevo API key securely in Script Properties
- [✅] Make public student registration form
- [✅] Add mobile-friendly UI for QR code scanning
- [✅] Add Course dropdown and input validations
- [✅] Connect form submission to Apps Script backend
- [✅] Add auto-capitalization logic on form data (except email)
- [✅] Add duplicate check function for Name and Email
- [✅] Show "You are already registered." on duplicate error
- [✅] Add Student Email OTP Verification (to prevent fake emails)
- [✅] Create Admin Panel page
- [✅] Add admin authentication/login screen
- [✅] Add Admin 2FA (Email OTP) for extra security
- [✅] Prevent normal users from accessing Admin Panel links (Server-side token validation)
- [✅] Make pending registrations table for Admin
- [✅] Add Merch Purchase confirmation checkbox for Admin
- [✅] Add Approve button (Save to Members + Send Email)
- [✅] Add Reject button
- [✅] Create Gmail sender for Brevo and verify it
- [✅] Write UrlFetchApp function to trigger Brevo API email
- [✅] Send automated "Officially Registered" confirmation email
- [✅] Add "Resend Email" feature in Admin Panel for failed emails
- [ ] Test full flow from form submission to approval (Live Test)
- [ ] Test duplicate prevention and error messages (Live Test)
- [ ] Test Brevo email delivery (free tier limit 300/day)
- [ ] Deploy web app (Final Production URL)
- [ ] Generate and test QR code
- [ ] Final production check before launch

**Notes for next cycle:**
- The system is reusable for every membership cycle.
- Monitor Brevo limits (300 emails/day) if there is a high volume of students.
- Do not expose the Admin Dashboard URL; keep it hidden.
- Ensure `ADMIN_PASSWORD` and `SENDER_EMAIL` are set in Apps Script properties.

//notes
[✅] change logo/favicon to ICSO
[✅] change title/headings to "ICSO MEMBERSHIP FORM"
[✅] change UI/Buttons scale (Make it smaller for better fitting on screen)
[✅] Make the notifications/approval to REALTIME no need to refresh
[✅] Change email sender name to ICSO
[✅] Make 2 more admin accounts for (marcusgozon9303@gmail.com, sairon991@gmail.com, )
[✅] compute email sent per day estimated
[✅] separate the email sender for email confirmation and welcome to ICSO email
