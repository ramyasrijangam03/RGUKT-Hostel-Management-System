const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('./db');
const ensureHostelSchema = require('./migrate');
const syncHostelRooms = require('./sync-hostel-rooms');
const syncMessMenu = require('./sync-mess-menu');
const initializeDefaultStaff = require('./initialize-default-staff');
const { CAMPUSES: campuses, ACADEMIC_YEARS: academicYears, HOSTELS, eligibleHostels } = require('./hostels');

const app = express();
const SECRET = process.env.JWT_SECRET || 'dev_secret_change_me';
if (!process.env.JWT_SECRET && process.env.NODE_ENV === 'production') {
  throw new Error('JWT_SECRET must be set when NODE_ENV=production');
}
if (!process.env.JWT_SECRET) console.warn('Using the development JWT secret. Set JWT_SECRET before deployment.');
app.use(cors());
app.use(express.json({ limit: '100kb' }));
app.use(express.static(path.join(__dirname, '../frontend')));

const wrap = fn => (req, res) => fn(req, res).catch(e => { console.error(e); res.status(500).json({ error: 'Something went wrong on the server' }); });
const auth = (...roles) => async (req, res, next) => {
  let tokenUser;
  try {
    const token = (req.headers.authorization || '').split(' ')[1];
    tokenUser = jwt.verify(token, SECRET);
  } catch {
    return res.status(401).json({ error: 'Please log in again' });
  }

  try {
    const [[account]] = await db.query(
      'SELECT id,role,name,account_status FROM users WHERE id=?',
      [tokenUser.id]);
    if (!account || account.role !== tokenUser.role)
      return res.status(401).json({ error: 'This account is no longer available. Please log in again.' });
    if (account.account_status !== 'active') {
      if (account.role === 'warden' && account.account_status === 'pending')
        return res.status(403).json({ error: 'Your Warden registration is awaiting Admin approval.' });
      if (account.role === 'warden' && account.account_status === 'rejected')
        return res.status(403).json({ error: 'Your Warden registration was rejected. Contact the RGUKT administrator.' });
      return res.status(403).json({ error: 'This account is not active. Contact the system administrator.' });
    }
    if (roles.length && !roles.includes(account.role))
      return res.status(403).json({ error: 'You do not have access to this action' });
    req.user = { id: account.id, role: account.role, name: account.name };
    next();
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Unable to verify your account. Please try again.' });
  }
};
const sendToken = (res, u) => {
  const token = jwt.sign({ id: u.id, role: u.role, name: u.name }, SECRET, { expiresIn: '8h' });
  res.json({ token, user: { id: u.id, role: u.role, name: u.name } });
};
const isIsoDate = value => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};
/* ---------- Auth ---------- */
app.post('/api/auth/register', wrap(async (req, res) => {
  const { name, enrollment, dob, gender, campus, year, branch, email, phone, password, confirmPassword } = req.body || {};
  const cleanName = typeof name === 'string' ? name.trim() : '';
  const cleanEnrollment = typeof enrollment === 'string' ? enrollment.trim().toUpperCase() : '';
  const cleanCampus = typeof campus === 'string' ? campus.trim() : '';
  const cleanYear = typeof year === 'string' ? year.trim() : '';
  const cleanBranch = typeof branch === 'string' ? branch.trim() : '';
  const cleanEmail = typeof email === 'string' ? email.trim() : '';
  const cleanPhone = typeof phone === 'string' ? phone.trim() : '';

  if (!cleanName || cleanName.length > 100 || !/^[A-Z0-9-]{3,20}$/.test(cleanEnrollment) ||
      !isIsoDate(dob) || dob > new Date().toISOString().slice(0, 10) ||
      !['Male', 'Female'].includes(gender) || !campuses.includes(cleanCampus) || !academicYears.includes(cleanYear) ||
      cleanBranch.length > 40 || cleanEmail.length > 100 ||
      (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) ||
      cleanPhone.length > 15 || (cleanPhone && !/^[+0-9(). -]{7,15}$/.test(cleanPhone))) {
    return res.status(400).json({ error: 'Please check your details and complete all required fields with valid values' });
  }
  if (typeof password !== 'string' || password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) {
    return res.status(400).json({ error: 'Password must be at least 8 characters and no more than 72 UTF-8 bytes' });
  }
  if (typeof confirmPassword !== 'string' || password !== confirmPassword) {
    return res.status(400).json({ error: 'Password and confirm password do not match' });
  }

  try {
    const passwordHash = await bcrypt.hash(password, 10);
    await db.query(
      `INSERT INTO users (role,name,enrollment_no,password_hash,dob,gender,campus,academic_year,branch,email,phone)
       VALUES ('student',?,?,?,?,?,?,?,?,?,?)`,
      [cleanName, cleanEnrollment, passwordHash, dob, gender, cleanCampus, cleanYear, cleanBranch || null, cleanEmail || null, cleanPhone || null]);
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'That enrollment number or email is already registered. Please log in instead.' });
    }
    throw error;
  }

  res.status(201).json({ message: 'Registration successful. You can now log in with your details.' });
}));

