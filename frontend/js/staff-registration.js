const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const role = params.get('role') || document.body.dataset.staffRole;
const isWarden = role === 'warden';
const validRole = isWarden || role === 'admin';

if (!validRole) {
  location.replace('login.html');
} else {
  const title = isWarden ? 'Warden Registration' : 'Admin Registration';
  $('panelTitle').textContent = title;
  $('panelDescription').textContent = `Register to request access to the ${isWarden ? 'warden' : 'admin'} dashboard`;
  $('formTitle').textContent = title;
  $('formDescription').textContent = `Fill in the details below to register as ${isWarden ? 'a warden' : 'an admin'}`;
  $('registerIcon').className = `fa-solid ${isWarden ? 'fa-user-plus' : 'fa-user-gear'}`;
  document.title = `${title} · RGUKT Hostel Portal`;

  const campus = $('staffCampus');
  const hostelField = $('hostelField');
  const designationField = $('designationField');
  const usernameLabel = $('usernameLabel');
  campus.innerHTML = '<option value="">Select campus</option>' +
    CAMPUSES.map(value => `<option value="${esc(value)}">${esc(value.replace('RGUKT ', ''))} Campus</option>`).join('');

  if (isWarden) {
    hostelField.hidden = false;
    $('staffHostel').required = true;
  } else {
    designationField.hidden = false;
    $('staffDesignation').required = true;
    usernameLabel.textContent = 'Admin Username';
  }

  campus.addEventListener('change', async () => {
    const select = $('staffHostel');
    select.innerHTML = '<option value="">Loading hostels…</option>';
    select.disabled = true;
    if (!campus.value) {
      select.innerHTML = '<option value="">Select campus first</option>';
      return;
    }
    try {
      const hostels = await api('/auth/hostels?campus=' + encodeURIComponent(campus.value));
      select.innerHTML = '<option value="">Select hostel assignment</option>' +
        hostels.map(value => `<option value="${esc(value)}">${esc(value)}</option>`).join('');
      if (!hostels.length) select.innerHTML = '<option value="">No configured hostels for this campus</option>';
    } catch (error) {
      select.innerHTML = '<option value="">Unable to load hostels</option>';
      show($('registrationMessage'), error.message);
    } finally {
      select.disabled = false;
    }
  });

  $('staffRegisterForm').addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const message = $('registrationMessage');
    const button = form.querySelector('button[type="submit"]');
    const password = $('staffPassword').value;
    const confirmPassword = $('staffConfirmPassword').value;
    message.textContent = '';

    if (!$('staffName').value.trim() ||
        !/^[A-Za-z0-9][A-Za-z0-9._-]{1,39}$/.test($('staffEmployeeId').value.trim()) ||
        !/^[A-Za-z0-9][A-Za-z0-9._-]{2,39}$/.test($('staffUsername').value.trim())) {
      show(message, 'Enter a full name, valid employee ID and valid username.');
      return;
    }
    const phone = $('staffPhone').value.trim();
    const phoneDigits = phone.replace(/\D/g, '').length;
    if (!/^[+0-9(). -]{7,15}$/.test(phone) || phoneDigits < 10 || phoneDigits > 15) {
      show(message, 'Enter a valid mobile number with 10 to 15 digits.');
      $('staffPhone').focus();
      return;
    }
    if (password !== confirmPassword) {
      show(message, 'Password and confirm password do not match.');
      $('staffConfirmPassword').focus();
      return;
    }
    if (new TextEncoder().encode(password).length > 72) {
      show(message, 'Password cannot exceed 72 UTF-8 bytes.');
      $('staffPassword').focus();
      return;
    }

    button.disabled = true;
    button.textContent = 'Submitting registration…';
    try {
      const registration = {
        role,
        name: $('staffName').value.trim(),
        employeeId: $('staffEmployeeId').value.trim(),
        email: $('staffEmail').value.trim(),
        phone: $('staffPhone').value.trim(),
        campus: campus.value,
        username: $('staffUsername').value.trim(),
        password,
        confirmPassword
      };
      if (isWarden) registration.hostelName = $('staffHostel').value;
      else registration.designation = $('staffDesignation').value;

      const result = await api('/auth/register-staff', { method: 'POST', body: registration });
      show(message, result.message, true);
      form.reset();
      $('staffHostel').innerHTML = '<option value="">Select campus first</option>';
      setTimeout(() => location.assign(`login.html?role=${encodeURIComponent(role)}&registered=1`), 1800);
    } catch (error) {
      show(message, error.message);
    } finally {
      button.disabled = false;
      button.textContent = 'Register';
    }
  });

  document.querySelectorAll('[data-toggle-password]').forEach(button => {
    button.addEventListener('click', () => {
      const input = $(button.dataset.togglePassword);
      const reveal = input.type === 'password';
      input.type = reveal ? 'text' : 'password';
      button.setAttribute('aria-label', reveal ? 'Hide password' : 'Show password');
      button.innerHTML = `<i class="fa-regular fa-eye${reveal ? '-slash' : ''}" aria-hidden="true"></i>`;
    });
  });
}
