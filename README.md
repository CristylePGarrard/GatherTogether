## About GatherTogether 🌈

Making plans with people shouldn't be harder than the event itself!

GatherTogether is a simple, playful way to find a time that works for everyone. Create an event, invite your friends, and let everyone share when they're available. No accounts or complicated sign-ups required for guests — just a link, a few clicks, and a little less scheduling chaos.

Whether you're planning a birthday party, game night, dinner with friends, or your next big get-together, GatherTogether helps bring everyone onto the same page.

**Less back-and-forth. More getting together.** 💜

# 🚀 Set Up Your Own GatherTogether

Ready to bring people together? Let's get your own copy of GatherTogether up and running!

You'll need a Google account, a GitHub account, and about **30 minutes**. No fancy infrastructure or paid services required. We'll use Google Sheets to store your event data, Google Apps Script to power the API, and GitHub Pages to host the website.

> 🌸 **The game plan:** Create your spreadsheet → Set up Apps Script → Configure your credentials → Deploy your API → Connect your website.

---

## ⏱️ Step 1: Create your Google Spreadsheet (5 minutes)

This is where GatherTogether keeps track of events, dates, guest responses, and availability.

1. Open [Google Sheets](https://sheets.google.com).
2. Create a new blank spreadsheet.
3. Give it a name, such as `My GatherTogether Data`.
4. Create four tabs at the bottom of the spreadsheet. Name them **exactly** as shown below. Capitalization matters!

| Tab name | What it stores |
|---|---|
| `Events` | Your events and their settings |
| `TimeOptions` | The possible dates for each event |
| `Responses` | Guest names and submitted responses |
| `Availability` | Individual availability time ranges |

### Add your column headers

Each tab needs a header row in Row 1. Copy these headers into the first row of the matching tab.

**📅 Events**

```text
event_id | title | description | timezone | status | created_at | updated_at | public_results_enabled
```

**🗓️ TimeOptions**

```text
option_id | event_id | event_date | label | created_at
```

**💌 Responses**

```text
response_id | event_id | name | comments | edit_token_hash | created_at | updated_at
```

**⏰ Availability**

```text
availability_id | response_id | option_id | available_start | available_end
```

Each header must be in its own column. You can paste the pipe-separated headers into a row and use **Data → Split text to columns**, or paste the individual header names into their respective cells.

A few important notes:
- Keep the spelling and capitalization exactly as shown.
- Don't add extra columns in the middle of these headers.
- Don't rename the tabs.
- Leave the remaining rows empty. The app will fill them in as people submit responses.
- The `public_results_enabled` column controls whether guests can see anonymous availability summaries.

### 🔎 Find your Spreadsheet ID

You'll need this in the next step.

Look at your spreadsheet's URL. It will look something like this:

```text
https://docs.google.com/spreadsheets/d/ABC123YOURSPREADSHEETID456/edit
```

The Spreadsheet ID is the long string between `/d/` and `/edit`.

Copy that value and keep it handy.

**A quick clarification:** You may also see a `gid` value in the URL when you select a tab. That's the individual tab's ID. GatherTogether does not need that value. It uses the Spreadsheet ID and the exact tab names above.

---

## ⚙️ Step 2: Create your Google Apps Script project (5 minutes)

Now let's give your spreadsheet a little brain! 🧠

1. Open your new Google Spreadsheet.
2. Select **Extensions → Apps Script**.
3. A new Apps Script project will open.
4. Give the project a name, such as `GatherTogether API`.

### Add the GatherTogether scripts

In your GitHub repository, open the `google-apps-script` folder.

You'll find these five files:

- `Code.gs`
- `Config.gs`
- `Events.gs`
- `Responses.gs`
- `Validation.gs`

For each file:

1. Open the matching file in GitHub.
2. Copy its entire contents.
3. Return to your Apps Script project.
4. Create a script file using the **+** button next to Files.
5. Name it exactly as the repository file, without the `.gs` extension.
6. Paste the copied code into that file.
7. Save your changes.

Repeat until all five files have been added.

**Important:** Keep the scripts separate. Don't paste all five files into one script file, and don't rename the functions or variables.

---

## 🔐 Step 3: Configure your credentials (5 minutes)

Time to connect your spreadsheet and create your private organizer access key!

In your Apps Script project:

1. Click the **Project Settings** gear icon on the left.
2. Find the **Script Properties** section.
3. Click **Add script property**.

Add these two properties:

| Property | Value |
|---|---|
| `SPREADSHEET_ID` | The Spreadsheet ID you copied earlier |
| `ADMIN_TOKEN` | Your own secret organizer password |

### Create your admin password

Choose a long, random, hard-to-guess password. This is your private organizer access key.

You'll use it when logging into your GatherTogether organizer dashboard.

A few security reminders:
- Never put your actual `ADMIN_TOKEN` inside your JavaScript or Apps Script source code.
- Never commit your admin password, edit tokens, or other private credentials to GitHub.
- Don't share your Script Properties screenshot or configuration with anyone.
- Use a unique password that you don't use anywhere else.

The app reads these values securely from Google Apps Script's Script Properties. They don't need to be written into the public repository.

Click **Save script properties** when you're finished.

---

## 🎉 Step 4: Create your first event (3 minutes)

Your spreadsheet and API are almost ready!

The repository includes a helper function called `seedBirthdayEvent()` in `Events.gs`.

1. Return to the Apps Script editor.
2. Select `seedBirthdayEvent` from the function dropdown.
3. Click **Run**.
4. Google may ask you to authorize the script. Review the permissions and authorize it.

This creates a starter event with the ID:

```text
birthday-2026
```

It also creates the initial event information in your `Events` tab.

You can edit the event's title, description, timezone, and status directly in the spreadsheet.

For example:

| Field | Example |
|---|---|
| event_id | birthday-2026 |
| title | Birthday Hangout |
| description | Let's find a time to celebrate! |
| timezone | America/Denver |
| status | open |
| public_results_enabled | FALSE |

### Add your candidate dates

Open the `TimeOptions` tab and add one row for each date you want guests to consider.

Use this format:

| option_id | event_id | event_date | label | created_at |
|---|---|---|---|---|
| opt_001 | birthday-2026 | 2027-01-15 | Friday | Current date/time |
| opt_002 | birthday-2026 | 2027-01-16 | Saturday | Current date/time |

A few things to remember:
- Every `option_id` must be unique.
- The `event_id` must match your event.
- Dates must use `YYYY-MM-DD` format.
- The label is optional and is displayed as a friendly date description.

You can add as many candidate dates as you need!

---

## 🚀 Step 5: Deploy your API (5 minutes)

Now we'll publish your Google Apps Script project as a web app.

1. In Apps Script, click **Deploy → New deployment**.
2. Click the gear icon and select **Web app**.
3. Configure the deployment:

| Setting | Select |
|---|---|
| Description | GatherTogether API |
| Execute as | Me |
| Who has access | Anyone |

4. Click **Deploy**.
5. Complete any authorization prompts.
6. Copy the **Web app URL**.

It should look something like:

```text
https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec
```

Keep this URL handy. Your website will use it to communicate with your spreadsheet.

### Test your API

Open your Web App URL in a browser.

You should receive a response indicating that GatherTogether is healthy and connected to your spreadsheet.

If you see an error about missing spreadsheet tabs or properties, double-check Steps 1 and 3.

---

## 🌐 Step 6: Connect your website (5 minutes)

Let's point your website toward your new API!

In your cloned repository, open:

```text
js/api.js
```

At the top of the file, find:

```javascript
const API_BASE_URL =
  'YOUR_CURRENT_API_URL';
```

Replace the URL with the Web App URL you copied in Step 5.

**Next, configure your event ID.**

Open:

```text
js/availability.js
```

Find the default event ID near the top:

```javascript
const EVENT_ID =
  new URLSearchParams(window.location.search).get('event_id')
  || 'birthday-2026';
```

Replace `birthday-2026` with your own event ID.

Then open:

```text
js/admin.js
```

Find the matching default event ID and update it to the same value.

Save your changes.

### 🌈 Publish with GitHub Pages

If you haven't already:

1. Push your cloned repository to your own GitHub account.
2. Open your repository's **Settings → Pages**.
3. Under Build and deployment, select **Deploy from a branch**.
4. Choose your `main` branch and the `/ (root)` folder.
5. Save.

GitHub will provide your website URL once the deployment finishes.

Your guest page and organizer dashboard will be available at:

```text
https://YOUR-USERNAME.github.io/YOUR-REPOSITORY/
```

Organizer dashboard:

```text
https://YOUR-USERNAME.github.io/YOUR-REPOSITORY/admin/
```

---

## 💗 Step 7: Test your new GatherTogether (2 minutes)

Before inviting everyone, let's make sure everything is working!

- [ ] Open your guest page.
- [ ] Confirm your event title and description appear.
- [ ] Confirm your candidate dates load.
- [ ] Submit a test response.
- [ ] Check that the response appears in your Google Sheets tabs.
- [ ] Open the organizer dashboard.
- [ ] Log in using your `ADMIN_TOKEN`.
- [ ] Confirm your test response appears.
- [ ] Try the public results setting.

If everything checks out, you're ready to invite your friends!

---

## 🔒 A few important security notes

GatherTogether is designed to keep guest participation simple while protecting organizer information.

- Guests don't need accounts.
- Guest edit links contain private tokens. Anyone with an edit link can update that response, so treat those links like passwords.
- The raw guest edit token is not stored in the spreadsheet; the app stores its hash.
- Organizer credentials belong in Apps Script Script Properties, never in public source files.
- Public results are anonymous aggregate information. Organizers control whether they are visible.
- The Apps Script deployment is publicly reachable so the website can communicate with it. Keep your private data and credentials out of public responses and source code.

**Never commit actual admin passwords, edit tokens, or private deployment credentials to GitHub.** The example values in this guide are placeholders.

---

## ✨ You're all set!

That's it! Your own GatherTogether is ready to help make planning a little easier.

Create an event, share the link, and let the scheduling magic happen.

**Less back-and-forth. More getting together.** 🌈💜

*Made with curiosity, coffee, and a little bit of magic.*