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
const SAMPLE_ARRIVALS = [];
const SAMPLE_HOT = [];

class YardBellApp {
  constructor() {
    this.arrivals = this.load(ARRIVALS_KEY, SAMPLE_ARRIVALS);
    this.hotRequests = this.load(HOT_KEY, SAMPLE_HOT);
    this.settings = this.loadSettings();
    this.currentView = 'checkin';
    this.init();
  }
  load(key, sample) {
    try {
      const stored = storeGet(key);
      if (stored) return JSON.parse(stored);
    } catch (e) {}
    storeSet(key, JSON.stringify(sample));
    return [...sample];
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
    this.bindNavigation();
    this.setupSignaturePad();
    this.showView('checkin');
    this.renderDashboard();
    this.renderHotList();
    this.requestNotificationPermission();
    this.checkOverdue();
    setInterval(() => this.checkOverdue(), 30000);
    const topicInput = document.getElementById('ntfyTopic');
    if (topicInput) {
      topicInput.value = this.settings.ntfyTopic || DEFAULT_TOPIC;
      topicInput.addEventListener('change', () => {
        this.settings.ntfyTopic = topicInput.value.trim() || DEFAULT_TOPIC;
        this.saveSettings();
      });
    }
    document.getElementById('hotRequestForm')?.addEventListener('submit', (e) => this.handleHotRequest(e));
    document.getElementById('checkinForm')?.addEventListener('submit', (e) => this.handleCheckIn(e));
    document.getElementById('newCheckinBtn')?.addEventListener('click', () => this.showView('checkin'));
    document.getElementById('enableNotifs')?.addEventListener('click', () => this.enableNotifs());
    document.getElementById('testPush')?.addEventListener('click', () => {
      this.pushAlert('Yard Bell Test', 'Test buzz — receiver channel is working.', true);
      alert('Test alert sent. Open the ntfy app on the receiver phone to confirm.');
    });
  }
  bindNavigation() {
    document.querySelectorAll('[data-view]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const view = btn.getAttribute('data-view');
        this.showView(view);
        if (view === 'dashboard') this.renderDashboard();
        if (view === 'hot') this.renderHotList();
      });
    });
  }
  showView(view) {
    document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
    document.getElementById(view + '-view')?.classList.add('active');
    document.querySelectorAll('nav button').forEach((b) => b.classList.remove('active'));
    document.querySelector('nav button[data-view="' + view + '"]')?.classList.add('active');
    this.currentView = view;
  }
  async requestNotificationPermission() {
    if (!('Notification' in window)) return;
    if (Notification.permission !== 'default') return;
    try { await Notification.requestPermission(); } catch (e) {}
  }
  async enableNotifs() {
    if (!('Notification' in window)) {
      alert('Notifications not supported here.');
      return;
    }
    try {
      const perm = await Notification.requestPermission();
      if (perm === 'granted') {
        this.showLocalNotification('Yard Bell', 'On-device alerts enabled.');
        const btn = document.getElementById('enableNotifs');
        if (btn) btn.textContent = 'Alerts Enabled';
      } else {
        alert('Allow notifications in phone settings, or use the ntfy app for always-on buzz.');
      }
    } catch (e) {
      alert('Use the ntfy app for always-on buzz on this device.');
    }
  }
  showLocalNotification(title, body, tag) {
    try {
      if (!('Notification' in window) || Notification.permission !== 'granted') return;
      new Notification(title, {
        body: body,
        tag: tag || 'yardbell',
        renotify: true,
        vibrate: [300, 100, 300, 100, 500],
        requireInteraction: true
      });
    } catch (e) {}
  }
  async pushAlert(title, body, highPriority) {
    const topic = (this.settings.ntfyTopic || DEFAULT_TOPIC).replace(/[^a-zA-Z0-9_-]/g, '');
    if (!topic) return;
    try {
      await fetch('https://ntfy.sh/' + topic, {
        method: 'POST',
        headers: {
          Title: title,
          Priority: highPriority ? '5' : '4',
          Tags: highPriority ? 'warning,truck' : 'truck'
        },
        body: body
      });
    } catch (e) {
      console.warn('Push failed', e);
    }
  }
  setupSignaturePad() {
    const canvas = document.getElementById('signatureCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let drawing = false;
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      canvas.width = rect.width * window.devicePixelRatio;
      canvas.height = rect.height * window.devicePixelRatio;
      ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#1E2229';
    };
    resize();
    window.addEventListener('resize', resize);
    const getPos = (e) => {
      const rect = canvas.getBoundingClientRect();
      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      const clientY = e.touches ? e.touches[0].clientY : e.clientY;
      return { x: clientX - rect.left, y: clientY - rect.top };
    };
    const start = (e) => {
      drawing = true;
      const pos = getPos(e);
      ctx.beginPath();
      ctx.moveTo(pos.x, pos.y);
      e.preventDefault();
    };
    const draw = (e) => {
      if (!drawing) return;
      const pos = getPos(e);
      ctx.lineTo(pos.x, pos.y);
      ctx.stroke();
      e.preventDefault();
    };
    const stop = () => { drawing = false; };
    canvas.addEventListener('mousedown', start);
    canvas.addEventListener('mousemove', draw);
    canvas.addEventListener('mouseup', stop);
    canvas.addEventListener('mouseleave', stop);
    canvas.addEventListener('touchstart', start, { passive: false });
    canvas.addEventListener('touchmove', draw, { passive: false });
    canvas.addEventListener('touchend', stop);
    document.getElementById('clearSignature')?.addEventListener('click', () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    });
  }
  getSignatureData() {
    const canvas = document.getElementById('signatureCanvas');
    if (!canvas) return null;
    const blank = document.createElement('canvas');
    blank.width = canvas.width;
    blank.height = canvas.height;
    if (canvas.toDataURL() === blank.toDataURL()) return null;
    return canvas.toDataURL('image/png');
  }
  handleHotRequest(e) {
    e.preventDefault();
    const partNumber = document.getElementById('partNumber').value.trim();
    const description = document.getElementById('partDescription').value.trim();
    const job = document.getElementById('jobName').value.trim();
    const requestedBy = document.getElementById('requestedBy').value.trim();
    if (!partNumber || !description || !job) {
      alert('Part number, description, and job are required.');
      return;
    }
    const req = {
      id: 'hot_' + Date.now(),
      partNumber: partNumber,
      description: description,
      job: job,
      requestedBy: requestedBy || 'Employee',
      createdAt: Date.now(),
      status: 'Open'
    };
    this.hotRequests.unshift(req);
    this.save(HOT_KEY, this.hotRequests);
    document.getElementById('hotRequestForm').reset();
    this.renderHotList();
    const msg = partNumber + ' — ' + description + ' | Job: ' + job + ' (by ' + req.requestedBy + ')';
    this.showLocalNotification('New HOT Request', msg, req.id);
    this.pushAlert('New HOT Request', msg, true);
    alert('Hot request logged. Receiver has been alerted.');
  }
  fulfillHot(id) {
    const req = this.hotRequests.find(function (r) { return r.id === id; });
    if (!req) return;
    req.status = 'Filled';
    req.filledAt = Date.now();
    this.save(HOT_KEY, this.hotRequests);
    this.renderHotList();
  }
  renderHotList() {
    const container = document.getElementById('hotList');
    if (!container) return;
    const open = this.hotRequests.filter(function (r) { return r.status === 'Open'; });
    const filled = this.hotRequests.filter(function (r) { return r.status === 'Filled'; }).slice(0, 8);
    if (!open.length && !filled.length) {
      container.innerHTML = '<div class="empty-state">No hot part requests yet.</div>';
      return;
    }
    var self = this;
    var html = '';
    if (open.length) {
      html += '<h3 class="section-label">Open HOT requests</h3>';
      open.forEach(function (r) {
        var age = Math.floor((Date.now() - r.createdAt) / 60000);
        html += '<div class="arrival-card hot" data-hot-id="' + r.id + '">' +
          '<div class="arrival-info"><div class="arrival-header"><div>' +
          '<div class="driver-name"><span class="status-badge status-Hot">HOT</span> ' + self.escape(r.partNumber) + '</div>' +
          '<div class="company">' + self.escape(r.description) + '</div></div></div>' +
          '<div class="meta"><strong>Job:</strong> ' + self.escape(r.job) + '</div>' +
          '<div class="meta">Requested by ' + self.escape(r.requestedBy) + ' · ' + age + ' min ago</div></div>' +
          '<div class="actions"><button class="btn btn-small fulfill-btn" data-id="' + r.id + '">Mark Filled</button></div></div>';
      });
    }
    if (filled.length) {
      html += '<h3 class="section-label">Recently filled</h3>';
      filled.forEach(function (r) {
        html += '<div class="arrival-card Complete"><div class="arrival-info">' +
          '<div class="driver-name">' + self.escape(r.partNumber) + '</div>' +
          '<div class="company">' + self.escape(r.description) + '</div>' +
          '<div class="meta">Job: ' + self.escape(r.job) + ' · Filled</div></div></div>';
      });
    }
    container.innerHTML = html;
    container.querySelectorAll('.fulfill-btn').forEach(function (btn) {
      btn.addEventListener('click', function () { self.fulfillHot(btn.dataset.id); });
    });
  }
  handleCheckIn(e) {
    e.preventDefault();
    var name = document.getElementById('driverName').value.trim();
    var company = document.getElementById('companyName').value.trim();
    var hotEl = document.getElementById('hotItem');
    var hot = hotEl ? hotEl.checked : false;
    var linkedHotEl = document.getElementById('linkedHot');
    var linkedHotId = linkedHotEl ? linkedHotEl.value : '';
    var signature = this.getSignatureData();
    if (!name || !company) {
      alert('Please enter driver name and company.');
      return;
    }
    if (!signature) {
      alert('Please provide a signature.');
      return;
    }
    var linked = null;
    if (linkedHotId) {
      linked = this.hotRequests.find(function (r) { return r.id === linkedHotId; }) || null;
    }
    var arrival = {
      id: 'arr_' + Date.now(),
      driverName: name,
      company: company,
      arrivalTime: Date.now(),
      status: 'Waiting',
      hot: hot || !!linked,
      linkedHotId: linked ? linked.id : null,
      partNumber: linked ? linked.partNumber : null,
      partDescription: linked ? linked.description : null,
      job: linked ? linked.job : null,
      signature: signature
    };
    this.arrivals.unshift(arrival);
    this.save(ARRIVALS_KEY, this.arrivals);
    document.getElementById('checkinForm').reset();
    var canvas = document.getElementById('signatureCanvas');
    if (canvas) canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
    this.showConfirmation(arrival);
    this.renderDashboard();
    this.populateHotSelect();
    var body = name + ' from ' + company + ' checked in.';
    if (arrival.hot && linked) {
      body = 'HOT: ' + linked.partNumber + ' — ' + linked.description + ' for ' + linked.job + '. Driver: ' + name + ' (' + company + ').';
    } else if (arrival.hot) {
      body = 'HOT arrival — ' + name + ' (' + company + '). Receive now.';
    }
    this.showLocalNotification(arrival.hot ? 'HOT ARRIVAL' : 'New Arrival', body, arrival.id);
    this.pushAlert(arrival.hot ? 'HOT ARRIVAL' : 'New Arrival', body, arrival.hot);
  }
  showConfirmation(arrival) {
    var time = new Date(arrival.arrivalTime).toLocaleString();
    var extra = '';
    if (arrival.hot && arrival.partNumber) {
      extra = '<p style="color:#FFBF00;font-weight:700;">HOT PART</p>' +
        '<p><strong>Part:</strong> ' + this.escape(arrival.partNumber) + '</p>' +
        '<p><strong>Desc:</strong> ' + this.escape(arrival.partDescription || '') + '</p>' +
        '<p><strong>Job:</strong> ' + this.escape(arrival.job || '') + '</p>';
    } else if (arrival.hot) {
      extra = '<p style="color:#FFBF00;font-weight:700;">HOT ITEM — receiver alerted</p>';
    }
    document.getElementById('confirmDetails').innerHTML =
      '<p><strong>Driver:</strong> ' + this.escape(arrival.driverName) + '</p>' +
      '<p><strong>Company:</strong> ' + this.escape(arrival.company) + '</p>' +
      '<p><strong>Arrival:</strong> ' + time + '</p>' + extra +
      '<p class="meta">Status: Waiting for receiver</p>';
    this.showView('confirmation');
  }
  populateHotSelect() {
    var sel = document.getElementById('linkedHot');
    if (!sel) return;
    var open = this.hotRequests.filter(function (r) { return r.status === 'Open'; });
    sel.innerHTML = '<option value="">— None / general hot —</option>';
    open.forEach(function (r) {
      var opt = document.createElement('option');
      opt.value = r.id;
      opt.textContent = r.partNumber + ' · ' + r.job;
      sel.appendChild(opt);
    });
  }
  renderDashboard() {
    this.populateHotSelect();
    var container = document.getElementById('queueList');
    if (!container) return;
    var self = this;
    var active = this.arrivals.filter(function (a) { return a.status !== 'Complete'; });
    var completed = this.arrivals.filter(function (a) { return a.status === 'Complete'; }).slice(0, 5);
    if (!active.length && !completed.length) {
      container.innerHTML = '<div class="empty-state">No arrivals in queue.</div>';
      return;
    }
    var html = '';
    active.forEach(function (arr) {
      var waitMin = Math.floor((Date.now() - arr.arrivalTime) / 60000);
      var isOverdue = arr.status === 'Waiting' && waitMin >= 5;
      var timeStr = new Date(arr.arrivalTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      var hotBadge = arr.hot ? '<span class="status-badge status-Hot">HOT</span> ' : '';
      var partLine = arr.partNumber
        ? '<div class="meta"><strong>' + self.escape(arr.partNumber) + '</strong> — ' + self.escape(arr.partDescription || '') + '</div>' +
          '<div class="meta">Job: ' + self.escape(arr.job || '') + '</div>'
        : '';
      html += '<div class="arrival-card ' + arr.status + (isOverdue ? ' overdue' : '') + (arr.hot ? ' hot' : '') + '" data-id="' + arr.id + '">' +
        '<div class="arrival-info"><div class="arrival-header"><div>' +
        '<div class="driver-name">' + hotBadge + self.escape(arr.driverName) + '</div>' +
        '<div class="company">' + self.escape(arr.company) + '</div></div>' +
        '<span class="status-badge status-' + arr.status + '">' + arr.status + '</span></div>' +
        partLine +
        '<div class="meta">Arrived ' + timeStr + ' · <span class="wait-time' + (isOverdue ? ' overdue' : '') + '">' +
        waitMin + ' min' + (isOverdue ? ' — OVERDUE' : '') + '</span></div></div>' +
        '<div class="actions">' + self.getStatusActions(arr) + '</div></div>';
    });
    if (completed.length) {
      html += '<h3 class="section-label">Recently completed</h3>';
      completed.forEach(function (arr) {
        html += '<div class="arrival-card Complete"><div class="arrival-info">' +
          '<div class="driver-name">' + self.escape(arr.driverName) + '</div>' +
          '<div class="company">' + self.escape(arr.company) + '</div>' +
          '<div class="meta">Completed</div></div></div>';
      });
    }
    container.innerHTML = html;
    container.querySelectorAll('.action-btn').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        var id = e.target.closest('.arrival-card').dataset.id;
        self.updateStatus(id, e.target.dataset.action);
      });
    });
  }
  getStatusActions(arr) {
    if (arr.status === 'Waiting') return '<button class="btn btn-small action-btn" data-action="Acknowledged">Acknowledge</button>';
    if (arr.status === 'Acknowledged') return '<button class="btn btn-small action-btn" data-action="Receiving">Start Receiving</button>';
    if (arr.status === 'Receiving') return '<button class="btn btn-small action-btn" data-action="Complete">Mark Complete</button>';
    return '';
  }
  updateStatus(id, newStatus) {
    var arr = this.arrivals.find(function (a) { return a.id === id; });
    if (!arr) return;
    arr.status = newStatus;
    if (newStatus === 'Complete' && arr.linkedHotId) this.fulfillHot(arr.linkedHotId);
    this.save(ARRIVALS_KEY, this.arrivals);
    this.renderDashboard();
  }
  checkOverdue() {
    var self = this;
    this.arrivals
      .filter(function (a) { return a.status === 'Waiting' && Date.now() - a.arrivalTime > 5 * 60 * 1000; })
      .forEach(function (arr) {
        var key = 'notified-' + arr.id;
        if (storeGet(key)) return;
        var body = arr.partNumber
          ? arr.partNumber + ' for ' + (arr.job || 'job') + ' still waiting (' + arr.driverName + ').'
          : arr.driverName + ' (' + arr.company + ') waiting over 5 min.';
        self.showLocalNotification(arr.hot ? 'HOT — Still Waiting' : 'Arrival Overdue', body, 'overdue-' + arr.id);
        self.pushAlert(arr.hot ? 'HOT — Still Waiting' : 'Arrival Overdue', body, true);
        storeSet(key, '1');
      });
    if (this.currentView === 'dashboard') this.renderDashboard();
  }
  escape(str) {
    var div = document.createElement('div');
    div.textContent = str == null ? '' : String(str);
    return div.innerHTML;
  }
}

document.addEventListener('DOMContentLoaded', function () {
  window.yardBell = new YardBellApp();
});
