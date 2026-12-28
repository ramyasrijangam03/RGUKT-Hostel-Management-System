const CAMPUSES = ['RGUKT Nuzvid', 'RGUKT RK Valley', 'RGUKT Srikakulam', 'RGUKT Ongole'];
const ACADEMIC_YEARS = ['PUC-1', 'PUC-2', 'ENG-1', 'ENG-2', 'ENG-3', 'ENG-4'];

const hostel = (campus, name, gender, block, years, capacity, details, provisional, roomsPerFloor = 150) => ({
  campus, name, gender, block, years, capacity, floors: 3, floorNumbers: [0, 1, 2, 3], roomsPerFloor, details, provisional
});

const HOSTELS = [
  hostel('RGUKT RK Valley', 'Kundu Hostel', 'Female', 'K', ['ENG-1'], 8, 'Girls · ENG-1', true),
  hostel('RGUKT RK Valley', 'Chitravathi Hostel', 'Female', 'C', ['ENG-2', 'ENG-3', 'ENG-4'], 3, 'Girls · ENG-2, ENG-3 and ENG-4', false),
  hostel('RGUKT RK Valley', 'Delta Hostel (Old Campus)', 'Female', 'D', ACADEMIC_YEARS, 8, 'Girls · Old Campus · provisional allocation', true),
  hostel('RGUKT RK Valley', 'Gamma Hostel (Old Campus)', 'Female', 'G', ACADEMIC_YEARS, 8, 'Girls · Old Campus · provisional allocation', true),
  hostel('RGUKT RK Valley', 'Alpha Hostel (Old Campus)', 'Female', 'A', ACADEMIC_YEARS, 8, 'Girls · Old Campus · provisional allocation', true),
  hostel('RGUKT RK Valley', 'Beta Hostel (Old Campus)', 'Female', 'B', ACADEMIC_YEARS, 8, 'Girls · Old Campus · provisional allocation', true),
  hostel('RGUKT RK Valley', 'BH1', 'Male', 'H', ['PUC-1', 'PUC-2', 'ENG-1'], 6, 'Boys · PUC-1, PUC-2 and ENG-1', true),
  hostel('RGUKT RK Valley', 'BH2', 'Male', '2', ['ENG-2', 'ENG-3', 'ENG-4'], 3, 'Boys · ENG-2, ENG-3 and ENG-4', true),
  hostel('RGUKT Ongole', 'BH1', 'Male', 'H', ['PUC-1', 'PUC-2', 'ENG-1'], 6, 'Boys · PUC-1, PUC-2 and ENG-1', true),
  hostel('RGUKT Ongole', 'Boys Hostel 2 (Provisional)', 'Male', 'B', ['ENG-2', 'ENG-3', 'ENG-4'], 3, 'Temporary placeholder · ENG-2, ENG-3 and ENG-4', true),
  hostel('RGUKT Ongole', 'Girls Hostel 1 (Provisional)', 'Female', 'G', ACADEMIC_YEARS, 3, 'Temporary placeholder · all years', true),
  hostel('RGUKT Nuzvid', 'Boys Hostel 1 (Provisional)', 'Male', 'B', ACADEMIC_YEARS, 3, 'Temporary placeholder · all years', true),
  hostel('RGUKT Nuzvid', 'Girls Hostel 1 (Provisional)', 'Female', 'G', ACADEMIC_YEARS, 3, 'Temporary placeholder · all years', true),
  hostel('RGUKT Srikakulam', 'Boys Hostel 1 (Provisional)', 'Male', 'B', ACADEMIC_YEARS, 3, 'Temporary placeholder · all years', true),
  hostel('RGUKT Srikakulam', 'Girls Hostel 1 (Provisional)', 'Female', 'G', ACADEMIC_YEARS, 3, 'Temporary placeholder · all years', true)
];

const eligibleHostels = (campus, gender, academicYear) =>
  HOSTELS.filter(item => item.campus === campus && item.gender === gender && item.years.includes(academicYear));

const roomNumber = (floor, room) => `${['GF', 'FF', '2F', '3F'][floor]}-${String(room).padStart(3, '0')}`;

module.exports = { CAMPUSES, ACADEMIC_YEARS, HOSTELS, eligibleHostels, roomNumber };