app.get('/api/auth/hostels', wrap(async (req, res) => {
  const campus = typeof req.query.campus === 'string' ? req.query.campus.trim() : '';
  if (!campuses.includes(campus))
    return res.status(400).json({ error: 'Select a valid campus' });
  res.json([...new Set(HOSTELS.filter(hostel => hostel.campus === campus).map(hostel => hostel.name))]);
}));

app.post('/api/auth/register-staff', wrap(async (req, res) => {
  const { role, name, employeeId, email, phone, campus, hostelName, designation, username, password, confirmPassword } = req.body || {};
  const cleanName = typeof name === 'string' ? name.trim() : '';
  const cleanEmployeeId = typeof employeeId === 'string' ? employeeId.trim() : '';
  const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  const cleanPhone = typeof phone === 'string' ? phone.trim() : '';
  const cleanCampus = typeof campus === 'string' ? campus.trim() : '';
  const cleanHostel = typeof hostelName === 'string' ? hostelName.trim() : '';
  const cleanDesignation = typeof designation === 'string' ? designation.trim() : '';
  const cleanUsername = typeof username === 'string' ? username.trim() : '';
  const employeePattern = /^[A-Za-z0-9][A-Za-z0-9._-]{1,39}$/;
  const usernamePattern = /^[A-Za-z0-9][A-Za-z0-9._-]{2,39}$/;
  const phoneDigits = cleanPhone.replace(/\D/g, '');

  if (!['warden', 'admin'].includes(role))
    return res.status(400).json({ error: 'Select a valid staff role' });
  if (!cleanName || cleanName.length > 100 || !employeePattern.test(cleanEmployeeId))
    return res.status(400).json({ error: 'Enter a full name and a valid employee or admin ID' });
  if (cleanEmail.length > 100 || !/^[a-z0-9._%+-]+@rgukt\.ac\.in$/.test(cleanEmail))
    return res.status(400).json({ error: 'Use a valid RGUKT email address ending in @rgukt.ac.in' });
  if (!/^[+0-9(). -]{7,15}$/.test(cleanPhone) || phoneDigits.length < 10 || phoneDigits.length > 15)
    return res.status(400).json({ error: 'Enter a valid mobile number with 10 to 15 digits' });
  if (!campuses.includes(cleanCampus))
    return res.status(400).json({ error: 'Select a valid RGUKT campus' });

  if (role === 'warden' &&
      (!HOSTELS.some(hostel => hostel.campus === cleanCampus && hostel.name === cleanHostel) ||
       !usernamePattern.test(cleanUsername))) {
    return res.status(400).json({ error: 'Select a hostel at the chosen campus and enter a valid username' });
  }
  if (role === 'admin' && !usernamePattern.test(cleanUsername))
    return res.status(400).json({ error: 'Enter a valid username' });
  if (role === 'admin' &&
      !['Campus Administrator', 'Hostel Administrator', 'System Administrator'].includes(cleanDesignation))
    return res.status(400).json({ error: 'Select a valid administrator designation' });
  if (typeof password !== 'string' || password.length < 8 || Buffer.byteLength(password, 'utf8') > 72)
    return res.status(400).json({ error: 'Password must be at least 8 characters and no more than 72 UTF-8 bytes' });
  if (typeof confirmPassword !== 'string' || password !== confirmPassword)
    return res.status(400).json({ error: 'Password and confirm password do not match' });

  if (role === 'admin') {
    const [[{ activeAdmins }]] = await db.query(
      "SELECT COUNT(*) activeAdmins FROM users WHERE role='admin' AND account_status='active'");
    if (!activeAdmins)
      return res.status(403).json({
        error: 'Public Admin registration is unavailable until the system owner initializes the first verified Admin account.'
      });
  }

  const [[existing]] = await db.query(
    `SELECT id FROM users
     WHERE employee_id=? OR username=? OR LOWER(email)=? LIMIT 1`,
    [cleanEmployeeId, cleanUsername, cleanEmail]);
  if (existing)
    return res.status(409).json({ error: 'That employee ID, username or email is already registered' });

  try {
    await db.query(
      `INSERT INTO users
       (role,name,employee_id,username,password_hash,account_status,campus,hostel_name,designation,email,phone)
       VALUES (?,?,?,?,?,'pending',?,?,?,?,?)`,
      [role, cleanName, cleanEmployeeId, cleanUsername, await bcrypt.hash(password, 10),
        cleanCampus, role === 'warden' ? cleanHostel : null,
        role === 'warden' ? 'Warden' : cleanDesignation, cleanEmail, cleanPhone]);
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY')
      return res.status(409).json({ error: 'That employee ID, username or email is already registered' });
    throw error;
  }

  res.status(201).json({
    message: role === 'warden'
      ? 'Your Warden registration was submitted. You can log in after Admin approval.'
      : 'Your Admin registration was submitted for approval by an existing Admin.',
    role
  });
}));

