const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const mysql = require('mysql2/promise');
module.exports = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || 'Ramya@123Keerthi',
  database: process.env.DB_NAME || 'rgukt_hostel',
  dateStrings: true,
  waitForConnections: true,
  connectionLimit: 10
});
