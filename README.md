# RGUKT Hostel Portal
HTML/CSS/JS frontend · Node.js + Express backend · MySQL database

## Setup
1. Start MySQL and run `mysql -u root -p < database/schema.sql` from the project root. This creates the schema without deleting existing data.
2. In `backend`, install dependencies with `npm install` and copy `.env.example` to `.env`. Set `DB_PASSWORD`, replace `JWT_SECRET` with a long, random value, and set `DEFAULT_ADMIN_PASSWORD` and `DEFAULT_WARDEN_PASSWORD` to the requested demo passwords before the first start. These local environment variables are not included in frontend code or the committed example.
3. Start the server from `backend` with `npm start`. At startup it adds any missing catalog rooms without resetting room occupancy, applies any missing user-column and uniqueness-index migrations, and initializes the two default staff accounts. To add demo student accounts, run `npm run seed`; the seed is safe to rerun.
4. Open **http://localhost:3000**. Express serves `frontend/index.html` and its `/api` requests from the same origin; do not open the HTML files directly from disk.

The backend checks the MySQL connection before accepting requests. Check **http://localhost:3000/api/health** for its database connection status.

Students can create an account from **register.html**. Registration stores student details, gender and a bcrypt-hashed password in the `users` table; enrollment numbers must be unique. Students sign in with their enrollment number and password. Gender is collected during registration and is not editable in the student profile; contact an administrator if an existing account is missing required room-eligibility data. Staff sign in with their RGUKT email address or username; public staff registrations require administrator approval before login.

Wardens and admins can request an account using **warden-register.html** and **admin-register.html**. Staff IDs, usernames and email addresses are unique; passwords are bcrypt-hashed. Warden hostel assignments are loaded from the existing campus hostel catalog. Warden registrations are always pending until an existing active Admin approves or rejects them under **Staff Registrations** in the Admin Dashboard. Public Admin requests are accepted only after an active Admin exists, and remain pending until an existing Admin approves them. Public registration never activates an Admin account. Login and every protected API request verify the user's current database role and active status; the dashboard also loads the authenticated user's role from the backend before rendering role-specific navigation.

### Default Admin and Warden accounts

Normal backend startup initializes these accounts in the existing `users` table when their exact identities are absent:

| Role | Name | Email | Username | Initial status |
|---|---|---|---|---|
| Admin | Ramesh | `Ramesh@rgukt.ac.in` | `rgukt_admin01` | Active |
| Warden | Vimala | `vimala@rgukt.c.in` | `vimala_warden01` | Active |

Before the first startup, set `DEFAULT_ADMIN_PASSWORD` and `DEFAULT_WARDEN_PASSWORD` in the local `backend/.env` to the requested demo passwords. The initializer bcrypt-hashes both values and inserts the accounts in one transaction; it does not store plain-text passwords. It is idempotent: on later starts, it recognizes the same Active accounts and leaves their password hashes untouched. A conflicting account identity causes initialization to fail rather than changing an existing account's role, status, or password.

Vimala is assigned to the existing catalog entry **RGUKT Nuzvid — Girls Hostel 1 (Provisional)**. Confirm this provisional assignment with the campus before using it for real operations.

Do not commit local `.env` credentials. These are development/demo credentials; before any real deployment, configure strong, unique passwords and a production-grade `JWT_SECRET` before first initialization. Changing the environment password after the account exists does not reset its stored password.

Start or restart from the project root with:

```powershell
Set-Location .\backend
npm start
```

Open **http://localhost:3000/login.html**, choose **Admin Login**, and sign in as `rgukt_admin01` or `Ramesh@rgukt.ac.in`; the existing login flow redirects to the role-aware dashboard after successful authentication. To test Vimala, choose **Warden Login** and sign in as `vimala_warden01` or `vimala@rgukt.c.in`. Both use the passwords configured locally in `backend/.env`. The shared dashboard obtains the authenticated role from the backend, while protected API routes enforce role and Active status on every request.

Public Admin registrations remain Pending for approval by an existing active Admin. New Warden registrations also remain Pending until an Admin approves or rejects them from **Staff Registrations** in the Admin Dashboard. These defaults are the only accounts activated automatically by startup; Student Login behavior is unchanged.

Registration and room eligibility use PUC-1 (1st Year), PUC-2 (2nd Year), ENG-1 (3rd Year), ENG-2 (4th Year), ENG-3 (5th Year), and ENG-4 (6th Year). Room numbers include their floor code, for example GF-001, FF-001, 2F-001, and 3F-001, and run through 150 on each floor. The RK Valley catalog follows the supplied Kundu, Chitravathi, BH1 and BH2 rules. Room counts not supplied by the campus are provisional. Ongole BH1 follows the supplied PUC-1/PUC-2/ENG-1 rule; other campus hostel names and room details, including the Old Campus girls' hostels shown in the prototype, are placeholders to verify with each campus hostel office before real allotments.

The weekly mess menu is a sample, not an official RGUKT menu. Startup fills missing days and replaces only the portal's previous generic sample entries; custom menu entries saved by a warden are preserved. Wardens and admins can edit each meal from the Mess Management page.

### Verified staff account seeding

For additional staff identities explicitly provisioned by a trusted system operator, `DEFAULT_STAFF_ACCOUNTS` remains available in `backend/.env` as a JSON array, for example:

```json
[{"role":"warden","name":"Verified Full Name","email":"wardenname@rgukt.ac.in","campus":"RGUKT Nuzvid","password":"choose-a-strong-password"},{"role":"admin","name":"Verified Full Name","email":"adminname@rgukt.ac.in","password":"choose-another-strong-password"}]
```

Replace the example names, email addresses and passwords with verified staff details; the placeholder names are deliberately rejected by the seed script. Provide the warden's campus and set unique strong passwords. Then run `npm run seed` from `backend`. Passwords are bcrypt-hashed before storage, rerunning the seed will not duplicate an account, and seed credentials are never exposed in the frontend. These additional seeded staff accounts are Pending and require Admin approval; startup-created Ramesh and Vimala accounts are the only automatically active defaults.

The backend applies the hostel, staff-registration, and room-key schema migrations automatically at startup without deleting existing records. New databases should still be created with `database/schema.sql` before running the seed.

## Your images (optional, put in frontend/images/)
- logo.png is already included (frontend/images/logo.png). Replace it to change the logo.
- about-campus.jpg is the campus photo supplied for the About page.
The page background is loaded from Unsplash (needs internet).

## Demo login
- Student: N220001 / `student123`

The seed command assigns `student123` only to the sample student accounts whose password has not yet been set.