app.post('/api/auth/student', wrap(async (req, res) => {
  const { enrollment, password } = req.body || {};
  if (typeof enrollment !== 'string' || !enrollment.trim() ||
      typeof password !== 'string' || !password || Buffer.byteLength(password, 'utf8') > 72) {
    return res.status(400).json({ error: 'Please enter your enrollment number and password' });
  }
  const [[u]] = await db.query(
    "SELECT id,role,name,password_hash,account_status FROM users WHERE role='student' AND enrollment_no=?",
    [enrollment.trim().toUpperCase()]);
  if (!u || !u.password_hash || !(await bcrypt.compare(password, u.password_hash))) {
    return res.status(401).json({ error: 'Enrollment number or password is incorrect' });
  }
  if (u.account_status !== 'active')
    return res.status(403).json({ error: 'This account is not active. Contact your administrator for help.' });
  sendToken(res, u);
}));

app.post('/api/auth/staff', wrap(async (req, res) => {
  const { username, password, role } = req.body || {};
  if (!['warden', 'admin'].includes(role) || typeof username !== 'string' || !username.trim() ||
      typeof password !== 'string' || !password || Buffer.byteLength(password, 'utf8') > 72) {
    return res.status(400).json({ error: 'Please enter a valid role, RGUKT email or username, and password' });
  }
  const [[u]] = await db.query(
    'SELECT id,role,name,password_hash,account_status FROM users WHERE (username=? OR LOWER(email)=?) AND role=? LIMIT 1',
    [username.trim(), username.trim().toLowerCase(), role]);
  if (!u || !u.password_hash || !(await bcrypt.compare(password, u.password_hash))) {
    return res.status(401).json({ error: 'Incorrect username or password' });
  }
  if (u.account_status === 'pending')
    return res.status(403).json({
      error: role === 'warden'
        ? 'Your Warden registration is awaiting Admin approval.'
        : 'Your Admin registration is awaiting approval by an existing Admin.'
    });
  if (u.account_status !== 'active')
    return res.status(403).json({
      error: role === 'warden'
        ? 'Your Warden registration was rejected. Contact the RGUKT administrator.'
        : 'This Admin account is not active. Contact the system administrator.'
    });
  sendToken(res, u);
}));

app.get('/api/health', wrap(async (req, res) => {
  await db.query('SELECT 1');
  res.json({ status: 'ok', database: 'connected' });
}));

app.get('/api/me', auth(), wrap(async (req, res) => {
  const [[u]] = await db.query(
    `SELECT u.id,u.role,u.name,u.enrollment_no,u.gender,u.campus,u.academic_year,u.branch,u.email,u.phone,
            r.room_no,r.hostel_name,r.block,r.floor,r.capacity
     FROM users u LEFT JOIN rooms r ON r.id=u.room_id WHERE u.id=?`, [req.user.id]);
  res.json(u);
}));
/* ---------- Public ---------- */
app.get('/api/notices', wrap(async (req, res) => {
  const [rows] = await db.query('SELECT * FROM notices ORDER BY notice_date DESC, id DESC LIMIT 50');
  res.json(rows);
}));
app.get('/api/mess-menu', wrap(async (req, res) => {
  const [rows] = await db.query("SELECT * FROM mess_menu ORDER BY FIELD(day,'Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday')");
  res.json(rows);
}));

