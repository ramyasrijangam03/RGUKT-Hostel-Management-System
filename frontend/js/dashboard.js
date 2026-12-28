if (!store.token) location.href = 'login.html';
let user = store.user;
if (!store.token || !user || !['student', 'warden', 'admin'].includes(user.role)) {
  logout();
  user = { role: 'student', name: '' };
}
const $v = document.getElementById('view');
let ROLE = user.role[0].toUpperCase() + user.role.slice(1);

const MENUS = {
  student: [['home', 'Dashboard', 'house'], ['room', 'Room Details', 'bed'], ['outpass', 'Outpass Requests', 'file-lines'], ['complaint', 'Complaints', 'triangle-exclamation'], ['mess', 'Mess Menu', 'utensils'], ['profile', 'Profile', 'user']],
  warden: [['home', 'Dashboard', 'house'], ['approvals', 'Outpass Approvals', 'file-circle-check'], ['complaints', 'Complaints', 'triangle-exclamation'], ['students', 'Students', 'users'], ['mess', 'Mess Management', 'utensils'], ['profile', 'Profile', 'user']],
  admin: [['home', 'Dashboard', 'house'], ['staffApprovals', 'Staff Registrations', 'user-check'], ['students', 'Student Management', 'users'], ['wardens', 'Warden Management', 'user-shield'], ['rooms', 'Room Allocation', 'bed'], ['hostels', 'Hostel Management', 'building'], ['notices', 'Notices', 'bullhorn'], ['reports', 'Reports', 'chart-column'], ['profile', 'Profile', 'user']]
};
const TITLES = { home: ROLE + ' Dashboard', room: 'Room Details', outpass: 'Outpass Requests', complaint: 'Complaints', mess: 'Mess Menu', profile: 'Profile', approvals: 'Outpass Approvals', staffApprovals: 'Staff Registration Approvals', complaints: 'Complaints', students: 'Student Management', wardens: 'Warden Management', rooms: 'Room Allocation', hostels: 'Hostel Management', notices: 'Notices', reports: 'Reports' };
if (user.role === 'warden') { TITLES.students = 'Students'; TITLES.mess = 'Mess Management'; }

const tile = (cls, icon, label, val) => `<div class="tile t-${cls}"><i class="fa-solid fa-${icon}"></i><small>${label}</small><b>${esc(val)}</b></div>`;
const table = (heads, rows) => `<div class="tablewrap"><table><thead><tr>${heads.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('') || `<tr><td colspan="${heads.length}">Nothing here yet.</td></tr>`}</tbody></table></div>`;

function nav(active) {
  document.getElementById('side').innerHTML =
    `<div class="who"><span class="avatar">${esc(user.name[0])}</span><div>${esc(user.name)}<small>${ROLE === 'Admin' ? 'Administrator' : ROLE}</small></div></div>` +
    MENUS[user.role].map(([k, l, i]) => `<button data-k="${k}" class="${k === active ? 'active' : ''}"><i class="fa-solid fa-${i}"></i>${l}</button>`).join('') +
    `<button onclick="logout()"><i class="fa-solid fa-right-from-bracket"></i>Logout</button>`;
  document.querySelectorAll('#side [data-k]').forEach(b => b.onclick = () => go(b.dataset.k));
}
async function go(key) {
  nav(key);
  $v.innerHTML = `<h1>${TITLES[key]}</h1><div id="body">Loading…</div>`;
  try { await VIEWS[key](document.getElementById('body')); }
  catch (e) { document.getElementById('body').innerHTML = `<div class="msg err">${esc(e.message)}</div>`; }
}
// Posts a form's named fields (plus data-extra JSON) to the API
function bindForm(id, path, after) {
  const f = document.getElementById(id), out = f.querySelector('.out');
  f.onsubmit = async e => {
    e.preventDefault();
    const body = Object.fromEntries([...f.elements].filter(x => x.name).map(x => [x.name, x.value]));
    try {
      const r = await api(path, { method: 'POST', body: f.dataset.extra ? { ...body, ...JSON.parse(f.dataset.extra) } : body });
      show(out, r.message, true); f.reset(); if (after) after();
    } catch (err) { show(out, err.message); }
  };
}
const patch = (path, status, key) => async () => { await api(path, { method: 'PATCH', body: { status } }); go(key); };
const refresh = key => () => setTimeout(() => go(key), 700);

