# CivicKural Platform: End-to-End Test Walkthrough

This guide provides a single, high-quality test case and the exact step-by-step workflow to test the entire CivicKural platform—from a citizen reporting an issue, to the staff resolving it, and the admin overseeing it.

---

## The Golden Test Case (Sanitation & Hygiene)

Use these details to get a high Trust Score and a realistic ML-calculated SLA forecast from the Chicago 311 forecasting model.

- **Title:** `Massive rat infestation in restaurant alleyway`
- **Description:** `There is a severe rat infestation behind the main street restaurants. Hundreds of rodents are visible near the open drainage, creating a massive public health hazard.`
- **Category:** `SANITATION_HYGIENE`
- **Location / Address:** `200 E Randolph St, Chicago, IL` *(Must use a Chicago address for the ML model to work correctly)*
- **Photo:** 📸 **CRITICAL:** You *must* upload an image file. Our AI pipeline analyzes image metadata (EXIF) to calculate your Trust Score. No photo = Low Trust Score = Possible Auto-Rejection.

---























## Step 1: The Citizen (Reporting the Grievance)

1. Open the frontend application in your browser (usually `http://localhost:5173`).
2. Log in using the **Citizen** account:
   - **Email:** `citizen@example.com`
   - **Password:** `CivicKural#2026!`
3. Click the **"+" (New Grievance)** button on the dashboard.
4. Copy and paste the details from the "Golden Test Case" above into the form.
5. **Upload an image** (any sample image will do).
6. Click **Submit**.
7. *What to observe:*
   - The AI will process the text (DistilBERT) and forecast a deadline (SLA).
   - Because you attached a photo, you'll receive a high Trust Score, granting you a 15% reduction in the resolution SLA!
   - You will see the issue appear on your "My Reports" feed with a status of `Reported`.

---

## Step 2: The Field Staff (Resolving the Grievance)

Since this issue is categorized under Sanitation, it will be routed to the Sanitation Oversight department. 

1. Log out of the Citizen account, or open an Incognito window.
2. Log in using the **Field Staff** account:
   - **Email:** `rajesh.mod@civickural.gov.in`
   - **Password:** `CivicKural#2026!`
3. Navigate to the **Triage & Dispatch** section (or the main dashboard feed for staff).
4. You should see the `Garbage cart overflowing in alley` issue listed there. Click on it to open the details.
5. **Update Status & Upload Proof:**
   - Change the status to `In Progress` and then to `Resolved`.
   - The system will prompt you to upload **Resolution Proof**. Upload an image showing the "fixed" alley (any image works for testing) and add a resolution note (e.g., *"Alley cleaned and rodent baiting traps installed."*).
6. Submit the resolution.

---

## Step 3: The Admin (Executive Oversight)

1. Log out of the Staff account, or open a third browser window.
2. Log in using the **Municipal Admin** account:
   - **Email:** `admin@civickural.gov.in`
   - **Password:** `CivicKural#2026!`
3. Navigate to the **Admin Control Center / Dashboard**.
4. *What to observe:*
   - You can see the analytics and heatmaps of where issues are being reported.
   - You can view the specific ticket, review the staff's resolution proof, and leave internal admin notes if necessary.
   - You can monitor SLA breaches across all departments.