/* ---------- Dashboard ---------- */
app.get('/api/dashboard', auth(), wrap(async (req, res) => {
  const { id, role } = req.user;
  if (role === 'student') {
    const [[me]] = await db.query('SELECT r.room_no,r.hostel_name,u.campus FROM users u LEFT JOIN rooms r ON r.id=u.room_id WHERE u.id=?', [id]);
    const [[{ p }]] = await db.query("SELECT COUNT(*) p FROM outpasses WHERE student_id=? AND status='Pending'", [id]);
    const [[{ c }]] = await db.query("SELECT COUNT(*) c FROM complaints WHERE student_id=? AND status<>'Resolved'", [id]);
    const [o] = await db.query("SELECT created_at d,'Outpass Request' activity,status FROM outpasses WHERE student_id=? ORDER BY id DESC LIMIT 5", [id]);
    const [k] = await db.query("SELECT created_at d,'Complaint' activity,status FROM complaints WHERE student_id=? ORDER BY id DESC LIMIT 5", [id]);
    const [f] = await db.query("SELECT created_at d,IF(type='Feedback','Mess Feedback','Mess Complaint') activity,'Submitted' status FROM feedback WHERE student_id=? ORDER BY id DESC LIMIT 5", [id]);
    const recent = [...o, ...k, ...f].sort((a, b) => b.d.localeCompare(a.d)).slice(0, 5);
    return res.json({ room: me.room_no, hostel: me.hostel_name || (me.campus || '').replace('RGUKT ', ''), pendingOutpasses: p, openComplaints: c, recent });
  }
  const [[{ pend }]] = await db.query("SELECT COUNT(*) pend FROM outpasses WHERE status='Pending'");
  const [[{ comp }]] = await db.query("SELECT COUNT(*) comp FROM complaints WHERE status='Open'");
  const [[{ stu }]] = await db.query("SELECT COUNT(*) stu FROM users WHERE role='student'");
  const [[{ war }]] = await db.query("SELECT COUNT(*) war FROM users WHERE role='warden'");
  const [[{ hos }]] = await db.query("SELECT COUNT(DISTINCT CONCAT(campus,':',hostel_name)) hos FROM rooms WHERE hostel_name<>'Legacy Hostel'");
  const [o] = await db.query("SELECT o.id,'Outpass' type,u.name student,o.created_at d,o.status FROM outpasses o JOIN users u ON u.id=o.student_id ORDER BY o.id DESC LIMIT 5");
  const [k] = await db.query("SELECT c.id,'Complaint' type,u.name student,c.created_at d,c.status FROM complaints c JOIN users u ON u.id=c.student_id ORDER BY c.id DESC LIMIT 5");
  const recent = [...o, ...k].sort((a, b) => b.d.localeCompare(a.d)).slice(0, 5);
  res.json({ pendingOutpasses: pend, newComplaints: comp, students: stu, wardens: war, hostels: hos, pendingRequests: pend + comp, recent });
}));

