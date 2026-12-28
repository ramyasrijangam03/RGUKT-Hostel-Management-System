const WEEKLY_SAMPLE_MENU = [
  ['Monday', 'Idli, vada, sambar and chutney', 'Steamed rice, dal, vegetable curry, rasam and curd', 'Tea and banana', 'Chapati, paneer curry and rice'],
  ['Tuesday', 'Dosa, sambar and chutney', 'Steamed rice, tomato pappu, beans curry, rasam and curd', 'Tea and biscuits', 'Vegetable pulao, raita and boiled egg'],
  ['Wednesday', 'Upma, pesarattu and chutney', 'Steamed rice, sambar, potato fry, rasam and curd', 'Tea and seasonal fruit', 'Chapati, chana masala and rice'],
  ['Thursday', 'Pongal, vada and sambar', 'Steamed rice, dal, cabbage curry, rasam and curd', 'Tea and murukku', 'Vegetable biryani, raita and boiled egg'],
  ['Friday', 'Poori, potato curry and chutney', 'Steamed rice, sambar, okra curry, rasam and curd', 'Tea and peanuts', 'Chapati, mixed vegetable curry and rice'],
  ['Saturday', 'Puri, chole and chutney', 'Steamed rice, chicken curry or paneer curry, dal, salad and curd', 'Tea and pakora', 'Lemon rice, sambar and seasonal fruit'],
  ['Sunday', 'Poori, potato masala and chutney', 'Vegetable biryani, raita, dal and sweet', 'Tea and seasonal fruit', 'Chapati, egg curry or paneer curry and rice']
];

const LEGACY_MENU = {
  Monday: ['Idly / Dosa', 'Rice, Sambar', 'Tea, Snacks', 'Chapati, Curry'],
  Tuesday: ['Puri / Upma', 'Rice, Dal', 'Tea, Snacks', 'Rice, Curry'],
  Wednesday: ['Idly / Dosa', 'Rice, Sambar', 'Tea, Snacks', 'Chapati, Curry'],
  Thursday: ['Pongal', 'Rice, Rasam', 'Snacks', 'Rice, Curry'],
  Friday: ['Puri / Upma', 'Rice, Dal', 'Tea, Snacks', 'Chapati, Curry'],
  Saturday: ['Idly / Vada', 'Veg Biryani', 'Tea, Snacks', 'Rice, Curry'],
  Sunday: ['Dosa', 'Special Meals', 'Tea, Snacks', 'Chapati, Curry']
};

async function syncMessMenu(db) {
  for (const [day, breakfast, lunch, snacks, dinner] of WEEKLY_SAMPLE_MENU) {
    const previous = LEGACY_MENU[day];
    const [[existing]] = await db.query(
      'SELECT breakfast,lunch,snacks,dinner FROM mess_menu WHERE day=?',
      [day]);
    if (!existing) {
      await db.query(
        'INSERT IGNORE INTO mess_menu (day,breakfast,lunch,snacks,dinner) VALUES (?,?,?,?,?)',
        [day, breakfast, lunch, snacks, dinner]);
    } else if (['breakfast', 'lunch', 'snacks', 'dinner'].every((field, index) => existing[field] === previous[index])) {
      await db.query(
        'UPDATE mess_menu SET breakfast=?,lunch=?,snacks=?,dinner=? WHERE day=?',
        [breakfast, lunch, snacks, dinner, day]);
    }
  }
}

module.exports = syncMessMenu;
