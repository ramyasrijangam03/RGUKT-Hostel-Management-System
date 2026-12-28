// Injects the shared header and footer. Pages set <body data-page="about"> etc.
(function () {
  const active = document.body.dataset.page;
  const links = [['index.html', 'Home', 'home'], ['about.html', 'About', 'about'], ['services.html', 'Services', 'services'], ['notices.html', 'Notices', 'notices'], ['contact.html', 'Contact', 'contact']];
  const logo = '<span class="logo"><img src="images/logo.png" alt="" onerror="this.remove()"><i class="fa-solid fa-person-running"></i></span>';
  const h = document.getElementById('hdr');
  if (h) h.outerHTML = `<header class="topbar"><a class="brand" href="index.html">${logo}RGUKT HOSTEL PORTAL</a><nav>
    ${links.map(([u, t, k]) => `<a class="lnk ${k === active ? 'active' : ''}" href="${u}">${t}</a>`).join('')}
    ${localStorage.getItem('token') ? '<a class="btn-login" href="dashboard.html">Dashboard</a>' : '<a class="btn-login" href="login.html">Login</a>'}</nav></header>`;
  const f = document.getElementById('ftr');
  if (f) f.outerHTML = '<footer class="footer ' + (document.body.dataset.footer || '') + '">Rajiv Gandhi University of Knowledge Technologies © Hostel Administration</footer>';
})();
