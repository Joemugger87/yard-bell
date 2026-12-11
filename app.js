// In-memory storage only (avoids SecurityError in sandboxed frames)
const _memStore = Object.create(null);
function storeGet(key) {
  return Object.prototype.hasOwnProperty.call(_memStore, key) ? _memStore[key] : null;
}
function storeSet(key, value) {
  _memStore[key] = String(value);
}
function storeRemove(key) {
  delete _memStore[key];
}

const ARRIVALS_KEY = 'yardbell_arrivals';
const HOT_KEY = 'yardbell_hot_requests';
const SETTINGS_KEY = 'yardbell_settings';
const DEFAULT_TOPIC = 'yardbell-agadocktool';

class YardBellApp {
  constructor() {
    this.arrivals = this.load(ARRIVALS_KEY, []);
    this.hotRequests = this.load(HOT_KEY, []);
    this.settings = this.loadSettings();
    this.currentView = 'checkin';
    this.hasSignatureInk = false;
    this.init();
  }
  load(key, sample) {
    try {
      const stored = storeGet(key);
      if (stored) return JSON.parse(stored);
    } catch (e) {}
    storeSet(key, JSON.stringify(sample));
    return sample.slice();
  }
  save(key, data) {
    storeSet(key, JSON.stringify(data));
  }
  loadSettings() {
    try {
      const s = storeGet(SETTINGS_KEY);
      if (s) return JSON.parse(s);
    } catch (e) {}
    return { ntfyTopic: DEFAULT_TOPIC };
  }
  saveSettings() {
    storeSet(SETTINGS_KEY, JSON.stringify(this.settings));
  }
  init() {
    var self = this;
    this.bindNavigation();
    this.setupSignaturePad();
    this.showView('checkin');
    this.renderDashboard();
    this.renderHotList();
    this.populateHotSelect();
    var topicInput = document.getElementById('ntfyTopic');
    if (topicInput) {
      topicInput.value = this.settings.ntfyTopic || DEFAULT_TOPIC;
      topicInput.addEventListener('change', function () {
        self.settings.ntfyTopic = topicInput.value.trim() || DEFAULT_TOPIC;
        self.saveSettings();
      });
    }
    var checkinForm = document.getElementById('checkinForm');
    if (checkinForm) {
      checkinForm.addEventListener('submit', function (e) { self.handleCheckIn(e); });
    }
    var submitBtn = document.getElementById('checkinSubmit');
    if (submitBtn) {
      submitBtn.addEventListener('click', function (e) {
        e.preventDefault();
        self.handleCheckIn(e);
      });
    }
    var hotForm = document.getElementById('hotRequestForm');
    if (hotForm) {
      hotForm.addEventListener('submit', function (e) { self.handleHotRequest(e); });
    }
    var newBtn = document.getElementById('newCheckinBtn');
    if (newBtn) {
      newBtn.addEventListener('click', function () { self.showView('checkin'); });
    }
    var enableBtn = document.getElementById('enableNotifs');
    if (enableBtn) {
      enableBtn.addEventListener('click', function () { self.enableNotifs(); });
    }
    var testBtn = document.getElementById('testPush');
    if (testBtn) {
      testBtn.addEventListener('click', function () {
        self.pushAlert('Yard Bell Test', 'Test buzz — receiver channel is working.', true);
        self.flash('Test alert sent. Check the ntfy app on the receiver phone.');
      });
    }
    setInterval(function () { self.checkOverdue(); }, 30000);
  }
  flash(msg) {
    var el = document.getElementById('flashMsg');
    if (el) {
      el.textContent = msg;
      el.style.display = 'block';
      setTimeout(function () { el.style.display = 'none'; }, 4000);
    } else {
      alert(msg);
    }
  }
  bindNavigation() {
    var self = this;
    var buttons = document.querySelectorAll('[data-view]');
    for (var i = 0; i < buttons.length; i++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          var view = btn.getAttribute('data-view');
          self.showView(view);
          if (view === 'dashboard') self.renderDashboard();
          if (view === 'hot') self.renderHotList();
        });
      })(buttons[i]);
    }
  }
  showView(view) {
    var views = document.querySelectorAll('.view');
    for (var i = 0; i < views.length; i++) views[i].classList.remove('active');
    var target = document.getElementById(view + '-view');
    if (target) target.classList.add('active');
    var navBtns = document.querySelectorAll('nav button');
    for (var j = 0; j < navBtns.length; j++) navBtns[j].classList.remove('active');
    var activeBtn = document.querySelector('nav button[data-view="' + view + '"]');
    if (activeBtn) activeBtn.classList.add('active');
    this.currentView = view;
  }
  async enableNotifs() {
    try {
      if (!('Notification' in window)) {
        this.flash('Notifications not supported here. Use the ntfy app.');
        return;
      }
      var perm = await Notification.requestPermission();
      if (perm === 'granted') {
        this.flash('On-device alerts enabled.');
        var btn = document.getElementById('enableNotifs');
        if (btn) btn.textContent = 'Alerts Enabled';
      } else {
        this.flash('Use the ntfy app for always-on buzz.');
      }
    } catch (e) {
      this.flash('Use the ntfy app for always-on buzz.');
    }
  }
  showLocalNotification(title, body, tag) {
    try {
      if (!('Notification' in window) || Notification.permission !== 'granted') return;
      new Notification(title, { body: body, tag: tag || 'yardbell', renotify: true, vibrate: [300, 100, 300, 100, 500], requireInteraction: true });
    } catch (e) {}
  }
  async pushAlert(title, body, highPriority) {
    var topic = (this.settings.ntfyTopic || DEFAULT_TOPIC).replace(/[^a-zA-Z0-9_-]/g, '');
    if (!topic) return;
    try {
      await fetch('https://ntfy.sh/' + topic, {
        method: 'POST',
        headers: { Title: title, Priority: highPriority ? '5' : '4', Tags: highPriority ? 'warning,truck' : 'truck' },
        body: body
      });
    } catch (e) { console.warn('Push failed', e); }
  }
  setupSignaturePad() {
    var self = this;
    var canvas = document.getElementById('signatureCanvas');
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var drawing = false;
    function resize() {
      var rect = canvas.getBoundingClientRect();
      var w = Math.max(rect.width, 300);
      var h = Math.max(rect.height, 160);
      canvas.width = w;
      canvas.height = h;
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#1E2229';
      self.hasSignatureInk = false;
    }
    resize();
    function getPos(e) {
      var rect = canvas.getBoundingClientRect();
      var clientX = e.touches ? e.touches[0].clientX : e.clientX;
      var clientY = e.touches ? e.touches[0].clientY : e.clientY;
      return { x: ((clientX - rect.left) / rect.width) * canvas.width, y: ((clientY - rect.top) / rect.height) * canvas.height };
    }
    function start(e) { drawing = true; var pos = getPos(e); ctx.beginPath(); ctx.moveTo(pos.x, pos.y); e.preventDefault(); }
    function draw(e) {
      if (!drawing) return;
      var pos = getPos(e);
      ctx.lineTo(pos.x, pos.y);
      ctx.stroke();
      self.hasSignatureInk = true;
      e.preventDefault();
    }
    function stop() { drawing = false; }
    canvas.addEventListener('mousedown', start);
    canvas.addEventListener('mousemove', draw);
    canvas.addEventListener('mouseup', stop);
    canvas.addEventListener('mouseleave', stop);
    canvas.addEventListener('touchstart', start, { passive: false });
    canvas.addEventListener('touchmove', draw, { passive: false });
    canvas.addEventListener('touchend', stop);
    var clearBtn = document.getElementById('clearSignature');
    if (clearBtn) {
      clearBtn.addEventListener('click', function () {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        self.hasSignatureInk = false;
      });
    }
  }
  getSignatureData() {
    if (!this.hasSignatureInk) return null;
    var canvas = document.getElementById('signatureCanvas');
    if (!canvas) return null;
    try { return canvas.toDataURL('image/png'); } catch (e) { return 'signed'; }
  }
  handleCheckIn(e) {
    if (e && e.preventDefault) e.preventDefault();
    var nameEl = document.getElementById('driverName');
    var companyEl = document.getElementById('companyName');
    var name = nameEl ? nameEl.value.trim() : '';
    var company = companyEl ? companyEl.value.trim() : '';
    var hotEl = document.getElementById('hotItem');
    var hot = hotEl ? hotEl.checked : false;
    var linkedHotEl = document.getElementById('linkedHot');
    var linkedHotId = linkedHotEl ? linkedHotEl.value : '';
    var signature = this.getSignatureData();
    if (!name || !company) { this.flash('Please enter driver name and company.'); return; }
    if (!signature) { this.flash('Please sign in the signature box, then tap Complete Check-In.'); return; }
    var linked = null;
    if (linkedHotId) {
      for (var i = 0; i < this.hotRequests.length; i++) {
        if (this.hotRequests[i].id === linkedHotId) { linked = this.hotRequests[i]; break; }
      }
    }
    var arrival = {
      id: 'arr_' + Date.now(), driverName: name, company: company, arrivalTime: Date.now(), status: 'Waiting',
      hot: hot || !!linked, linkedHotId: linked ? linked.id : null,
      partNumber: linked ? linked.partNumber : null, partDescription: linked ? linked.description : null,
      job: linked ? linked.job : null, signature: signature
    };
    this.arrivals.unshift(arrival);
    this.save(ARRIVALS_KEY, this.arrivals);
    if (nameEl) nameEl.value = '';
    if (companyEl) companyEl.value = '';
    if (hotEl) hotEl.checked = false;
    if (linkedHotEl) linkedHotEl.value = '';
    var canvas = document.getElementById('signatureCanvas');
    if (canvas) canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
    this.hasSignatureInk = false;
    this.showConfirmation(arrival);
    this.renderDashboard();
    this.populateHotSelect();
    var body = name + ' from ' + company + ' checked in.';
    if (arrival.hot && linked) body = 'HOT: ' + linked.partNumber + ' — ' + linked.description + ' for ' + linked.job + '. Driver: ' + name + ' (' + company + ').';
    else if (arrival.hot) body = 'HOT arrival — ' + name + ' (' + company + '). Receive now.';
    this.showLocalNotification(arrival.hot ? 'HOT ARRIVAL' : 'New Arrival', body, arrival.id);
    this.pushAlert(arrival.hot ? 'HOT ARRIVAL' : 'New Arrival', body, arrival.hot);
  }
  showConfirmation(arrival) {
    var time = new Date(arrival.arrivalTime).toLocaleString();
    var extra = '';
    if (arrival.hot && arrival.partNumber) {
      extra = '<p style="color:#FFBF00;font-weight:700;">HOT PART</p><p><strong>Part:</strong> ' + this.escape(arrival.partNumber) + '</p><p><strong>Desc:</strong> ' + this.escape(arrival.partDescription || '') + '</p><p><strong>Job:</strong> ' + this.escape(arrival.job || '') + '</p>';
    } else if (arrival.hot) {
      extra = '<p style="color:#FFBF00;font-weight:700;">HOT ITEM — receiver alerted</p>';
    }
    var details = document.getElementById('confirmDetails');
    if (details) {
      details.innerHTML = '<p><strong>Driver:</strong> ' + this.escape(arrival.driverName) + '</p><p><strong>Company:</strong> ' + this.escape(arrival.company) + '</p><p><strong>Arrival:</strong> ' + time + '</p>' + extra + '<p class="meta">Status: Waiting for receiver</p>';
    }
    this.showView('confirmation');
  }
  populateHotSelect() {
    var sel = document.getElementById('linkedHot');
    if (!sel) return;
    var open = [];
    for (var i = 0; i < this.hotRequests.length; i++) if (this.hotRequests[i].status === 'Open') open.push(this.hotRequests[i]);
    sel.innerHTML = '<option value="">— None / general hot —</option>';
    for (var j = 0; j < open.length; j++) {
      var r = open[j];
      var opt = document.createElement('option');
      opt.value = r.id;
      opt.textContent = r.partNumber + ' · ' + r.job;
      sel.appendChild(opt);
    }
  }
  handleHotRequest(e) {
    if (e && e.preventDefault) e.preventDefault();
    var partNumber = ((document.getElementById('partNumber') || {}).value || '').trim();
    var description = ((document.getElementById('partDescription') || {}).value || '').trim();
    var job = ((document.getElementById('jobName') || {}).value || '').trim();
    var requestedBy = ((document.getElementById('requestedBy') || {}).value || '').trim();
    if (!partNumber || !description || !job) { this.flash('Part number, description, and job are required.'); return; }
    var req = { id: 'hot_' + Date.now(), partNumber: partNumber, description: description, job: job, requestedBy: requestedBy || 'Employee', createdAt: Date.now(), status: 'Open' };
    this.hotRequests.unshift(req);
    this.save(HOT_KEY, this.hotRequests);
    var form = document.getElementById('hotRequestForm');
    if (form) form.reset();
    this.renderHotList();
    this.populateHotSelect();
    var msg = partNumber + ' — ' + description + ' | Job: ' + job + ' (by ' + req.requestedBy + ')';
    this.showLocalNotification('New HOT Request', msg, req.id);
    this.pushAlert('New HOT Request', msg, true);
    this.flash('Hot request logged. Receiver has been alerted.');
  }
  fulfillHot(id) {
    for (var i = 0; i < this.hotRequests.length; i++) {
      if (this.hotRequests[i].id === id) { this.hotRequests[i].status = 'Filled'; this.hotRequests[i].filledAt = Date.now(); break; }
    }
    this.save(HOT_KEY, this.hotRequests);
    this.renderHotList();
  }
  renderHotList() {
    var container = document.getElementById('hotList');
    if (!container) return;
    var self = this;
    var open = [], filled = [];
    for (var i = 0; i < this.hotRequests.length; i++) {
      if (this.hotRequests[i].status === 'Open') open.push(this.hotRequests[i]);
      else if (this.hotRequests[i].status === 'Filled') filled.push(this.hotRequests[i]);
    }
    filled = filled.slice(0, 8);
    if (!open.length && !filled.length) { container.innerHTML = '<div class="empty-state">No hot part requests yet.</div>'; return; }
    var html = '';
    if (open.length) {
      html += '<h3 class="section-label">Open HOT requests</h3>';
      for (var o = 0; o < open.length; o++) {
        var item = open[o];
        var age = Math.floor((Date.now() - item.createdAt) / 60000);
        html += '<div class="arrival-card hot"><div class="arrival-info"><div class="arrival-header"><div><div class="driver-name"><span class="status-badge status-Hot">HOT</span> ' + this.escape(item.partNumber) + '</div><div class="company">' + this.escape(item.description) + '</div></div></div><div class="meta"><strong>Job:</strong> ' + this.escape(item.job) + '</div><div class="meta">Requested by ' + this.escape(item.requestedBy) + ' · ' + age + ' min ago</div></div><div class="actions"><button type="button" class="btn btn-small fulfill-btn" data-id="' + item.id + '">Mark Filled</button></div></div>';
      }
    }
    if (filled.length) {
      html += '<h3 class="section-label">Recently filled</h3>';
      for (var f = 0; f < filled.length; f++) {
        var fr = filled[f];
        html += '<div class="arrival-card Complete"><div class="arrival-info"><div class="driver-name">' + this.escape(fr.partNumber) + '</div><div class="company">' + this.escape(fr.description) + '</div><div class="meta">Job: ' + this.escape(fr.job) + ' · Filled</div></div></div>';
      }
    }
    container.innerHTML = html;
    var btns = container.querySelectorAll('.fulfill-btn');
    for (var b = 0; b < btns.length; b++) {
      (function (btn) {
        btn.addEventListener('click', function () { self.fulfillHot(btn.getAttribute('data-id')); });
      })(btns[b]);
    }
  }
  renderDashboard() {
    this.populateHotSelect();
    var container = document.getElementById('queueList');
    if (!container) return;
    var self = this;
    var active = [], completed = [];
    for (var i = 0; i < this.arrivals.length; i++) {
      if (this.arrivals[i].status !== 'Complete') active.push(this.arrivals[i]);
      else completed.push(this.arrivals[i]);
    }
    completed = completed.slice(0, 5);
    if (!active.length && !completed.length) { container.innerHTML = '<div class="empty-state">No arrivals in queue.</div>'; return; }
    var html = '';
    for (var a = 0; a < active.length; a++) {
      var arr = active[a];
      var waitMin = Math.floor((Date.now() - arr.arrivalTime) / 60000);
      var isOverdue = arr.status === 'Waiting' && waitMin >= 5;
      var timeStr = new Date(arr.arrivalTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      var hotBadge = arr.hot ? '<span class="status-badge status-Hot">HOT</span> ' : '';
      var partLine = arr.partNumber ? '<div class="meta"><strong>' + this.escape(arr.partNumber) + '</strong> — ' + this.escape(arr.partDescription || '') + '</div><div class="meta">Job: ' + this.escape(arr.job || '') + '</div>' : '';
      html += '<div class="arrival-card ' + arr.status + (isOverdue ? ' overdue' : '') + (arr.hot ? ' hot' : '') + '" data-id="' + arr.id + '"><div class="arrival-info"><div class="arrival-header"><div><div class="driver-name">' + hotBadge + this.escape(arr.driverName) + '</div><div class="company">' + this.escape(arr.company) + '</div></div><span class="status-badge status-' + arr.status + '">' + arr.status + '</span></div>' + partLine + '<div class="meta">Arrived ' + timeStr + ' · <span class="wait-time' + (isOverdue ? ' overdue' : '') + '">' + waitMin + ' min' + (isOverdue ? ' — OVERDUE' : '') + '</span></div></div><div class="actions">' + this.getStatusActions(arr) + '</div></div>';
    }
    if (completed.length) {
      html += '<h3 class="section-label">Recently completed</h3>';
      for (var c = 0; c < completed.length; c++) {
        var done = completed[c];
        html += '<div class="arrival-card Complete"><div class="arrival-info"><div class="driver-name">' + this.escape(done.driverName) + '</div><div class="company">' + this.escape(done.company) + '</div><div class="meta">Completed</div></div></div>';
      }
    }
    container.innerHTML = html;
    var actionBtns = container.querySelectorAll('.action-btn');
    for (var x = 0; x < actionBtns.length; x++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          var card = btn.closest('.arrival-card');
          if (!card) return;
          self.updateStatus(card.getAttribute('data-id'), btn.getAttribute('data-action'));
        });
      })(actionBtns[x]);
    }
  }
  getStatusActions(arr) {
    if (arr.status === 'Waiting') return '<button type="button" class="btn btn-small action-btn" data-action="Acknowledged">Acknowledge</button>';
    if (arr.status === 'Acknowledged') return '<button type="button" class="btn btn-small action-btn" data-action="Receiving">Start Receiving</button>';
    if (arr.status === 'Receiving') return '<button type="button" class="btn btn-small action-btn" data-action="Complete">Mark Complete</button>';
    return '';
  }
  updateStatus(id, newStatus) {
    for (var i = 0; i < this.arrivals.length; i++) {
      if (this.arrivals[i].id === id) {
        this.arrivals[i].status = newStatus;
        if (newStatus === 'Complete' && this.arrivals[i].linkedHotId) this.fulfillHot(this.arrivals[i].linkedHotId);
        break;
      }
    }
    this.save(ARRIVALS_KEY, this.arrivals);
    this.renderDashboard();
  }
  checkOverdue() {
    for (var i = 0; i < this.arrivals.length; i++) {
      var arr = this.arrivals[i];
      if (arr.status !== 'Waiting') continue;
      if (Date.now() - arr.arrivalTime <= 5 * 60 * 1000) continue;
      var key = 'notified-' + arr.id;
      if (storeGet(key)) continue;
      var body = arr.partNumber ? arr.partNumber + ' for ' + (arr.job || 'job') + ' still waiting (' + arr.driverName + ').' : arr.driverName + ' (' + arr.company + ') waiting over 5 min.';
      this.showLocalNotification(arr.hot ? 'HOT — Still Waiting' : 'Arrival Overdue', body, 'overdue-' + arr.id);
      this.pushAlert(arr.hot ? 'HOT — Still Waiting' : 'Arrival Overdue', body, true);
      storeSet(key, '1');
    }
    if (this.currentView === 'dashboard') this.renderDashboard();
  }
  escape(str) {
    var div = document.createElement('div');
    div.textContent = str == null ? '' : String(str);
    return div.innerHTML;
  }
}

function startYardBell() {
  try { window.yardBell = new YardBellApp(); }
  catch (err) {
    console.error('Yard Bell failed to start', err);
    var el = document.getElementById('flashMsg');
    if (el) { el.style.display = 'block'; el.textContent = 'App error: ' + (err && err.message ? err.message : String(err)); }
  }
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startYardBell);
else startYardBell();
