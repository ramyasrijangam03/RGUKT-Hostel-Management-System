const { HOSTELS, roomNumber } = require('./hostels');

async function syncHostelRooms(db) {
  for (const item of HOSTELS) {
    const [existing] = await db.query(
      'SELECT id,room_no,floor FROM rooms WHERE campus=? AND hostel_name=? AND block=? AND floor BETWEEN 0 AND 3',
      [item.campus, item.name, item.block]);
    for (const room of existing) {
      const previousPattern = new RegExp(`^(?:${item.block}[1-3]-|(?:GF|FF|[1-3]F)-)0*(\\d+)$`, 'i');
      const prefixPattern = /^(?:G|F|S|T)-?0*(\d+)$/i;
      const match = room.room_no.match(previousPattern) || room.room_no.match(prefixPattern) || room.room_no.match(/^(\d+)$/);
      if (!match) continue;
      const roomIndex = Number(match[1]);
      if (!Number.isInteger(roomIndex) || roomIndex < 1 || roomIndex > item.roomsPerFloor) continue;
      const nextRoomNumber = roomNumber(Number(room.floor), roomIndex);
      if (nextRoomNumber === room.room_no) continue;
      await db.query('UPDATE rooms SET room_no=? WHERE id=?', [nextRoomNumber, room.id]);
    }
  }

  const rooms = HOSTELS.flatMap(item => item.floorNumbers.flatMap(floor =>
    Array.from({ length: item.roomsPerFloor }, (_, index) => [
      item.campus, item.name, item.gender, roomNumber(floor, index + 1),
      item.block, floor, item.capacity
    ])));
  for (let index = 0; index < rooms.length; index += 500)
    await db.query(
      'INSERT IGNORE INTO rooms (campus,hostel_name,gender,room_no,block,floor,capacity) VALUES ?',
      [rooms.slice(index, index + 500)]);
}

module.exports = syncHostelRooms;
