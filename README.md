# The Spartan Booster Club Website

A red, blue and white Spartan-themed website with an easy admin back end.

**Public site (`index.html`)**: Home & About Us with banner, Shop (Zelle, local pickup, live stock counter), Events, Polls & Sign-ups, Feedback and Contact Us.

**Admin back end (`admin.html`)**: sign in with a username and password to:
- add and edit swag (name, price, description, sizes, photos) and set how many you have
- see orders, mark them Paid or Picked up, or cancel them (cancelling puts the items back in stock)
- add events and see RSVPs
- create polls and volunteer sign-ups and see the combined results
- read feedback (with average rating) and contact messages
- download any list as a spreadsheet (CSV)
- change the banner, About Us text, Zelle info, contact info, and turn tabs on or off

Visitors can **submit** answers, but only signed-in admins can **see** results.

---

## Right now: demo mode

Until the database is connected, the site runs in **demo mode**. Everything works and you can click through all of it, but changes are saved only in the browser you're using. That makes it good for trying things out, but not for real customers yet.

- Admin page: `admin.html` (there's also a small "Admin" link at the bottom of every page)
- Username: `thespartanboosterclub`
- Password: the one you chose

---

## Part 1: Files in this repository

| File | What it is |
|---|---|
| `index.html` | The public website |
| `admin.html` | The admin back end |
| `style.css` | Colors and fonts |
| `data.js` | Saves and loads data (works in demo mode and live mode) |
| `admin-tools.js` | The editing tools (only loads for signed-in admins) |
| `config.js` | **The only file you edit to go live** (Part 2) |
| `setup.sql` | Builds the database and its security rules (Part 2) |

The repository is **private**, so only you can see the code.

---

## Part 2: Connect the free database (about 10 minutes)

The database keeps orders, stock counts, poll answers, photos and the admin login. It uses **Supabase**, which has a free plan.

1. Go to https://supabase.com, click **Start your project**, and sign up with the **club's email**.
2. Click **New project**. Name it `spartan-boosters`, create a database password (save it somewhere safe), pick the region closest to you, and click **Create**. Wait about 2 minutes.
3. Left menu: **SQL Editor → New query**. Open `setup.sql` from this repository, copy everything, paste it in, and click **Run**. It should say "Success".
4. Create the admin login. Go to **Authentication → Users → Add user → Create new user**:
   - Email: `thespartanboosterclub@spartanboosterclub.org` (this is just a login name, so no email is sent)
   - Password: your admin password
   - Check **Auto Confirm User**, then click **Create user**
5. Recommended: under **Authentication → Sign In / Providers**, turn **off** "Allow new users to sign up".
6. Get your two keys from **Project Settings → API** (or the **Connect** button):
   - **Project URL** (looks like `https://abcdefgh.supabase.co`)
   - The **anon / publishable** key. Do **not** use the `service_role` or secret key.
7. In this GitHub repository, open `config.js`, click the ✏️ pencil, paste the two values between the quotes on the `SUPABASE_URL` and `SUPABASE_KEY` lines, and click **Commit changes**.

That's it: the yellow "demo mode" bar disappears, and everything is now saved for real.

> **Tip:** your admin password was typed into a chat while building this site. When you go live, consider choosing a new one in step 4.

### Adding more admins
1. In Supabase, go to **Authentication → Users → Add user**. Use an email like `jordan@spartanboosterclub.org`, set a password, and check **Auto Confirm User**.
2. Go to **Table Editor → admins → Insert row** and add that same email.
3. They sign in with username `jordan`.

To remove someone, delete their row from the **admins** table.

---

## Part 3: Publish the website (only when you're ready)

The site stays **unpublished** until you do this.

1. In this repository, go to **Settings → Pages**.
2. Under "Branch", pick **main** and **/ (root)**, then click **Save**.
3. After 1–2 minutes GitHub shows your address, like `https://YOUR-USERNAME.github.io/spartan-booster-club/`.

> **Note:** on a free GitHub account, GitHub Pages only works if the repository is **public**. If Pages won't turn on, either change the repository to public (**Settings → General → Danger Zone → Change visibility**) or use a paid GitHub plan. Nothing secret is stored in these files, because the database rules keep your data safe.

Want your own address like `www.spartanboosters.org`? Buy the domain (about $12 a year), then add it under **Settings → Pages → Custom domain**.

---

## Using the admin page

- **Sign in** at `admin.html`. You land on the real website with **Editing ON**. Every outlined word can be clicked and retyped, and it saves when you click away. Click the logo or **Change banner picture** to upload new ones. Use **☰ Tabs & menu** to rename or hide tabs. Turn **Editing OFF** to see the site the way visitors do.
- **Edit buttons on the site:** every shop item, event, poll and person has an **✏️ Edit** button, and each section has **＋ Add**.
- **Item choices:** in an item's editor, set "Customers pick a..." to **Size**, **Team**, **Color** or anything else, then list the choices. Click 📷 next to a choice to give it its own photo. When a shopper picks that choice, the picture changes.
- **Tabs (who owes):** in the Dashboard, go to **Tabs** → **Upload Excel sheet**. Row 1 should say **Team, Name, Price** (a separate First and Last name column works too). Pick **Replace the whole list** or **Add to the current list**. On the website, people go to **Shop → Tabs** and type at least 3 letters of their name to see what they owe. Use **Mark paid** when someone pays.
- **Contact Us:** board members and team reps are edited right on the Contact Us page.
- **Add swag:** Shop items → **＋ Add swag item** → fill it in → **Upload photos** → **Save item**.
- **Stock:** use the **−** and **+** buttons next to each item. The website counts down as people order. At 0 it shows **Out of stock**, or **Preorder** if you turned preorders on for that item.
- **Orders:** when a Zelle payment shows up, change the order to **Paid**. When they pick it up, mark it **Picked up**. If someone never pays, click **Cancel order** to put the items back in stock.
- **Results:** Polls & Sign-ups shows bar charts. Click **See all answers** for names, and download a spreadsheet from there.
- Every save goes live right away. There's no separate publish button.

## Good to know
- Stock is held as soon as someone places an order, before payment arrives. Cancel unpaid orders to free those items up.
- There's one stock count per item, not one per choice.
- **Tabs privacy:** anyone can search a name and see that person's balance. Only put names on the list that families are OK showing.
- Sold-out items and past events stay on the site automatically (marked "Out of stock" or moved to "Past events").
