(function(){
  const $ = sel => document.querySelector(sel);
  const nav = $('#nav');
  const setMsg = (el,msg,cls='msg') => { const e=$(el); if(e){ e.textContent=msg; e.className=cls; } };
  const CTX = '';

  // Build top nav based on role in session (ask backend)
  async function buildNav(){
    if(!nav) return;
    try{
      const r = await fetch('/api/auth/session');
      if(!r.ok) { nav.innerHTML = '<a href="/index.html">Login</a>'; return; }
      const s = await r.json();
      const linksCustomer = `
        <a href="/app/customer/dashboard.html">Dashboard</a>
        <a href="/app/customer/reservations.html">New Reservation</a>
        <a href="/app/bill.html">Billing</a>
        <a href="/help.html">Help</a>
        <a href="#" id="logoutBtn">Logout</a>`;
      const linksAdmin = `
        <a href="/app/admin/reservations.html">Reservations</a>
        <a href="/app/admin/users.html">Customers</a>
        <a href="/app/admin/rates.html">Rates</a>
        <a href="/help.html">Help</a>
        <a href="#" id="logoutBtn">Logout</a>`;
      nav.innerHTML = (s.role === 'ADMIN') ? linksAdmin : linksCustomer;
      const btn = $('#logoutBtn'); if(btn){ btn.addEventListener('click', async (e)=>{ e.preventDefault(); try{ await fetch('/api/auth/logout',{method:'POST'});}catch{} location.href='/index.html'; }); }
    }catch{ nav.innerHTML = '<a href="/index.html">Login</a>'; }
  }
  buildNav();

  // Login page
  const loginForm = $('#loginForm');
  if(loginForm){
    loginForm.addEventListener('submit', async ()=>{
      const username = $('#username').value.trim();
      const password = $('#password').value;
      if(!username || password.length<6){ setMsg('#loginMsg','Enter a valid username and 6+ char password'); return; }
      try{
        const res = await fetch('/api/auth/login', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({username,password}) });
        const ct = res.headers.get('content-type')||''; const data = ct.includes('json')? await res.json(): {message: await res.text()};
        if(res.ok){ location.href = (data.role==='ADMIN')? '/app/admin/reservations.html' : '/app/customer/dashboard.html'; }
        else{ setMsg('#loginMsg', data.message || `HTTP ${res.status}`); }
      }catch(e){ setMsg('#loginMsg','Network error'); }
    });
  }

  // Common: Search reservation (customer dashboard)
  const searchBtn = $('#searchBtn');
  if(searchBtn){
    searchBtn.addEventListener('click', async ()=>{
      const resNo = $('#searchResNo').value.trim();
      if(!resNo){ setMsg('#searchResult','Enter a reservation number'); return; }
      const r = await fetch(`/api/reservations?resNo=${encodeURIComponent(resNo)}`);
      const data = await r.json();
      $('#searchResult').textContent = JSON.stringify(data,null,2);
    });
  }

  // Customer: Create reservation
  const resForm = $('#reservationForm');
  if(resForm){
    resForm.addEventListener('submit', async ()=>{
      const payload = {
        reservationNumber: $('#resNo').value.trim(),
        guestName: $('#guestName').value.trim(),
        address: $('#address').value.trim(),
        contact: $('#contact').value.trim(),
        roomType: $('#roomType').value,
        checkIn: $('#checkIn').value,
        checkOut: $('#checkOut').value
      };
      if(!payload.reservationNumber||!payload.guestName||!payload.address||!payload.contact||!payload.checkIn||!payload.checkOut){ setMsg('#reserveMsg','Please fill all fields.'); return; }
      if(new Date(payload.checkOut) <= new Date(payload.checkIn)){ setMsg('#reserveMsg','Check-out must be after check-in.'); return; }
      const r = await fetch('/api/reservations', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload)});
      const data = await r.json();
      setMsg('#reserveMsg', r.ok? 'Reservation created' : (data.message||'Failed'));
    });
  }

  // Billing page
  const billBtn = $('#calcBillBtn');
  if(billBtn){
    billBtn.addEventListener('click', async ()=>{
      const resNo = $('#billResNo').value.trim();
      if(!resNo){ $('#billResult').textContent='Enter reservation number'; return; }
      const r = await fetch(`/api/billing?resNo=${encodeURIComponent(resNo)}`);
      const data = await r.json();
      const el = $('#billResult');
      if(r.ok){ el.innerHTML = `<div class="card"><h3>Bill</h3>
        <p>Reservation: <b>${data.reservationNumber}</b></p>
        <p>Guest: ${data.guestName}</p>
        <p>Room Type: ${data.roomType}</p>
        <p>Nights: ${data.nights}</p>
        <p>Rate: LKR ${data.rate}</p>
        <p><b>Total: LKR ${data.total}</b></p></div>`;
      } else { el.textContent = data.message || 'Failed'; }
    });
  }

  // Admin: Load all reservations
  const loadAllBtn = $('#loadAllBtn');
  if(loadAllBtn){
    loadAllBtn.addEventListener('click', async ()=>{
      const r = await fetch('/api/reservations/all');
      const list = await r.json();
      const tbl = $('#resTable');
      if(!r.ok){ tbl.innerHTML = '<tr><td>Error loading</td></tr>'; return; }
      const rows = list.map(x=>`<tr><td>${x.reservationNumber}</td><td>${x.guestName}</td><td>${x.roomType}</td><td>${x.checkIn}</td><td>${x.checkOut}</td></tr>`).join('');
      tbl.innerHTML = `<tr><th>Res No</th><th>Guest</th><th>Room</th><th>Check-in</th><th>Check-out</th></tr>${rows}`;
    });
  }

  // Admin: Update reservation
  const updateForm = $('#updateResForm');
  if(updateForm){
    updateForm.addEventListener('submit', async ()=>{
      const payload = { resNo: $('#u_resNo').value.trim(), roomType: $('#u_roomType').value, checkIn: $('#u_checkIn').value, checkOut: $('#u_checkOut').value };
      const r = await fetch('/api/reservations', { method:'PUT', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload)});
      const data = await r.json();
      alert(data.message || (r.ok? 'Updated': 'Failed'));
    });
  }

  // Admin: Delete reservation
  const deleteBtn = $('#deleteBtn');
  if(deleteBtn){
    deleteBtn.addEventListener('click', async ()=>{
      const resNo = $('#d_resNo').value.trim();
      const r = await fetch(`/api/reservations?resNo=${encodeURIComponent(resNo)}`, { method:'DELETE' });
      const data = await r.json();
      setMsg('#deleteMsg', data.message || (r.ok? 'Deleted' : 'Failed'));
    });
  }

  // Admin: Create customer
  const userForm = $('#userForm');
  if(userForm){
    userForm.addEventListener('submit', async ()=>{
      const payload = { username: $('#c_username').value.trim(), password: $('#c_password').value, name: $('#c_guestName').value.trim(), address: $('#c_address').value.trim(), contact: $('#c_contact').value.trim() };
      const r = await fetch('/api/users', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload)});
      const data = await r.json();
      setMsg('#userMsg', data.message || (r.ok? 'Created' : 'Failed'));
    });
  }

  // Admin: Rates load/update
  const loadRatesBtn = $('#loadRatesBtn');
  if(loadRatesBtn){
    loadRatesBtn.addEventListener('click', async ()=>{
      const r = await fetch('/api/rooms/rates');
      const arr = await r.json();
      const tbl = $('#ratesTable');
      if(!r.ok){ tbl.innerHTML='<tr><td>Error</td></tr>'; return; }
      const rows = arr.map(x=>`<tr><td>${x.roomType}</td><td>${x.rate}</td></tr>`).join('');
      tbl.innerHTML = `<tr><th>Room Type</th><th>Rate (LKR)</th></tr>${rows}`;
    });
  }
  const rateForm = $('#rateForm');
  if(rateForm){
    rateForm.addEventListener('submit', async ()=>{
      const payload = { roomType: $('#rate_roomType').value, rate: parseFloat($('#rate_value').value) };
      const r = await fetch('/api/rooms/rates', { method:'PUT', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload)});
      const data = await r.json();
      setMsg('#rateMsg', data.message || (r.ok? 'Updated' : 'Failed'));
    });
  }
})();