/* ---------- Rooms ---------- */
app.get('/api/rooms', auth(), wrap(async (req, res) => {
  const [[u]] = await db.query('SELECT campus,gender,academic_year FROM users WHERE id=?', [req.user.id]);
  const campus = req.query.campus || u.campus;
  const hostelName = req.query.hostel;
  if (!campuses.includes(campus) || typeof hostelName !== 'string' ||
      !HOSTELS.some(item => item.campus === campus && item.name === hostelName))
    return res.status(400).json({ error: 'Select a valid campus and hostel' });
  if (req.user.role === 'student' && campus === u.campus && !u.gender)
    return res.status(400).json({ error: 'Set your gender in your profile before viewing eligible rooms.' });
  const floor = req.query.floor === undefined ? null : Number(req.query.floor);
  if (floor !== null && (!Number.isInteger(floor) || floor < 0 || floor > 3))
    return res.status(400).json({ error: 'Select a valid floor' });
  const [rows] = await db.query(
    `SELECT * FROM rooms WHERE campus=? AND hostel_name=?${floor === null ? '' : ' AND floor=?'} ORDER BY floor,CAST(room_no AS UNSIGNED),room_no`,
    floor === null ? [campus, hostelName] : [campus, hostelName, floor]);
  const metadata = new Map(HOSTELS.map(item => [`${item.campus}:${item.name}`, item]));
  const item = metadata.get(`${campus}:${hostelName}`);
  res.json(rows.map(room => {
    const eligible = req.user.role !== 'student' ||
      (campus === u.campus && room.gender === u.gender &&
        eligibleHostels(campus, u.gender, u.academic_year).some(hostel => hostel.name === room.hostel_name));
    return { ...room, details: item.details, provisional: item.provisional, eligible };
  }));
}));
app.get('/api/hostels/catalog', auth(), wrap(async (req, res) => {
  const campus = req.query.campus;
  if (!campuses.includes(campus))
    return res.status(400).json({ error: 'Select a valid campus' });
  const [[student]] = req.user.role === 'student'
    ? await db.query('SELECT campus,gender,academic_year FROM users WHERE id=?', [req.user.id])
    : [[null]];
  const [roomStats] = await db.query(
    `SELECT hostel_name,COUNT(*) total_rooms,COALESCE(SUM(capacity),0) total_capacity,
            COALESCE(SUM(occupied),0) occupied
     FROM rooms WHERE campus=? GROUP BY hostel_name`,
    [campus]);
  const stats = new Map(roomStats.map(row => [row.hostel_name, row]));
  res.json(HOSTELS.filter(item => item.campus === campus).map(item => {
    const counts = stats.get(item.name) || { total_rooms: 0, total_capacity: 0, occupied: 0 };
    return {
      name: item.name,
      gender: item.gender,
      block: item.block,
      details: item.details,
      years: item.years,
      floors: item.floors,
      floorNumbers: item.floorNumbers,
      roomsPerFloor: item.roomsPerFloor,
      roomCapacity: item.capacity,
      totalRooms: Number(counts.total_rooms),
      totalCapacity: Number(counts.total_capacity),
      occupied: Number(counts.occupied),
      provisional: item.provisional,
      eligible: req.user.role !== 'student' ||
        (student && student.campus === campus && item.gender === student.gender && item.years.includes(student.academic_year))
    };
  }));
}));
app.post('/api/rooms', auth('admin'), wrap(async (req, res) => {
  const { campus, hostel_name, gender, room_no, block, floor, capacity } = req.body;
  if (!campuses.includes(campus) || typeof hostel_name !== 'string' || !hostel_name.trim() || hostel_name.trim().length > 80 ||
      !['Male', 'Female'].includes(gender) || typeof room_no !== 'string' || !/^[A-Za-z0-9-]{1,10}$/.test(room_no.trim()) ||
      typeof block !== 'string' || !/^[A-Za-z0-9]$/.test(block.trim()) ||
      !Number.isInteger(Number(floor)) || Number(floor) < 0 || Number(floor) > 3 ||
      !Number.isInteger(Number(capacity)) || Number(capacity) < 1)
    return res.status(400).json({ error: 'Please complete all room details with valid values' });
  try {
    await db.query(
      'INSERT INTO rooms (campus,hostel_name,gender,room_no,block,floor,capacity) VALUES (?,?,?,?,?,?,?)',
      [campus, hostel_name.trim(), gender, room_no.trim(), block.trim().slice(0, 1), Number(floor), Number(capacity)]);
    res.json({ message: 'Room added' });
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') return res.status(400).json({ error: 'That room already exists in this hostel' });
    throw e;
  }
}));
app.post('/api/rooms/:id/select', auth('student'), wrap(async (req, res) => {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const [[room]] = await conn.query('SELECT * FROM rooms WHERE id=? FOR UPDATE', [req.params.id]);
    const [[me]] = await conn.query('SELECT room_id,campus,gender,academic_year FROM users WHERE id=? FOR UPDATE', [req.user.id]);
    const eligible = eligibleHostels(me.campus, me.gender, me.academic_year);
    if (!room || room.campus !== me.campus || room.gender !== me.gender ||
        !eligible.some(item => item.name === room.hostel_name))
      throw new Error('This room is not eligible for your campus, gender and academic year');
    if (room.id === me.room_id) throw new Error('You already have this room');
    if (room.occupied >= room.capacity) throw new Error('This room is full');
    if (me.room_id) await conn.query('UPDATE rooms SET occupied=occupied-1 WHERE id=?', [me.room_id]);
    await conn.query('UPDATE rooms SET occupied=occupied+1 WHERE id=?', [room.id]);
    await conn.query('UPDATE users SET room_id=? WHERE id=?', [room.id, req.user.id]);
    await conn.commit();
    res.json({ message: `Room ${room.room_no} allotted` });
  } catch (e) { await conn.rollback(); res.status(400).json({ error: e.message }); }
  finally { conn.release(); }
}));

