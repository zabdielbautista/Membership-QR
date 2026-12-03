Web-Based System Overview
User Flow
We will pre-register students beforehand.

We provide a QR code for students to scan.

Scanning the QR code directs students to a form they need to fill out.

After submitting the form, their registration must be approved by us through the Admin Panel.

Once approved:

Their data is saved to Google Sheets.

They receive an email confirming that they are officially registered as a member.

Admin Panel
The Admin Panel is used for approval of student registrations.

Students are required to purchase at least 1 merch item before their membership can go through and be saved to the database.

On the actual membership day, we will simply approve their registration after they make their purchase.

Sustainability and Security Considerations
I thought this could be a sustainable website, so every membership cycle can just use this system.

Brevo’s free tier allows up to 300 emails per day.

It should work even with a regular Gmail account.

Security measures should also be included.

Normal users should not be able to access our Admin Dashboard links.

Tech Stack / Tools Planned
HTML5

CSS

JavaScript

Google Apps Script – for the backend and database via Google Sheets, so data goes directly there

Brevo – email sender tool for automated confirmation emails sent to students once they are officially members

--NOTES--

Add a function in Google Apps Script to prevent duplicate names and Gmail addresses.

It should display the script/message: “You are already registered.”

Data in Google Sheets should be automatically capitalized, except for email addresses.

Required data in the form:

Full name
Year level
Section
Course (Dropdown)
Valid Email
