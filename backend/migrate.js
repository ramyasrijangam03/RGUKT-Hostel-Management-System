async function ensureHostelSchema(db) {
  const [roomColumns] = await db.query(
    `SELECT COLUMN_NAME FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='rooms'`
  );
  const roomColumnNames = new Set(roomColumns.map(column => column.COLUMN_NAME));
  if (!roomColumnNames.has('hostel_name'))
    await db.query("ALTER TABLE rooms ADD COLUMN hostel_name VARCHAR(80) NOT NULL DEFAULT 'Legacy Hostel' AFTER campus");
  if (!roomColumnNames.has('gender'))
    await db.query("ALTER TABLE rooms ADD COLUMN gender ENUM('Male','Female') NULL AFTER hostel_name");

  const [userColumns] = await db.query(
    `SELECT COLUMN_NAME FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='users'`
  );
  const userColumnNames = new Set(userColumns.map(column => column.COLUMN_NAME));
  if (!userColumnNames.has('username'))
    await db.query('ALTER TABLE users ADD COLUMN username VARCHAR(40) NULL AFTER enrollment_no');
  if (!userColumnNames.has('gender'))
    await db.query("ALTER TABLE users ADD COLUMN gender ENUM('Male','Female') NULL AFTER dob");
  if (!userColumnNames.has('employee_id'))
    await db.query('ALTER TABLE users ADD COLUMN employee_id VARCHAR(40) NULL AFTER username');
  if (!userColumnNames.has('account_status'))
    await db.query("ALTER TABLE users ADD COLUMN account_status ENUM('pending','active','rejected') NOT NULL DEFAULT 'active' AFTER password_hash");
  if (!userColumnNames.has('hostel_name'))
    await db.query('ALTER TABLE users ADD COLUMN hostel_name VARCHAR(80) NULL AFTER campus');
  if (!userColumnNames.has('designation'))
    await db.query('ALTER TABLE users ADD COLUMN designation VARCHAR(80) NULL AFTER hostel_name');

  const [userIndexes] = await db.query(
    `SELECT INDEX_NAME,COLUMN_NAME,SEQ_IN_INDEX,NON_UNIQUE FROM information_schema.STATISTICS
     WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='users'`
  );
  const hasSingleColumnUniqueIndex = column => {
    const indexesByName = new Map();
    for (const index of userIndexes) {
      if (!indexesByName.has(index.INDEX_NAME))
        indexesByName.set(index.INDEX_NAME, []);
      indexesByName.get(index.INDEX_NAME).push(index);
    }
    return [...indexesByName.values()].some(indexes =>
      Number(indexes[0].NON_UNIQUE) === 0 && indexes.length === 1 &&
      indexes[0].COLUMN_NAME === column);
  };
  if (!hasSingleColumnUniqueIndex('employee_id')) {
    await db.query('ALTER TABLE users ADD UNIQUE KEY uq_users_employee_id (employee_id)');
  }
  if (!hasSingleColumnUniqueIndex('username')) {
    const [[duplicateUsername]] = await db.query(
      `SELECT LOWER(TRIM(username)) username,COUNT(*) total
       FROM users WHERE username IS NOT NULL
       GROUP BY LOWER(TRIM(username)) HAVING COUNT(*)>1 LIMIT 1`
    );
    if (duplicateUsername)
      throw new Error(`Cannot add unique username index: existing users share ${duplicateUsername.username}. Resolve duplicate usernames without deleting accounts.`);
    await db.query('ALTER TABLE users ADD UNIQUE KEY uq_users_username (username)');
  }
  if (!hasSingleColumnUniqueIndex('email')) {
    const [[duplicateEmail]] = await db.query(
      `SELECT LOWER(TRIM(email)) email,COUNT(*) total
       FROM users WHERE email IS NOT NULL
       GROUP BY LOWER(TRIM(email)) HAVING COUNT(*)>1 LIMIT 1`
    );
    if (duplicateEmail)
      throw new Error(`Cannot add unique email index: existing users share ${duplicateEmail.email}. Resolve duplicate email records without deleting accounts.`);
    await db.query('ALTER TABLE users ADD UNIQUE KEY uq_users_email (email)');
  }
  await db.query(
    `UPDATE users SET academic_year=CASE academic_year
      WHEN '1st Year' THEN 'PUC-1'
      WHEN '2nd Year' THEN 'PUC-2'
      WHEN '3rd Year' THEN 'ENG-1'
      WHEN '4th Year' THEN 'ENG-2'
      WHEN '5th Year' THEN 'ENG-3'
      WHEN '6th Year' THEN 'ENG-4'
      ELSE academic_year END
     WHERE academic_year IN ('1st Year','2nd Year','3rd Year','4th Year','5th Year','6th Year')`
  );

  const [indexes] = await db.query(
    `SELECT INDEX_NAME,COLUMN_NAME,SEQ_IN_INDEX FROM information_schema.STATISTICS
     WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='rooms'`
  );
  for (const indexName of ['uq_room', 'uq_room_catalog']) {
    if (indexes.some(index => index.INDEX_NAME === indexName))
      await db.query(`ALTER TABLE rooms DROP INDEX ${indexName}`);
  }
  const floorCatalogIndex = indexes
    .filter(index => index.INDEX_NAME === 'uq_room_floor_catalog')
    .sort((a, b) => a.SEQ_IN_INDEX - b.SEQ_IN_INDEX)
    .map(index => index.COLUMN_NAME);
  if (floorCatalogIndex.join(',') !== 'campus,hostel_name,floor,room_no') {
    if (floorCatalogIndex.length)
      await db.query('ALTER TABLE rooms DROP INDEX uq_room_floor_catalog');
    await db.query('ALTER TABLE rooms ADD UNIQUE KEY uq_room_floor_catalog (campus,hostel_name,floor,room_no)');
  }
}

module.exports = ensureHostelSchema;