/* ---------- Outpasses ---------- */
app.get('/api/outpasses', auth(), wrap(async (req, res) => {
  const sql = 'SELECT o.*,u.name student_name,u.enrollment_no FROM outpasses o JOIN users u ON u.id=o.student_id';
  const [rows] = req.user.role === 'student'
    ? await db.query(sql + ' WHERE o.student_id=? ORDER BY o.id DESC', [req.user.id])
    : await db.query(sql + ' ORDER BY o.id DESC');
  res.json(rows);
}));
app.post('/api/outpasses', auth('student'), wrap(async (req, res) => {
  const { reason, from_date, to_date, destination, contact, remarks } = req.body;
  if (!reason || !from_date || !to_date || !destination || !contact) return res.status(400).json({ error: 'Please fill all required fields' });
  if (to_date < from_date) return res.status(400).json({ error: 'To date cannot be before from date' });
  await db.query('INSERT INTO outpasses (student_id,reason,from_date,to_date,destination,contact,remarks) VALUES (?,?,?,?,?,?,?)',
    [req.user.id, reason, from_date, to_date, destination, contact, remarks || null]);
  res.json({ message: 'Outpass request submitted' });
}));
app.patch('/api/outpasses/:id', auth('warden', 'admin'), wrap(async (req, res) => {
  if (!['Approved', 'Rejected'].includes(req.body.status)) return res.status(400).json({ error: 'Invalid status' });
  await db.query('UPDATE outpasses SET status=? WHERE id=?', [req.body.status, req.params.id]);
  res.json({ message: 'Updated' });
}));

/* ---------- Complaints ---------- */
app.get('/api/complaints', auth(), wrap(async (req, res) => {
  const sql = 'SELECT c.*,u.name student_name FROM complaints c JOIN users u ON u.id=c.student_id';
  const [rows] = req.user.role === 'student'
    ? await db.query(sql + ' WHERE c.student_id=? ORDER BY c.id DESC', [req.user.id])
    : await db.query(sql + ' ORDER BY c.id DESC');
  res.json(rows);
}));
app.post('/api/complaints', auth('student'), wrap(async (req, res) => {
  const { category, subject, description } = req.body;
  if (!category || !subject || !description) return res.status(400).json({ error: 'Please fill all required fields' });
  await db.query('INSERT INTO complaints (student_id,category,subject,description) VALUES (?,?,?,?)', [req.user.id, category, subject, description]);
  res.json({ message: 'Complaint registered' });
}));
app.patch('/api/complaints/:id', auth('warden', 'admin'), wrap(async (req, res) => {
  if (!['Open', 'In Progress', 'Resolved'].includes(req.body.status)) return res.status(400).json({ error: 'Invalid status' });
  await db.query('UPDATE complaints SET status=? WHERE id=?', [req.body.status, req.params.id]);
  res.json({ message: 'Updated' });
}));

/* ---------- Feedback ---------- */
app.post('/api/feedback', auth('student'), wrap(async (req, res) => {
  const { type, message } = req.body;
  if (!['Feedback', 'Mess Complaint'].includes(type) || !message) return res.status(400).json({ error: 'Please write a message' });
  await db.query('INSERT INTO feedback (student_id,type,message) VALUES (?,?,?)', [req.user.id, type, message]);
  res.json({ message: 'Submitted' });
}));