const VIEWS = {
  async home(el) {
    const d = await api('/dashboard');
    if (user.role === 'student') {
      el.innerHTML = `<div class="tiles">${tile('blue', 'bed', 'Room No.', d.room || 'Not selected')}${tile('green', 'house', 'Hostel', d.hostel)}${tile('red', 'bell', 'Outpass Requests', d.pendingOutpasses + ' (Pending)')}${tile('red', 'file-lines', 'Complaints', d.openComplaints + ' (Open)')}</div>
      <h2>Recent Activities</h2>${table(['Date', 'Activity', 'Status'], d.recent.map(r => `<tr><td>${fmtDate(r.d)}</td><td>${esc(r.activity)}</td><td>${badge(r.status)}</td></tr>`))}`;
    } else if (user.role === 'warden') {
      el.innerHTML = `<div class="tiles">${tile('red', 'file-circle-check', 'Pending Outpass', d.pendingOutpasses)}${tile('red', 'triangle-exclamation', 'New Complaints', d.newComplaints)}${tile('blue', 'users', 'Total Students', d.students)}</div>
      <h2>Recent Requests</h2>${table(['Type', 'Student Name', 'Date', 'Action'], d.recent.map(r => `<tr><td>${r.type}</td><td>${esc(r.student)}</td><td>${fmtDate(r.d)}</td><td>${
        r.type === 'Complaint' ? `<a href="#" data-view="complaints">View</a>`
        : r.status === 'Pending' ? `<button class="btn green sm" data-a="${r.id}">Approve</button> <a href="#" style="color:var(--red)" data-r="${r.id}">Reject</a>` : badge(r.status)}</td></tr>`))}`;
    } else {
      el.innerHTML = `<div class="tiles">${tile('blue', 'users', 'Total Students', d.students)}${tile('green', 'user-shield', 'Total Wardens', d.wardens)}${tile('purple', 'building', 'Hostels', d.hostels)}${tile('orange', 'bell', 'Pending Requests', d.pendingRequests)}</div>
      <h2>Recent Hostel Requests</h2>${table(['Student Name', 'Request Type', 'Date', 'Status'], d.recent.map(r => `<tr><td>${esc(r.student)}</td><td>${r.type}</td><td>${fmtDate(r.d)}</td><td>${badge(r.status)}</td></tr>`))}`;
    }
    el.querySelectorAll('[data-a]').forEach(b => b.onclick = patch('/outpasses/' + b.dataset.a, 'Approved', 'home'));
    el.querySelectorAll('[data-r]').forEach(b => b.onclick = e => { e.preventDefault(); patch('/outpasses/' + b.dataset.r, 'Rejected', 'home')(); });
    el.querySelectorAll('[data-view]').forEach(b => b.onclick = e => { e.preventDefault(); go(b.dataset.view); });
  },

  async room(el) {
    const me = await api('/me');
    if (!me.gender) {
      el.innerHTML = `<h2>Room eligibility is unavailable</h2><p class="hostel-details">This account is missing information needed to determine eligible rooms. Please contact an administrator to update your student record.</p>`;
      return;
    }
    const campuses = ['RGUKT RK Valley', 'RGUKT Srikakulam', 'RGUKT Ongole', 'RGUKT Nuzvid'];
    const campus = campuses.includes($v.dataset.allocationCampus) ? $v.dataset.allocationCampus : me.campus;
    const catalog = await api('/hostels/catalog?campus=' + encodeURIComponent(campus));
    const selectedHostel = catalog.find(item => item.name === $v.dataset.allocationHostel) ||
      catalog.find(item => item.name === me.hostel_name) ||
      catalog.find(item => item.eligible) || catalog[0];
    const selectedFloor = selectedHostel?.floorNumbers.includes(Number($v.dataset.allocationFloor))
      ? Number($v.dataset.allocationFloor)
      : 0;
    const selectedRoomId = Number($v.dataset.allocationRoom || 0);
    const step = $v.dataset.allocationStep || 'choose';
    const floorCode = floor => ['GF', 'FF', '2F', '3F'][floor];
    const floorLabel = floor => `${floor === 0 ? 'Ground Floor' : `${floor}${floor === 1 ? 'st' : floor === 2 ? 'nd' : 'rd'} Floor`} (${floorCode(floor)})`;
    const cardLabel = floor => floorLabel(floor);
    const roomName = room => room;
    const formatFloorList = item => item.floorNumbers.map(cardLabel).join(' / ');
    const provisionalNote = '<p class="alloc-note"><i class="fa-solid fa-circle-info"></i> Room counts and hostel details marked provisional must be confirmed with the campus hostel office.</p>';

    el.innerHTML = `<section class="alloc-shell">
      <header class="alloc-heading"><span class="alloc-heading-icon"><i class="fa-solid fa-house"></i></span><div><h2>Hostel Allocation</h2><p>Select your campus, hostel and room from the available options.</p></div></header>
      <nav class="campus-tabs" aria-label="Campus">
        ${campuses.map(item => `<button type="button" class="${item === campus ? 'active' : ''}" data-campus="${esc(item)}"><i class="fa-solid fa-building"></i><span>${esc(item.replace('RGUKT ', ''))}<small>Girls &amp; Boys</small></span>${item === me.campus ? '<i class="fa-solid fa-circle-check campus-check"></i>' : ''}</button>`).join('')}
      </nav>
      ${campus !== me.campus ? '<p class="alloc-note"><i class="fa-solid fa-circle-info"></i> You can browse this campus, but room allocation is only available at your registered campus.</p>' : ''}
      <div class="alloc-overview">
        <div class="alloc-hostel-area"><div class="alloc-section-title"><i class="fa-solid fa-circle-info"></i><div><b>${esc(campus)} Campus – Hostel List</b><small>Select a hostel below. Room details will be shown after you choose a hostel.</small></div></div>
          <div class="hostel-card-grid">${catalog.map(item => `<article class="hostel-card ${item.gender === 'Female' ? 'girls' : 'boys'} ${item.name === selectedHostel?.name ? 'selected' : ''}">
            <div class="hostel-card-title"><i class="fa-solid fa-building"></i><div><b>${esc(item.name)}</b><span class="gender-pill ${item.gender === 'Female' ? 'girl-pill' : 'boy-pill'}">${item.gender === 'Female' ? 'Girls' : 'Boys'}</span></div></div>
            <p>${esc(item.details)}</p><small>Floors: 3 + Ground Floor<br>${esc(formatFloorList(item))}</small>
            ${item.provisional ? '<em>Provisional details</em>' : ''}
            <button type="button" class="btn sm ${item.gender === 'Male' ? 'blue' : ''}" data-hostel="${esc(item.name)}">${item.eligible && campus === me.campus ? 'Select Hostel' : 'View Hostel'} <i class="fa-solid fa-arrow-right"></i></button>
          </article>`).join('')}</div>
        </div>
        <aside class="capacity-panel"><h3><i class="fa-solid fa-circle-info"></i> Room Capacity &amp; Sharing Details</h3>
          <div class="tablewrap"><table><thead><tr><th>Hostel Type</th><th>Floors</th><th>Rooms per Floor</th><th>Total Rooms</th><th>Students per Room</th></tr></thead><tbody>
            ${catalog.map(item => `<tr class="${item.name === selectedHostel?.name ? 'current-row' : ''}"><td>${esc(item.name)} – ${item.gender === 'Female' ? 'Girls' : 'Boys'}</td><td>${esc(formatFloorList(item))}</td><td>${item.roomsPerFloor}</td><td>${item.totalRooms || item.floorNumbers.length * item.roomsPerFloor}</td><td>${item.roomCapacity}</td></tr>`).join('')}
          </tbody></table></div>
        </aside>
      </div>
      ${provisionalNote}
      ${selectedHostel ? `<section class="floor-browser">
        <header class="floor-browser-heading"><div><i class="fa-solid fa-building"></i><b>${esc(selectedHostel.name)} (${selectedHostel.gender === 'Female' ? 'Girls' : 'Boys'})</b><span>${esc(campus)} Campus</span></div>
          <small>Floors: 3 + Ground Floor &nbsp; | &nbsp; Total Rooms: ${selectedHostel.totalRooms || selectedHostel.floorNumbers.length * selectedHostel.roomsPerFloor} &nbsp; | &nbsp; Students per Room: ${selectedHostel.roomCapacity}</small>
        </header>
        <div class="floor-tabs" role="tablist" aria-label="Hostel floor">${selectedHostel.floorNumbers.map(floor => `<button type="button" role="tab" aria-selected="${floor === selectedFloor}" class="${floor === selectedFloor ? 'active' : ''}" data-floor="${floor}"><i class="fa-solid fa-building"></i>${esc(floorLabel(floor))}</button>`).join('')}</div>
        <div id="roomGrid" class="rooms alloc-room-grid"><p>Loading rooms…</p></div>
        <div id="roomPager" class="room-pager"></div>
        <div id="roomConfirm"></div>
        <footer class="room-footer"><p><i class="fa-solid fa-circle-info"></i> Rooms are not assigned until you select and confirm an available room.</p>${selectedHostel.eligible && campus === me.campus ? '<button type="button" class="btn" id="continueAllocation" disabled>Next <i class="fa-solid fa-arrow-right"></i></button>' : '<span class="alloc-ineligible">This hostel is not available for your campus, gender and academic year.</span>'}</footer>
      </section>` : '<p class="hostel-details">No hostel details are configured for this campus.</p>'}
      </section>`;

    el.querySelectorAll('[data-campus]').forEach(button => button.addEventListener('click', () => {
      $v.dataset.allocationCampus = button.dataset.campus;
      delete $v.dataset.allocationHostel;
      delete $v.dataset.allocationRoom;
      delete $v.dataset.allocationStep;
      delete $v.dataset.allocationPage;
      $v.dataset.allocationFloor = '0';
      go('room');
    }));
    el.querySelectorAll('[data-hostel]').forEach(button => button.addEventListener('click', () => {
      $v.dataset.allocationHostel = button.dataset.hostel;
      $v.dataset.allocationFloor = '0';
      delete $v.dataset.allocationRoom;
      delete $v.dataset.allocationPage;
      $v.dataset.allocationStep = 'choose';
      $v.dataset.allocationScroll = 'floor';
      go('room');
    }));
    el.querySelectorAll('[data-floor]').forEach(button => button.addEventListener('click', () => {
      $v.dataset.allocationFloor = button.dataset.floor;
      delete $v.dataset.allocationRoom;
      delete $v.dataset.allocationPage;
      $v.dataset.allocationStep = 'choose';
      $v.dataset.allocationScroll = 'rooms';
      go('room');
    }));
    if (!selectedHostel) return;
    const rooms = await api('/rooms?campus=' + encodeURIComponent(campus) +
      '&hostel=' + encodeURIComponent(selectedHostel.name) + '&floor=' + selectedFloor);
    const roomGrid = el.querySelector('#roomGrid');
    const pager = el.querySelector('#roomPager');
    const confirmArea = el.querySelector('#roomConfirm');
    const continueButton = el.querySelector('#continueAllocation');
    const pageSize = 20;
    const roomPage = Number($v.dataset.allocationPage || 0);
    const maxPage = Math.max(0, Math.ceil(rooms.length / pageSize) - 1);
    const page = Math.min(roomPage, maxPage);
    $v.dataset.allocationPage = String(page);
    if (!rooms.length) roomGrid.innerHTML = '<p>No rooms are seeded for this floor. Run the room seed or contact your campus administrator.</p>';
    else roomGrid.innerHTML = rooms.slice(page * pageSize, (page + 1) * pageSize).map(room => {
      const mine = room.room_no === me.room_no && room.hostel_name === me.hostel_name && room.campus === me.campus;
      const full = Number(room.occupied) >= Number(room.capacity);
      const selected = selectedRoomId === Number(room.id);
      const status = mine ? 'Your room' : full ? 'Occupied' : 'Not Assigned';
      return `<button type="button" class="alloc-room ${mine ? 'mine' : ''} ${selected ? 'picked' : ''} ${full && !mine ? 'occupied' : ''}" data-room="${room.id}" aria-pressed="${selected}" ${!room.eligible || campus !== me.campus || full || mine ? 'disabled' : ''}>
        <b>${esc(roomName(room.room_no))}</b><small>${status}</small></button>`;
    }).join('');
    pager.innerHTML = `${page > 0 ? '<button type="button" class="btn ghost sm" data-page="-1"><i class="fa-solid fa-arrow-left"></i> Previous</button>' : '<span></span>'}
      <small>Showing ${rooms.length ? page * pageSize + 1 : 0}–${Math.min((page + 1) * pageSize, rooms.length)} of ${rooms.length} rooms</small>
      ${page < maxPage ? '<button type="button" class="btn ghost sm" data-page="1">Next rooms <i class="fa-solid fa-arrow-right"></i></button>' : '<span></span>'}`;
    pager.querySelectorAll('[data-page]').forEach(button => button.addEventListener('click', () => {
      delete $v.dataset.allocationRoom;
      $v.dataset.allocationStep = 'choose';
      $v.dataset.allocationPage = String(page + Number(button.dataset.page));
      $v.dataset.allocationScroll = 'rooms';
      go('room');
    }));
    roomGrid.querySelectorAll('[data-room]').forEach(button => button.addEventListener('click', () => {
      $v.dataset.allocationRoom = button.dataset.room;
      $v.dataset.allocationStep = 'choose';
      $v.dataset.allocationScroll = 'rooms';
      go('room');
    }));
    if (continueButton) continueButton.disabled = !selectedRoomId || !rooms.some(room => Number(room.id) === selectedRoomId);
    if (step === 'confirm' && selectedRoomId) {
      const selectedRoom = rooms.find(room => Number(room.id) === selectedRoomId);
      if (selectedRoom) {
        confirmArea.innerHTML = `<div class="alloc-confirm"><div><b>Confirm your room</b><small>${esc(selectedHostel.name)} · ${esc(roomName(selectedRoom.room_no))} · ${esc(floorLabel(selectedFloor))} · ${selectedHostel.roomCapacity} sharing</small></div>
          <button type="button" class="btn" id="confirmAllocation">Confirm Room</button><button type="button" class="btn ghost sm" id="backToRooms">Choose another</button></div>`;
        el.querySelector('#confirmAllocation').addEventListener('click', async event => {
          const button = event.currentTarget;
          button.disabled = true;
          try {
            await api(`/rooms/${selectedRoomId}/select`, { method: 'POST' });
            delete $v.dataset.allocationRoom;
            delete $v.dataset.allocationStep;
            go('room');
          } catch (error) {
            button.disabled = false;
            const message = document.createElement('div');
            message.className = 'msg err';
            message.textContent = error.message;
            confirmArea.prepend(message);
          }
        });
        el.querySelector('#backToRooms').addEventListener('click', () => {
          $v.dataset.allocationStep = 'choose';
          go('room');
        });
      }
    }
    continueButton?.addEventListener('click', () => {
      $v.dataset.allocationStep = 'confirm';
      $v.dataset.allocationScroll = 'rooms';
      go('room');
    });
    const scrollTarget = $v.dataset.allocationScroll;
    if (scrollTarget) {
      delete $v.dataset.allocationScroll;
      el.querySelector(scrollTarget === 'floor' ? '.floor-browser' : '#roomGrid')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  },

  async outpass(el) {
    const list = await api('/outpasses');
    el.innerHTML = `<form class="formcard" id="f"><label>Reason *</label><select name="reason" required><option value="">Select reason</option>${opts(['Home visit', 'Medical', 'Personal work', 'Academic', 'Other'])}</select>
      <div class="two"><div><label>From date *</label><input type="date" name="from_date" required></div><div><label>To date *</label><input type="date" name="to_date" required></div></div>
      <label>Destination *</label><input name="destination" required placeholder="Enter destination place"><label>Contact number *</label><input name="contact" required pattern="[0-9]{10}" title="10-digit mobile number" placeholder="Enter your mobile number">
      <label>Additional remarks (optional)</label><textarea name="remarks"></textarea><button class="btn" style="margin-top:16px;width:100%">Submit Request</button><div class="out"></div></form>
      <h2>My Requests</h2>${table(['Reason', 'From', 'To', 'Destination', 'Status'], list.map(o => `<tr><td>${esc(o.reason)}</td><td>${fmtDate(o.from_date)}</td><td>${fmtDate(o.to_date)}</td><td>${esc(o.destination)}</td><td>${badge(o.status)}</td></tr>`))}`;
    bindForm('f', '/outpasses', refresh('outpass'));
  },

  async complaint(el) {
    const list = await api('/complaints');
    el.innerHTML = `<form class="formcard" id="f"><label>Category *</label><select name="category" required><option value="">Select category</option>${opts(['Electrical', 'Plumbing', 'Cleaning', 'Furniture', 'Internet', 'Mess', 'Other'])}</select>
      <label>Subject *</label><input name="subject" required placeholder="Enter subject"><label>Description *</label><textarea name="description" required placeholder="Describe your issue in detail..."></textarea>
      <button class="btn" style="margin-top:16px;width:100%">Submit Complaint</button><div class="out"></div></form>
      <h2>My Complaints</h2>${table(['Date', 'Category', 'Subject', 'Status'], list.map(c => `<tr><td>${fmtDate(c.created_at)}</td><td>${esc(c.category)}</td><td>${esc(c.subject)}</td><td>${badge(c.status)}</td></tr>`))}`;
    bindForm('f', '/complaints', refresh('complaint'));
  },

  async mess(el) {
    const menu = await api('/mess-menu');
    const staff = user.role !== 'student';
    const cell = (m, k) => staff ? `<td><textarea data-k="${k}" rows="3" aria-label="${esc(m.day)} ${k}">${esc(m[k])}</textarea></td>` : `<td>${esc(m[k])}</td>`;
    el.className = 'mess';
    el.innerHTML = `<div class="alloc-note"><i class="fa-solid fa-circle-info"></i> Sample weekly menu for display only. Items are not an official RGUKT menu; please confirm with your campus warden.</div>` +
      table(['Day', 'Breakfast', 'Lunch', 'Snacks', 'Dinner', ...(staff ? [''] : [])],
      menu.map(m => `<tr data-id="${m.id}"><td><b>${esc(m.day)}</b></td>${['breakfast', 'lunch', 'snacks', 'dinner'].map(k => cell(m, k)).join('')}${staff ? '<td><button class="btn sm">Save</button></td>' : ''}</tr>`)) + '<div id="msg"></div>' +
      (staff ? '' : `<h2>Feedback &amp; Complaints</h2><div class="two">
        <form class="formcard" id="f1" data-extra='{"type":"Feedback"}'><label>Submit Feedback</label><textarea name="message" required placeholder="Your feedback about mess food quality"></textarea><button class="btn sm" style="margin-top:12px">Submit Feedback</button><div class="out"></div></form>
        <form class="formcard" id="f2" data-extra='{"type":"Mess Complaint"}'><label>Report Mess Complaint</label><textarea name="message" required placeholder="Describe your mess complaint"></textarea><button class="btn sm" style="margin-top:12px">Submit Complaint</button><div class="out"></div></form></div>`);
    if (staff) el.querySelectorAll('tr[data-id] button').forEach(b => b.onclick = async () => {
      const tr = b.closest('tr'), body = {};
      tr.querySelectorAll('[data-k]').forEach(field => body[field.dataset.k] = field.value);
      b.disabled = true;
      try { const r = await api('/mess-menu/' + tr.dataset.id, { method: 'PUT', body }); show(document.getElementById('msg'), r.message, true); }
      catch (e) { show(document.getElementById('msg'), e.message); }
      finally { b.disabled = false; }
    });
    else { bindForm('f1', '/feedback'); bindForm('f2', '/feedback'); }
  },

  async approvals(el) {
    const rows = await api('/outpasses');
    el.innerHTML = table(['Student', 'Reason', 'From', 'To', 'Destination', 'Status', 'Action'], rows.map(o => `<tr><td>${esc(o.student_name)}</td><td>${esc(o.reason)}</td><td>${fmtDate(o.from_date)}</td><td>${fmtDate(o.to_date)}</td><td>${esc(o.destination)}</td><td>${badge(o.status)}</td>
      <td>${o.status === 'Pending' ? `<button class="btn green sm" data-a="${o.id}">Approve</button> <a href="#" style="color:var(--red)" data-r="${o.id}">Reject</a>` : ''}</td></tr>`));
    el.querySelectorAll('[data-a]').forEach(b => b.onclick = patch('/outpasses/' + b.dataset.a, 'Approved', 'approvals'));
    el.querySelectorAll('[data-r]').forEach(b => b.onclick = e => { e.preventDefault(); patch('/outpasses/' + b.dataset.r, 'Rejected', 'approvals')(); });
  },

  async staffApprovals(el) {
    const registrations = await api('/admin/staff-registrations');
    el.innerHTML = `<p class="hostel-details">Review each warden and administrator registration before enabling dashboard access.</p>` +
      table(['Name', 'Role', 'Employee ID', 'Email', 'Campus', 'Hostel / Designation', 'Mobile', 'Submitted', 'Action'],
        registrations.map(account => `<tr><td>${esc(account.name)}</td><td>${esc(account.role)}</td>
          <td>${esc(account.employee_id)}</td><td>${esc(account.email)}</td><td>${esc(account.campus)}</td>
          <td>${esc(account.hostel_name || account.designation)}</td><td>${esc(account.phone)}</td>
          <td>${fmtDate(account.created_at)}</td><td><button class="btn green sm" data-approve="${account.id}">Approve</button>
          <button class="btn red sm" data-reject="${account.id}">Reject</button></td></tr>`));
    el.querySelectorAll('[data-approve], [data-reject]').forEach(button => {
      button.addEventListener('click', async () => {
        const status = button.hasAttribute('data-approve') ? 'active' : 'rejected';
        if (status === 'rejected' && !confirm('Reject this staff registration?')) return;
        const row = button.closest('tr');
        row.querySelectorAll('button').forEach(action => { action.disabled = true; });
        try {
          const result = await api('/admin/staff-registrations/' + button.dataset[status === 'active' ? 'approve' : 'reject'], {
            method: 'PATCH', body: { status }
          });
          show(el.querySelector('.staff-approval-message') || (() => {
            const message = document.createElement('div');
            message.className = 'staff-approval-message';
            el.prepend(message);
            return message;
          })(), result.message, true);
          row.remove();
        } catch (error) {
          row.querySelectorAll('button').forEach(action => { action.disabled = false; });
          const message = el.querySelector('.staff-approval-message') || (() => {
            const element = document.createElement('div');
            element.className = 'staff-approval-message';
            el.prepend(element);
            return element;
          })();
          show(message, error.message);
        }
      });
    });
  },

  async complaints(el) {
    const rows = await api('/complaints');
    el.innerHTML = table(['Student', 'Category', 'Subject', 'Description', 'Status', 'Update'], rows.map(c => `<tr><td>${esc(c.student_name)}</td><td>${esc(c.category)}</td><td>${esc(c.subject)}</td><td style="white-space:normal;min-width:200px">${esc(c.description)}</td><td>${badge(c.status)}</td>
      <td><select data-c="${c.id}">${['Open', 'In Progress', 'Resolved'].map(s => `<option ${s === c.status ? 'selected' : ''}>${s}</option>`).join('')}</select></td></tr>`));
    el.querySelectorAll('[data-c]').forEach(s => s.onchange = patch('/complaints/' + s.dataset.c, s.value, 'complaints'));
  },

  students: el => people(el, 'student'),
  wardens: el => people(el, 'warden'),

  async rooms(el) {
    const campus = el.dataset.campus || CAMPUSES[0];
    const hostels = await api('/hostels/catalog?campus=' + encodeURIComponent(campus));
    const selectedHostel = hostels.find(item => item.name === el.dataset.hostel) || hostels[0];
    const floors = selectedHostel ? selectedHostel.floorNumbers : [];
    const selectedFloor = floors.includes(Number(el.dataset.floor)) ? Number(el.dataset.floor) : floors[0];
    const rooms = selectedHostel
      ? await api('/rooms?campus=' + encodeURIComponent(campus) + '&hostel=' + encodeURIComponent(selectedHostel.name) + '&floor=' + selectedFloor)
      : [];
    el.innerHTML = `<div class="allocation-controls"><label>Campus<select id="cs">${CAMPUSES.map(c => `<option ${c === campus ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
      <label>Hostel<select id="hostelSelect" ${hostels.length ? '' : 'disabled'}>${hostels.map(item => `<option ${item.name === selectedHostel?.name ? 'selected' : ''}>${esc(item.name)}</option>`).join('')}</select></label>
      <label>Floor<select id="floorSelect" ${floors.length ? '' : 'disabled'}>${floors.map(floor => `<option value="${floor}" ${floor === selectedFloor ? 'selected' : ''}>${floor === 0 ? 'Ground Floor (GF)' : `Floor ${floor} (${['', 'FF', '2F', '3F'][floor]})`}</option>`).join('')}</select></label></div>` +
      table(['Hostel', 'Room No.', 'Block', 'Floor', 'Capacity', 'Occupied', 'Status'], rooms.map(r => `<tr><td>${esc(r.hostel_name)}</td><td>${esc(r.room_no)}</td><td>${esc(r.block)}</td><td>${r.floor === 0 ? 'Ground Floor (GF)' : `Floor ${r.floor} (${['', 'FF', '2F', '3F'][r.floor]})`}</td><td>${r.capacity}</td><td>${r.occupied}</td><td>${badge(r.occupied >= r.capacity ? 'Full' : 'Available')}</td></tr>`));
    document.getElementById('cs').onchange = e => { el.dataset.campus = e.target.value; VIEWS.rooms(el); };
    el.querySelector('#hostelSelect')?.addEventListener('change', e => { el.dataset.hostel = e.target.value; el.dataset.floor = '0'; VIEWS.rooms(el); });
    el.querySelector('#floorSelect')?.addEventListener('change', e => { el.dataset.floor = e.target.value; VIEWS.rooms(el); });
  },

  async hostels(el) {
    const rows = await api('/hostels');
    el.innerHTML = table(['Campus', 'Hostel', 'Gender', 'Rooms', 'Capacity', 'Occupied', 'Students'], rows.map(h => `<tr><td>${esc(h.campus)}</td><td>${esc(h.hostel_name)}</td><td>${esc(h.gender)}</td><td>${h.rooms}</td><td>${h.capacity}</td><td>${h.occupied}</td><td>${h.students}</td></tr>`)) +
      `<h2>Add Room</h2><form class="formcard" id="f"><div class="two"><div><label>Campus *</label><select name="campus" required>${opts(CAMPUSES)}</select></div><div><label>Hostel name *</label><input name="hostel_name" required maxlength="80"></div>
      <div><label>Gender *</label><select name="gender" required>${opts(['Male', 'Female'])}</select></div><div><label>Room no. *</label><input name="room_no" required placeholder="e.g. GF-001"></div>
      <div><label>Block *</label><input name="block" required maxlength="1" placeholder="K"></div><div><label>Floor *</label><input type="number" name="floor" min="0" max="3" required></div>
      <div><label>Capacity *</label><input type="number" name="capacity" min="1" value="3" required></div></div><button class="btn" style="margin-top:14px">Add Room</button><div class="out"></div></form>`;
    bindForm('f', '/rooms', refresh('hostels'));
  },

  async notices(el) {
    const rows = await api('/notices');
    el.innerHTML = `<form class="formcard" id="f" style="margin-bottom:20px"><label>Title *</label><input name="title" required><div class="two"><div><label>Date *</label><input type="date" name="notice_date" required></div><div><label>Link</label><input name="link" placeholder="https://"></div></div><button class="btn" style="margin-top:14px">Publish Notice</button><div class="out"></div></form>` +
      table(['Title', 'Date', ''], rows.map(n => `<tr><td>${esc(n.title)}</td><td>${fmtDate(n.notice_date)}</td><td><button class="btn red sm" data-del="${n.id}">Delete</button></td></tr>`));
    bindForm('f', '/notices', refresh('notices'));
    el.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => { if (confirm('Delete this notice?')) { await api('/notices/' + b.dataset.del, { method: 'DELETE' }); go('notices'); } });
  },

  async reports(el) {
    const r = await api('/reports');
    const n = (list, s) => (list.find(x => x.status === s) || { n: 0 }).n;
    el.innerHTML = `<h2 style="margin-top:0">Outpasses</h2><div class="tiles">${tile('orange', 'clock', 'Pending', n(r.outpasses, 'Pending'))}${tile('green', 'circle-check', 'Approved', n(r.outpasses, 'Approved'))}${tile('red', 'circle-xmark', 'Rejected', n(r.outpasses, 'Rejected'))}</div>
      <h2>Complaints</h2><div class="tiles">${tile('orange', 'folder-open', 'Open', n(r.complaints, 'Open'))}${tile('blue', 'spinner', 'In Progress', n(r.complaints, 'In Progress'))}${tile('green', 'circle-check', 'Resolved', n(r.complaints, 'Resolved'))}</div>
      <h2>Hostel occupancy</h2><div class="tiles">${tile('blue', 'bed', 'Total capacity', r.capacity)}${tile('purple', 'users', 'Occupied beds', r.occupied)}</div>`;
  },

  async profile(el) {
    const m = await api('/me');
    const row = (k, v) => v ? `<tr><th>${k}</th><td>${esc(v)}</td></tr>` : '';
    el.innerHTML = `<div class="tablewrap" style="max-width:520px"><table>${row('Name', m.name)}${row('Role', m.role)}${row('Enrollment no.', m.enrollment_no)}${row('Campus', m.campus)}${row('Academic year', m.academic_year)}${row('Branch', m.branch)}${row('Room', m.room_no)}${row('Email', m.email)}${row('Phone', m.phone)}</table></div>`;
  }
};

async function people(el, role) {
  const rows = await api('/users?role=' + role), admin = user.role === 'admin', w = role === 'warden', key = w ? 'wardens' : 'students';
  const form = admin ? `<form class="formcard" id="f" data-extra='{"role":"${role}"}' style="margin-bottom:20px;max-width:640px"><div class="two"><div><label>Name *</label><input name="name" required maxlength="100"></div><div><label>Campus *</label><select id="staffCampus" name="campus" required>${opts(CAMPUSES)}</select></div>
    ${w ? `<div><label>Employee ID *</label><input name="employee_id" required minlength="2" maxlength="40" pattern="[A-Za-z0-9][A-Za-z0-9._\\-]{1,39}"></div>
           <div><label>Hostel assignment *</label><select id="staffHostel" name="hostel_name" required><option value="">Select campus first</option></select></div>
           <div><label>RGUKT email *</label><input type="email" name="email" required maxlength="40" pattern="[A-Za-z0-9._\\x2d]+@rgukt\\.ac\\.in" title="Use a wardenname@rgukt.ac.in address"></div>
           <div><label>Password *</label><input type="password" name="password" required minlength="8" autocomplete="new-password"></div>`
        : `<div><label>Enrollment no. *</label><input name="enrollment_no" required></div><div><label>Date of birth *</label><input type="date" name="dob" required></div>
           <div><label>Academic year *</label><select name="academic_year" required>${opts(YEARS)}</select></div><div><label>Gender *</label><select name="gender" required>${opts(['Male', 'Female'])}</select></div>
           <div><label>Branch</label><input name="branch"></div><div><label>Email</label><input type="email" name="email"></div>
           <div><label>Initial password *</label><input type="password" name="password" required minlength="8" autocomplete="new-password"></div>`}
    <div><label>Phone</label><input name="phone"></div></div>
    <button class="btn" style="margin-top:14px">Add ${w ? 'Warden' : 'Student'}</button><div class="out"></div></form>` : '';
  el.innerHTML = form + table(w ? ['Name', 'Email', 'Campus', ''] : ['Name', 'Enrollment', 'Campus', 'Year', 'Gender', 'Room', ''],
    rows.map(u => `<tr><td>${esc(u.name)}</td>${w ? `<td>${esc(u.email)}</td><td>${esc(u.campus)}</td>` : `<td>${esc(u.enrollment_no)}</td><td>${esc(u.campus)}</td><td>${esc(u.academic_year)}</td><td>${esc(u.gender || '-')}</td><td>${esc(u.room_no || '-')}</td>`}
    <td>${admin ? `<button class="btn red sm" data-del="${u.id}">Delete</button>` : ''}</td></tr>`));
  if (admin) {
    bindForm('f', '/users', refresh(key));
    if (w) {
      const campus = el.querySelector('#staffCampus'), hostel = el.querySelector('#staffHostel');
      campus.addEventListener('change', async () => {
        hostel.innerHTML = '<option value="">Loading hostels…</option>';
        hostel.disabled = true;
        try {
          const names = await api('/auth/hostels?campus=' + encodeURIComponent(campus.value));
          hostel.innerHTML = '<option value="">Select hostel assignment</option>' +
            names.map(name => `<option value="${esc(name)}">${esc(name)}</option>`).join('');
        } catch (error) {
          hostel.innerHTML = '<option value="">Unable to load hostels</option>';
          show(el.querySelector('.out'), error.message);
        } finally {
          hostel.disabled = false;
        }
      });
    }
    el.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => { if (confirm('Delete this user?')) { await api('/users/' + b.dataset.del, { method: 'DELETE' }); go(key); } });
  }
}
(async () => {
  try {
    const authenticatedUser = await api('/me');
    if (!MENUS[authenticatedUser.role]) {
      logout();
      return;
    }
    user = authenticatedUser;
    ROLE = user.role[0].toUpperCase() + user.role.slice(1);
    TITLES.home = ROLE + ' Dashboard';
    TITLES.students = user.role === 'warden' ? 'Students' : 'Student Management';
    TITLES.mess = user.role === 'warden' ? 'Mess Management' : 'Mess Menu';
    localStorage.setItem('user', JSON.stringify(user));
    const wanted = location.hash.slice(1);
    go(MENUS[user.role].some(m => m[0] === wanted) ? wanted : 'home');
  } catch {
    logout();
  }
})();
