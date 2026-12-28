// Run once after creating the schema: npm run seed
const bcrypt = require('bcryptjs');
const db = require('./db');
const ensureHostelSchema = require('./migrate');
const syncHostelRooms = require('./sync-hostel-rooms');
const syncMessMenu = require('./sync-mess-menu');
const { CAMPUSES } = require('./hostels');

function getDefaultStaffAccounts() {
  try {
    const accounts = JSON.parse(process.env.DEFAULT_STAFF_ACCOUNTS || '[]');
    if (!Array.isArray(accounts)) throw new Error();
    return accounts;
  } catch {
    throw new Error('DEFAULT_STAFF_ACCOUNTS must be a JSON array');
  }
}

async function seedStaffAccounts(db) {
  const accounts = getDefaultStaffAccounts();
  const emails = new Set();

  for (const account of accounts) {
    if (!account || typeof account !== 'object' || Array.isArray(account))
      throw new Error('Each default staff account must be an object');
    const role = account?.role;
    const name = typeof account?.name === 'string' ? account.name.trim() : '';
    const email = typeof account?.email === 'string' ? account.email.trim().toLowerCase() : '';
    const campus = typeof account?.campus === 'string' && CAMPUSES.includes(account.campus)
      ? account.campus
      : null;
    const password = account?.password;

    if (!['warden', 'admin'].includes(role) || !name || name.length > 100 ||
        /^(verified full name|replace with)/i.test(name) ||
        email.length > 40 || !/^[a-z0-9]+(?:[._-][a-z0-9]+)*@rgukt\.ac\.in$/.test(email) ||
        (role === 'warden' && !campus) ||
        (account.campus && !campus) ||
        typeof password !== 'string' || password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) {
      throw new Error('Each default staff account needs a verified name, valid @rgukt.ac.in email, warden campus where applicable, and password of 8-72 UTF-8 bytes');
    }
    if (emails.has(email)) throw new Error(`Duplicate default staff email: ${email}`);
    emails.add(email);

    const [matches] = await db.query(
      'SELECT id,role FROM users WHERE username=? OR LOWER(email)=?',
      [email, email]);
    if (matches.length) {
      if (matches.length > 1 || matches[0].role !== role)
        throw new Error(`A conflicting account already uses ${email}`);
      continue;
    }

    await db.query(
      "INSERT INTO users (role,name,username,password_hash,account_status,campus,email) VALUES (?,?,?,?,'pending',?,?)",
      [role, name, email, await bcrypt.hash(password, 10), campus, email]);
    console.log(`Added configured ${role} account ${email} as pending Admin approval`);
  }

  if (!accounts.length)
    console.warn('No default staff accounts were seeded. Configure verified RGUKT staff names and credentials in DEFAULT_STAFF_ACCOUNTS.');
}

(async () => {
  await ensureHostelSchema(db);
  await syncHostelRooms(db);
  await syncMessMenu(db);

  const [[{ n }]] = await db.query('SELECT COUNT(*) n FROM users');
  await seedStaffAccounts(db);
  const hash = p => bcrypt.hashSync(p, 10);
  if (n > 0) {
    await db.query(
      "UPDATE users SET password_hash=? WHERE role='student' AND enrollment_no IN ('N220001','N220002','N220003','N220004') AND password_hash IS NULL",
      [hash('student123')]);
    await db.query(
      "UPDATE users SET gender=CASE enrollment_no WHEN 'N220003' THEN 'Female' ELSE 'Male' END WHERE role='student' AND enrollment_no IN ('N220001','N220002','N220003','N220004') AND gender IS NULL");
    console.log('Database already seeded. Added missing configured staff accounts and the demo student password where needed.');
    return process.exit();
  }

  for (const [name, enr, gender] of [
    ['Ramesh Kumar', 'N220001', 'Male'],
    ['P. Sai Kiran', 'N220002', 'Male'],
    ['M. Anusha', 'N220003', 'Female'],
    ['K. Naveen', 'N220004', 'Male']
  ])
    await db.query(`INSERT INTO users (role,name,enrollment_no,password_hash,dob,gender,campus,academic_year,branch,email,phone)
      VALUES ('student',?,?,?,'2005-05-15',?,'RGUKT Nuzvid','PUC-1','CSE',?,'9876543210')`,
    [name, enr, hash('student123'), gender, enr.toLowerCase() + '@rgukt.in']);

  const [[demoRoom]] = await db.query(
    "SELECT id FROM rooms WHERE campus='RGUKT Nuzvid' AND hostel_name='Boys Hostel 1 (Provisional)' AND room_no='GF-001'");
  await db.query("UPDATE users SET room_id=? WHERE enrollment_no='N220001'", [demoRoom.id]);
  await db.query('UPDATE rooms SET occupied=1 WHERE id=?', [demoRoom.id]);
  const sid = e => `(SELECT id FROM users WHERE enrollment_no='${e}')`;
  await db.query(`INSERT INTO outpasses (student_id,reason,from_date,to_date,destination,contact,status,created_at) VALUES
    (${sid('N220001')},'Home visit','2026-10-20','2026-10-23','Vijayawada','9876543210','Pending','2026-10-16 10:00:00'),
    (${sid('N220002')},'Medical','2026-10-17','2026-10-18','Nuzvid Hospital','9876543211','Pending','2026-10-16 09:00:00'),
    (${sid('N220003')},'Personal work','2026-10-18','2026-10-19','Eluru','9876543212','Pending','2026-10-16 08:00:00')`);
  await db.query(`INSERT INTO complaints (student_id,category,subject,description,status,created_at) VALUES
    (${sid('N220004')},'Electrical','Fan not working','The ceiling fan in my room has stopped working.','Open','2026-10-15 18:00:00'),
    (${sid('N220001')},'Cleaning','Corridor cleaning','Corridor on floor 2 needs cleaning.','Resolved','2026-10-08 12:00:00')`);

  await db.query(`INSERT INTO notices (title,notice_date) VALUES
    ('JSW Group - Graduate Engineer Trainee Recruitment Drive 2027','2026-10-15'),
    ('PUC-I Semester-II Examination Results','2026-10-15'),
    ('E1/E2 Semester-II Examination Results','2026-10-14'),
    ('RGUKT - Hostel Allotment Information','2026-10-10'),
    ('Academic Calendar for 2026-27','2026-10-05')`);

  console.log('Seeded demo students. Staff accounts are created only from verified DEFAULT_STAFF_ACCOUNTS entries.');
  process.exit();
})().catch(e => { console.error(e); process.exit(1); });
