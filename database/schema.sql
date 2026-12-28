CREATE DATABASE IF NOT EXISTS rgukt_hostel CHARACTER SET utf8mb4;
USE rgukt_hostel;

CREATE TABLE IF NOT EXISTS rooms (
  id INT AUTO_INCREMENT PRIMARY KEY,
  campus VARCHAR(40) NOT NULL,
  hostel_name VARCHAR(80) NOT NULL DEFAULT 'Legacy Hostel',
  gender ENUM('Male','Female') NULL,
  room_no VARCHAR(10) NOT NULL,
  block CHAR(1) NOT NULL,
  floor INT NOT NULL,
  capacity INT NOT NULL DEFAULT 4,
  occupied INT NOT NULL DEFAULT 0,
  UNIQUE KEY uq_room_floor_catalog (campus, hostel_name, floor, room_no)
);

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  role ENUM('student','warden','admin') NOT NULL,
  name VARCHAR(100) NOT NULL,
  enrollment_no VARCHAR(20) UNIQUE NULL,
  username VARCHAR(40) UNIQUE NULL,
  employee_id VARCHAR(40) NULL,
  password_hash VARCHAR(100) NULL,
  account_status ENUM('pending','active','rejected') NOT NULL DEFAULT 'active',
  dob DATE NULL,
  gender ENUM('Male','Female') NULL,
  campus VARCHAR(40) NULL,
  hostel_name VARCHAR(80) NULL,
  designation VARCHAR(80) NULL,
  academic_year VARCHAR(20) NULL,
  branch VARCHAR(40) NULL,
  email VARCHAR(100) NULL,
  phone VARCHAR(15) NULL,
  room_id INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_users_employee_id (employee_id),
  UNIQUE KEY uq_users_email (email),
  FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS outpasses (
  id INT AUTO_INCREMENT PRIMARY KEY,
  student_id INT NOT NULL,
  reason VARCHAR(60) NOT NULL,
  from_date DATE NOT NULL,
  to_date DATE NOT NULL,
  destination VARCHAR(120) NOT NULL,
  contact VARCHAR(15) NOT NULL,
  remarks TEXT,
  status ENUM('Pending','Approved','Rejected') DEFAULT 'Pending',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS complaints (
  id INT AUTO_INCREMENT PRIMARY KEY,
  student_id INT NOT NULL,
  category VARCHAR(40) NOT NULL,
  subject VARCHAR(120) NOT NULL,
  description TEXT NOT NULL,
  status ENUM('Open','In Progress','Resolved') DEFAULT 'Open',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS notices (
  id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  notice_date DATE NOT NULL,
  link VARCHAR(255) DEFAULT '#'
);

CREATE TABLE IF NOT EXISTS mess_menu (
  id INT AUTO_INCREMENT PRIMARY KEY,
  day VARCHAR(12) NOT NULL UNIQUE,
  breakfast VARCHAR(120), lunch VARCHAR(120), snacks VARCHAR(120), dinner VARCHAR(120)
);

CREATE TABLE IF NOT EXISTS feedback (
  id INT AUTO_INCREMENT PRIMARY KEY,
  student_id INT NOT NULL,
  type ENUM('Feedback','Mess Complaint') NOT NULL,
  message TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE
);