/* ---------- Users & notices (admin) ---------- */
app.get('/api/users', auth('warden', 'admin'), wrap(async (req, res) => {
  const role = req.query.role === 'warden' ? 'warden' : 'student';
  const [rows] = await db.query(
    `SELECT u.id,u.name,u.enrollment_no,u.username,u.employee_id,u.gender,u.campus,u.hostel_name,
            u.account_status,u.academic_year,u.branch,u.email,r.room_no
     FROM users u LEFT JOIN rooms r ON r.id=u.room_id
     WHERE u.role=? AND (u.role='student' OR u.account_status='active') ORDER BY u.name`, [role]);
  res.json(rows);
}));
app.get('/api/admin/staff-registrations', auth('admin'), wrap(async (req, res) => {
  const [rows] = await db.query(
    `SELECT id,role,name,employee_id,email,phone,campus,hostel_name,designation,created_at
     FROM users WHERE role IN ('warden','admin') AND account_status='pending'
     ORDER BY created_at,id`);
  res.json(rows);
}));
app.patch('/api/admin/staff-registrations/:id', auth('admin'), wrap(async (req, res) => {
  const { status } = req.body || {};
  if (!/^\d+$/.test(req.params.id) || !['active', 'rejected'].includes(status))
    return res.status(400).json({ error: 'Select a valid staff account and approval decision' });
  const [result] = await db.query(
    `UPDATE users SET account_status=?
     WHERE id=? AND role IN ('warden','admin') AND account_status='pending'`,
    [status, req.params.id]);
  if (!result.affectedRows)
    return res.status(404).json({ error: 'Pending staff registration not found' });
  res.json({ message: status === 'active' ? 'Staff registration approved' : 'Staff registration rejected' });
}));
app.post('/api/users', auth('admin'), wrap(async (req, res) => {
  const { role, name, enrollment_no, dob, gender, password, campus, academic_year, branch, email, phone } = req.body;
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 100 || !campuses.includes(campus))
    return res.status(400).json({ error: 'Enter a valid name and campus' });
  try {
    if (role === 'warden') {
      const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
      const cleanEmployeeId = typeof req.body.employee_id === 'string' ? req.body.employee_id.trim() : '';
      const cleanHostel = typeof req.body.hostel_name === 'string' ? req.body.hostel_name.trim() : '';
      const cleanPhone = typeof phone === 'string' ? phone.trim() : '';
      const phoneDigits = cleanPhone.replace(/\D/g, '').length;
      if (!/^[A-Za-z0-9][A-Za-z0-9._-]{1,39}$/.test(cleanEmployeeId) ||
          (cleanPhone && (!/^[+0-9(). -]{7,15}$/.test(cleanPhone) || phoneDigits < 10 || phoneDigits > 15)) ||
          cleanEmail.length > 40 || !/^[a-z0-9]+(?:[._-][a-z0-9]+)*@rgukt\.ac\.in$/.test(cleanEmail) ||
          !HOSTELS.some(hostel => hostel.campus === campus && hostel.name === cleanHostel) ||
          typeof password !== 'string' ||
          password.length < 8 || Buffer.byteLength(password, 'utf8') > 72)
        return res.status(400).json({ error: 'Enter a valid employee ID, warden RGUKT email, campus hostel, and password of 8-72 UTF-8 bytes' });
      const [[existingStaff]] = await db.query(
        'SELECT id FROM users WHERE employee_id=? OR username=? OR LOWER(email)=? LIMIT 1',
        [cleanEmployeeId, cleanEmail, cleanEmail]);
      if (existingStaff) return res.status(409).json({ error: 'That employee ID or RGUKT email is already in use' });
      await db.query(`INSERT INTO users
        (role,name,employee_id,username,password_hash,account_status,campus,hostel_name,designation,email,phone)
        VALUES ('warden',?,?,?,?,'active',?,?,'Warden',?,?)`,
      [name.trim(), cleanEmployeeId, cleanEmail, bcrypt.hashSync(password, 10), campus, cleanHostel, cleanEmail, cleanPhone || null]);
    } else if (role === 'student') {
      if (!enrollment_no || !dob || !academicYears.includes(academic_year) || !['Male', 'Female'].includes(gender))
        return res.status(400).json({ error: 'Enrollment number, date of birth, gender and year are required' });
      if (typeof password !== 'string' || password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) {
        return res.status(400).json({ error: 'Student password must be between 8 and 72 bytes' });
      }
      await db.query("INSERT INTO users (role,name,enrollment_no,password_hash,dob,gender,campus,academic_year,branch,email,phone) VALUES ('student',?,?,?,?,?,?,?,?,?,?)",
        [name, enrollment_no, bcrypt.hashSync(password, 10), dob, gender, campus, academic_year, branch || null, email || null, phone || null]);
    } else return res.status(400).json({ error: 'Select a valid user role' });
    res.json({ message: 'User added' });
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') return res.status(400).json({ error: 'That enrollment number or staff email already exists' });
    throw e;
  }
}));
app.delete('/api/users/:id', auth('admin'), wrap(async (req, res) => {
  await db.query("DELETE FROM users WHERE id=? AND role<>'admin'", [req.params.id]);
  res.json({ message: 'Deleted' });
}));
app.post('/api/notices', auth('admin'), wrap(async (req, res) => {
  const { title, notice_date, link } = req.body;
  if (!title || !notice_date) return res.status(400).json({ error: 'Title and date are required' });
  await db.query('INSERT INTO notices (title,notice_date,link) VALUES (?,?,?)', [title, notice_date, link || '#']);
  res.json({ message: 'Notice published' });
}));
app.delete('/api/notices/:id', auth('admin'), wrap(async (req, res) => {
  await db.query('DELETE FROM notices WHERE id=?', [req.params.id]);
  res.json({ message: 'Deleted' });
}));

