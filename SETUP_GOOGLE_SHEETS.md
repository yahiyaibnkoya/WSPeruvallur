# Google Sheets + Apps Script Setup Guide (Halava 3.0)

Follow these step-by-step instructions to create the **Halava 3.0 – Registrations** spreadsheet, deploy the Apps Script Web App with two-way sync triggers, and connect it to your Vercel project.

---

## Step 1: Create the Google Spreadsheet

1. Go to [Google Sheets](https://sheets.google.com) and sign in with the Google account you want to manage registrations from.
2. Click **Blank spreadsheet**.
3. Rename the spreadsheet (top-left title) to:
   **`Halava 3.0 – Registrations`**

---

## Step 2: Add the Apps Script Code

1. Inside the spreadsheet, click **Extensions → Apps Script** in the top menu.
2. Delete any default `myFunction()` code inside `Code.gs`.
3. Copy the entire contents of `google-apps-script/Code.gs` from this repository and paste it into `Code.gs`.
4. Click the **Save** icon (or press `Ctrl + S`). Name the project **`Halava 3.0 Backend`**.

---

## Step 3: Set the Shared API Secret (`APPS_SCRIPT_SECRET`)

1. Choose a strong random secret string (for example, 32+ random characters — you will use this exact same value in both Apps Script and Vercel).
2. In the Apps Script editor, click the **Project Settings** gear icon on the left sidebar.
3. Scroll down to **Script Properties** and click **Add script property**.
4. Enter:
   - **Property:** `APPS_SCRIPT_SECRET`
   - **Value:** *(paste your strong random secret)*
5. Click **Save script properties**.

---

## Step 4: Initialise Sheet Headers & Two-Way Sync Triggers

1. Switch back to the **Editor** (`</>` icon on the left sidebar).
2. In the top toolbar dropdown (next to **Debug**), select **`initializeSpreadsheetAndTriggers`**.
3. Click **Run**.
4. Google will ask for permissions:
   - Click **Review permissions** → choose your Google account.
   - If you see *"Google hasn't verified this app"*, click **Advanced → Go to Halava 3.0 Backend (unsafe) → Allow**.
5. Once complete, return to your Google Sheet tab: you will see **`Halava 3.0 – Registrations`** created automatically with all 11 column headers formatted in Wisdom Students red (`#ED1C24`), plus hidden `_Settings` and `_SyncMeta` helper tabs and `onEdit` / `onChange` two-way sync triggers installed.

---

## Step 5: Deploy as a Web App

1. In the Apps Script editor, click **Deploy → New deployment** (top right).
2. Click the gear icon next to **Select type** and choose **Web app**.
3. Configure:
   - **Description:** `Halava 3.0 Registrations API v1`
   - **Execute as:** `Me` *(your Google account)*
   - **Who has access:** **`Anyone`** *(required so Vercel's server can call the endpoint; requests are still protected by `APPS_SCRIPT_SECRET`)*
4. Click **Deploy**.
5. Copy the **Web app URL** (it ends in `/exec`).

---

## Step 6: Connect to Your Vercel Project

1. Open your project (`wsperuvallur`) in the [Vercel Dashboard](https://vercel.com/dashboard).
2. Go to **Settings → Environment Variables**.
3. Add the following two **Sensitive** environment variables (for **Production**, **Preview**, and **Development**):
   - **`APPS_SCRIPT_URL`**: the Web App `/exec` URL from Step 5.
   - **`APPS_SCRIPT_SECRET`**: the exact same secret string you saved in Step 3.
   *(Note: `ADMIN_MOBILE`, `ADMIN_PIN`, and `SESSION_SECRET` are already configured on Vercel.)*
4. Go to **Deployments** in Vercel and click **Redeploy** on the latest deployment (or push a commit) so the new environment variables take effect.

---

## How Two-Way Synchronisation Works & Practical Limitations

### Architecture
- **Google Sheet as Canonical Store**: All registrations and the `OPEN` / `CLOSED` registration status live in Google Sheets (`Halava 3.0 – Registrations`, `_Settings`, and `_SyncMeta`), accessed exclusively via Vercel's authenticated serverless API routes (`/api/*`).
- **Website → Google Sheet**: Public registrations and Admin panel additions, edits, and deletions call Vercel API routes which validate inputs server-side and immediately write to Google Sheets under `LockService`.
- **Google Sheet → Website**:
  - Manually adding or editing rows in Google Sheets fires `onSheetEdit` / `onSheetChange` triggers, automatically generating a unique `Registration ID` (`HAL3-XXXXXX`) and IST timestamp if missing, and incrementing the row's `Version` in `_SyncMeta`.
  - The Admin Panel fetches live from Google Sheets on load, polls automatically every 15 seconds while open, and provides a **Sync Now** button—so additions, edits, and deletions made directly in Google Sheets appear on the website automatically.
- **Conflict Prevention**: Admin edits send the row's loaded `version` (`expectedVersion`). If the row was edited directly in Google Sheets after the Admin Panel loaded it, the backend rejects the stale overwrite (`HTTP 409`) and prompts the admin with the latest Sheet data.

### Limitations to Keep in Mind
- **Sync Latency**: Direct edits made inside Google Sheets appear in an already-open Admin Panel within up to ~15 seconds (auto-poll interval) or immediately upon clicking **Sync Now** / refreshing.
- **Google Apps Script Quotas**: Standard free Google accounts allow ~20,000 URL fetches/day and up to 30 concurrent executions, which easily supports zonal student registrations, though rapid bulk imports of hundreds of rows at once are best done in smaller batches.
- **Pasting Rows Without Registration IDs**: When you paste rows directly into Google Sheets without a `Registration ID`, either `onSheetChange` or the next Admin Panel sync will automatically assign permanent `HAL3-XXXXXX` IDs. Avoid manually changing an existing row's `Registration ID` in the Sheet, as it serves as the permanent record key.
