const bcrypt = require('bcryptjs');
const { CAMPUSES, HOSTELS } = require('./hostels');

const defaultAccounts = [
  {
    role: 'admin',
    name: 'Ramesh',
    email: 'ramesh@rgukt.ac.in',
    username: 'rgukt_admin01',
    employeeId: 'rgukt_admin01',
    passwordEnv: 'DEFAULT_ADMIN_PASSWORD',
    campus: 'RGUKT Nuzvid',
    hostelName: null,
    designation: 'System Administrator'
  },
  {
    role: 'warden',
    name: 'Vimala',
    email: 'vimala@rgukt.c.in',
    username: 'vimala_warden01',
    employeeId: 'vimala_warden01',
    passwordEnv: 'DEFAULT_WARDEN_PASSWORD',
    campus: 'RGUKT Nuzvid',
    hostelName: 'Girls Hostel 1 (Provisional)',
    designation: 'Warden'
  }
];

async function initializeDefaultStaff(db) {
  for (const account of defaultAccounts) {
    if (!CAMPUSES.includes(account.campus) ||
        (account.hostelName && !HOSTELS.some(hostel =>
          hostel.campus === account.campus && hostel.name === account.hostelName))) {
      throw new Error(`Default ${account.role} account has an invalid campus or hostel assignment.`);
    }
  }

  const connection = await db.getConnection();
  let lockAcquired = false;
  let transactionStarted = false;
  try {
    const [[lock]] = await connection.query(
      "SELECT GET_LOCK('rgukt_hostel_default_staff_init', 10) acquired");
    if (Number(lock.acquired) !== 1)
      throw new Error('Default staff initialization is already running. Try again shortly.');
    lockAcquired = true;
    await connection.beginTransaction();
    transactionStarted = true;

    for (const account of defaultAccounts) {
      const [matches] = await connection.query(
        `SELECT id,role,account_status,username,LOWER(email) email,employee_id
         FROM users
         WHERE username=? OR LOWER(email)=? OR employee_id=?
         FOR UPDATE`,
        [account.username, account.email, account.employeeId]);

      if (matches.length) {
        const exactAccount = matches.length === 1 &&
          matches[0].role === account.role &&
          matches[0].account_status === 'active' &&
          matches[0].username === account.username &&
          matches[0].email === account.email &&
          matches[0].employee_id === account.employeeId;
        if (!exactAccount)
          throw new Error(`A database account conflicts with the configured default ${account.role} identity (${account.email}). Resolve the conflict without replacing existing credentials.`);
        continue;
      }

      const password = process.env[account.passwordEnv];
      if (typeof password !== 'string' || password.length < 8 ||
          Buffer.byteLength(password, 'utf8') > 72) {
        throw new Error(`${account.passwordEnv} must be configured with a password of 8-72 UTF-8 bytes before the default ${account.role} account can be created.`);
      }

      const passwordHash = await bcrypt.hash(password, 10);
      await connection.query(
        `INSERT INTO users
         (role,name,employee_id,username,password_hash,account_status,campus,hostel_name,designation,email)
         VALUES (?,?,?,?,?,'active',?,?,?,?)`,
        [account.role, account.name, account.employeeId, account.username, passwordHash,
          account.campus, account.hostelName, account.designation, account.email]);
      console.log(`Initialized default ${account.role} account ${account.email} as active.`);
    }

    await connection.commit();
    transactionStarted = false;
  } catch (error) {
    if (transactionStarted) await connection.rollback();
    throw error;
  } finally {
    try {
      if (lockAcquired)
        await connection.query("SELECT RELEASE_LOCK('rgukt_hostel_default_staff_init')");
    } finally {
      connection.release();
    }
  }
}

module.exports = initializeDefaultStaff;