/* ---------- Mess menu editing, hostels, reports ---------- */
app.put('/api/mess-menu/:id', auth('warden', 'admin'), wrap(async (req, res) => {
  const { breakfast, lunch, snacks, dinner } = req.body;
  const fields = { breakfast, lunch, snacks, dinner };
  if (!/^\d+$/.test(req.params.id) || Object.values(fields).some(value =>
    typeof value !== 'string' || value.length > 120))
    return res.status(400).json({ error: 'Enter a valid menu row and meal descriptions of at most 120 characters' });
  const [[existing]] = await db.query('SELECT id FROM mess_menu WHERE id=?', [req.params.id]);
  if (!existing) return res.status(404).json({ error: 'Mess menu day not found' });
  await db.query('UPDATE mess_menu SET breakfast=?,lunch=?,snacks=?,dinner=? WHERE id=?', [breakfast, lunch, snacks, dinner, req.params.id]);
  res.json({ message: 'Menu updated' });
}));
app.get('/api/hostels', auth('warden', 'admin'), wrap(async (req, res) => {
  const [rows] = await db.query(
    `SELECT r.campus,r.hostel_name,r.gender,COUNT(*) rooms,SUM(r.capacity) capacity,SUM(r.occupied) occupied,
            (SELECT COUNT(*) FROM users u JOIN rooms assigned_room ON assigned_room.id=u.room_id
             WHERE u.role='student' AND assigned_room.campus=r.campus
               AND assigned_room.hostel_name=r.hostel_name AND u.gender=r.gender) students
     FROM rooms r WHERE r.hostel_name<>'Legacy Hostel'
     GROUP BY r.campus,r.hostel_name,r.gender ORDER BY r.campus,r.hostel_name`);
  res.json(rows);
}));
app.get('/api/reports', auth('warden', 'admin'), wrap(async (req, res) => {
  const [outpasses] = await db.query('SELECT status,COUNT(*) n FROM outpasses GROUP BY status');
  const [complaints] = await db.query('SELECT status,COUNT(*) n FROM complaints GROUP BY status');
  const [[r]] = await db.query("SELECT COALESCE(SUM(capacity),0) capacity, COALESCE(SUM(occupied),0) occupied FROM rooms WHERE hostel_name<>'Legacy Hostel'");
  res.json({ outpasses, complaints, capacity: r.capacity, occupied: r.occupied });
}));

const PORT = process.env.PORT || 3000;
async function closeDatabase() {
  try {
    await db.end();
  } catch (error) {
    console.error('Unable to close the MySQL pool cleanly.', error.code || 'database shutdown error');
  }
}

async function start() {
  try {
    await db.query('SELECT 1');
  } catch (error) {
    console.error(
      'MySQL connection check failed. Check that MySQL is running and the DB_* settings in backend/.env are correct.',
      error.code || 'connection error'
    );
    process.exitCode = 1;
    await closeDatabase();
    return;
  }

  const startupSteps = [
    ['Database schema migration', () => ensureHostelSchema(db)],
    ['Hostel room initialization', () => syncHostelRooms(db)],
    ['Mess menu initialization', () => syncMessMenu(db)],
    ['Default staff account initialization', () => initializeDefaultStaff(db)]
  ];
  for (const [label, initialize] of startupSteps) {
    try {
      await initialize();
    } catch (error) {
      console.error(`${label} failed.`, error.message || 'Unexpected initialization error');
      process.exitCode = 1;
      await closeDatabase();
      return;
    }
  }

  app.listen(PORT, () => console.log(`RGUKT Hostel Portal running at http://localhost:${PORT}`));
}
start();
