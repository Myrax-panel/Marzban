const MARZBAN_ICON = `<svg viewBox="0 0 747 747" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M746.671 209.652V77.6572C746.671 72.9384 743.827 68.6832 739.468 66.8811C735.108 65.0738 730.093 66.0739 726.754 69.4072L579.354 216.807C577.453 202.386 570.203 189.203 559.037 179.87C547.875 170.542 533.615 165.744 519.083 166.432C504.551 167.12 490.807 173.24 480.573 183.583L414.375 249.776C412.417 235.391 405.141 222.25 393.985 212.959C382.823 203.662 368.594 198.88 354.083 199.552C339.578 200.224 325.849 206.302 315.594 216.588L274.343 257.828L19.9167 3.41515C16.5781 0.0818157 11.5625 -0.918184 7.20306 0.889149C2.84373 2.69648 0 6.94648 0 11.6651V143.649C0 146.743 1.22917 149.712 3.41667 151.899L191.843 340.339L3.41667 528.753C1.2292 530.94 0 533.909 0 537.003V668.997C0 673.716 2.84373 677.971 7.20306 679.773C11.5624 681.581 16.578 680.58 19.9167 677.247L167.317 529.847C169.285 544.233 176.561 557.358 187.718 566.65C198.869 575.947 213.098 580.728 227.603 580.066C242.103 579.404 255.838 573.342 266.098 563.071L332.295 496.874V496.879C334.259 511.264 341.535 524.395 352.691 533.686C363.853 542.977 378.082 547.759 392.587 547.092C407.093 546.421 420.822 540.348 431.077 530.066L472.327 488.826L726.754 743.239C728.941 745.427 731.91 746.656 735.004 746.656C736.535 746.661 738.056 746.359 739.473 745.77C743.832 743.963 746.671 739.708 746.671 734.989V602.994C746.671 599.901 745.442 596.932 743.254 594.744L554.827 406.318L743.254 217.904H743.259C745.447 215.717 746.676 212.748 746.676 209.654L746.671 209.652ZM23.3373 39.8118L257.844 274.318L208.328 323.818L23.3413 138.818L23.3373 39.8118ZM723.337 706.825L488.831 472.318L538.347 422.818L723.333 607.818L723.337 706.825ZM23.3373 541.825L332.097 233.078C338.764 226.719 347.624 223.172 356.843 223.172C366.056 223.172 374.916 226.719 381.588 233.078C388.151 239.641 391.838 248.548 391.838 257.828C391.838 267.114 388.151 276.016 381.588 282.577L23.3347 640.831L23.3373 541.825ZM249.604 546.575C240.755 555.419 227.864 558.872 215.781 555.638C203.703 552.398 194.265 542.961 191.027 530.883C187.792 518.8 191.245 505.91 200.089 497.06L497.076 200.074C505.92 191.23 518.811 187.772 530.893 191.011C542.971 194.246 552.409 203.678 555.648 215.76C558.888 227.839 555.434 240.73 546.591 249.572L249.604 546.575ZM723.337 204.815L414.577 513.562C407.911 519.926 399.051 523.473 389.832 523.473C380.618 523.473 371.753 519.926 365.087 513.562C358.529 506.999 354.842 498.098 354.842 488.816C354.842 479.535 358.529 470.634 365.087 464.071L723.34 105.818L723.337 204.815Z" fill="currentColor"></path></svg>`;

export async function register(myrax) {
  myrax.sidebar.add({
    value: 'marzban',
    label: 'Marzban',
    icon: MARZBAN_ICON,
    mount(node) {
      return mountMarzban(node, myrax);
    }
  });
}

function mountMarzban(node, myrax) {
  const app = new MarzbanApp(node, myrax);
  app.mount();
  return () => app.destroy();
}

class MarzbanApp {
  constructor(node, myrax) {
    this.node = node;
    this.myrax = myrax;
    this.base = `/api/plugins/${myrax.id}/proxy`;
    this.root = document.createElement('section');
    this.root.className = 'myrax-marzban';
    this.state = {
      connected: false,
      session: null,
      tab: 'overview',
      busy: false,
      error: '',
      users: { users: [], total: 0 },
      userFilters: { limit: 25, offset: 0, sort: '-created_at', search: '', status: '' },
      inbounds: {},
      system: null,
      core: null,
      admins: [],
      nodes: [],
      hosts: {},
      templates: [],
      editing: null,
      openMenu: null
    };
    this.onClick = this.onClick.bind(this);
    this.onSubmit = this.onSubmit.bind(this);
    this.onChange = this.onChange.bind(this);
  }

  mount() {
    this.node.appendChild(this.root);
    this.root.addEventListener('click', this.onClick);
    this.root.addEventListener('submit', this.onSubmit);
    this.root.addEventListener('change', this.onChange);
    this.renderBoot();
    this.loadState();
  }

  destroy() {
    this.root.removeEventListener('click', this.onClick);
    this.root.removeEventListener('submit', this.onSubmit);
    this.root.removeEventListener('change', this.onChange);
    this.root.remove();
  }

  async request(path, options = {}) {
    const response = await fetch(`${this.base}${path}`, {
      ...options,
      headers: {
        ...(options.body && !(options.body instanceof FormData) ? { 'content-type': 'application/json' } : {}),
        ...(options.headers || {})
      },
      body: options.body && !(options.body instanceof FormData) && typeof options.body !== 'string'
        ? JSON.stringify(options.body)
        : options.body
    });
    const contentType = response.headers.get('content-type') || '';
    const payload = contentType.includes('application/json')
      ? await response.json().catch(() => ({}))
      : await response.text().catch(() => '');
    if (!response.ok) {
      const message = typeof payload === 'string' ? payload : payload.detail || payload.error || `HTTP ${response.status}`;
      throw new Error(normalizeError(message));
    }
    return payload;
  }

  api(path, options = {}) {
    return this.request(`/api${path}`, options);
  }

  async loadState() {
    try {
      const session = await this.request('/state');
      this.state.session = session;
      this.state.connected = !!session.configured;
      if (this.state.connected) {
        await this.loadTab();
      } else {
        this.renderConnect();
      }
    } catch (error) {
      this.state.error = error.message;
      this.renderConnect();
    }
  }

  async loadTab() {
    this.state.busy = true;
    this.state.error = '';
    this.render();
    try {
      await this.loadShared();
      if (this.state.tab === 'overview') await this.loadOverview();
      if (this.state.tab === 'users') await this.loadUsers();
      if (this.state.tab === 'admins') await this.loadAdmins();
      if (this.state.tab === 'nodes') await this.loadNodes();
      if (this.state.tab === 'hosts') await this.loadHosts();
      if (this.state.tab === 'templates') await this.loadTemplates();
      if (this.state.tab === 'core') await this.loadCore();
    } catch (error) {
      this.state.error = error.message;
    } finally {
      this.state.busy = false;
      this.render();
    }
  }

  async loadShared() {
    if (!Object.keys(this.state.inbounds || {}).length) {
      this.state.inbounds = await this.api('/inbounds').catch(() => ({}));
    }
  }

  async loadOverview() {
    const [system, core] = await Promise.all([
      this.api('/system'),
      this.api('/core').catch(() => null)
    ]);
    this.state.system = system;
    this.state.core = core;
  }

  async loadUsers() {
    const query = new URLSearchParams();
    const filters = this.state.userFilters;
    if (filters.limit) query.set('limit', filters.limit);
    if (filters.offset) query.set('offset', filters.offset);
    if (filters.sort) query.set('sort', filters.sort);
    if (filters.search) query.set('search', filters.search);
    if (filters.status) query.set('status', filters.status);
    this.state.users = await this.api(`/users?${query}`);
  }

  async loadAdmins() {
    this.state.admins = await this.api('/admins');
  }

  async loadNodes() {
    this.state.nodes = await this.api('/nodes');
  }

  async loadHosts() {
    this.state.hosts = await this.api('/hosts');
  }

  async loadTemplates() {
    this.state.templates = await this.api('/user_template');
  }

  async loadCore() {
    const [core, config] = await Promise.all([
      this.api('/core'),
      this.api('/core/config')
    ]);
    this.state.core = { ...core, config };
  }

  renderBoot() {
    this.root.innerHTML = `
      <div class="mz-loader">
        <span></span><span></span><span></span><span></span>
      </div>
    `;
  }

  renderConnect() {
    const lastUrl = this.state.session?.baseUrl || 'http://127.0.0.1:8000';
    this.root.innerHTML = `
      <div class="mz-connect">
        <div class="mz-connect-copy">
          <div class="mz-connect-mark" aria-hidden="true">${MARZBAN_ICON}</div>
          <span class="mz-kicker">xray management</span>
          <h2>Marzban</h2>
          <p>Connect to an existing Marzban panel and manage everything inside Myrax.</p>
          <div class="mz-chip-row mz-connect-chips">
            ${['users', 'admins', 'nodes', 'hosts', 'templates', 'core'].map((item) => `<span class="mz-chip">${item}</span>`).join('')}
          </div>
        </div>
        <form class="mz-card mz-connect-form" data-form="connect">
          <div class="mz-connect-form-head">
            <h3>Connect</h3>
            <span>panel credentials</span>
          </div>
          <label>
            <span>Marzban URL</span>
            <input name="baseUrl" value="${escapeAttr(lastUrl)}" placeholder="http://127.0.0.1:8000" />
          </label>
          <label>
            <span>username</span>
            <input name="username" autocomplete="username" placeholder="admin" />
          </label>
          <label>
            <span>password</span>
            <input name="password" type="password" autocomplete="current-password" placeholder="••••••••" />
          </label>
          ${this.state.error ? `<div class="mz-error">${escapeHTML(this.state.error)}</div>` : ''}
          <button class="mz-button primary block" type="submit">connect</button>
          <small class="mz-connect-hint">credentials are stored on the server and used only for the Marzban API</small>
        </form>
      </div>
    `;
  }

  render() {
    if (!this.state.connected) {
      this.renderConnect();
      return;
    }
    const admin = this.state.session?.admin;
    this.root.innerHTML = `
      <div class="mz-shell">
        <header class="mz-appbar">
          <div class="mz-appbar-main">
            <span class="mz-kicker">marzban panel</span>
            <h2>${escapeHTML(this.state.session?.baseUrl || 'Marzban')}</h2>
            <p>${admin ? `${escapeHTML(admin.username)} · ${admin.is_sudo ? 'sudo' : 'admin'}` : 'connected'}</p>
          </div>
          <div class="mz-header-actions">
            <button class="mz-button ghost" type="button" data-action="refresh">refresh</button>
            <button class="mz-button ghost" type="button" data-action="disconnect">disconnect</button>
          </div>
        </header>

        <nav class="mz-tabs" aria-label="Marzban sections">
          ${this.tabButton('overview', 'Overview')}
          ${this.tabButton('users', 'Users')}
          ${this.tabButton('admins', 'Admins')}
          ${this.tabButton('nodes', 'Nodes')}
          ${this.tabButton('hosts', 'Hosts')}
          ${this.tabButton('templates', 'Templates')}
          ${this.tabButton('core', 'Core')}
        </nav>

        ${this.state.error ? `<div class="mz-error">${escapeHTML(this.state.error)}</div>` : ''}
        ${this.state.busy ? `<div class="mz-progress"></div>` : ''}
        <main class="mz-content">${this.renderTab()}</main>
      </div>
    `;
  }

  tabButton(value, label) {
    return `<button class="mz-tab ${this.state.tab === value ? 'active' : ''}" type="button" data-tab="${value}">${label}</button>`;
  }

  renderTab() {
    if (this.state.tab === 'overview') return this.renderOverview();
    if (this.state.tab === 'users') return this.renderUsers();
    if (this.state.tab === 'admins') return this.renderAdmins();
    if (this.state.tab === 'nodes') return this.renderNodes();
    if (this.state.tab === 'hosts') return this.renderHosts();
    if (this.state.tab === 'templates') return this.renderTemplates();
    if (this.state.tab === 'core') return this.renderCore();
    return '';
  }

  renderOverview() {
    const s = this.state.system || {};
    const c = this.state.core || {};
    return `
      <section class="mz-stat-grid">
        ${statCard('Users', s.total_user ?? '—', `${s.online_users ?? 0} online`, 'blue')}
        ${statCard('Active', s.users_active ?? '—', `${s.users_disabled ?? 0} disabled`)}
        ${statCard('Traffic in', formatBytes(s.incoming_bandwidth), `${formatBytes(s.incoming_bandwidth_speed)}/s`)}
        ${statCard('Traffic out', formatBytes(s.outgoing_bandwidth), `${formatBytes(s.outgoing_bandwidth_speed)}/s`, 'warm')}
        ${statCard('CPU', `${round(s.cpu_usage)}%`, `${s.cpu_cores ?? '—'} cores`)}
        ${statCard('RAM', formatBytes(s.mem_used), `${formatBytes(s.mem_total)} total`)}
        ${statCard('Marzban', s.version || '—', `Core ${c.version || '—'}`)}
        ${statCard('Core', c.started ? 'running' : 'stopped', c.started ? 'started' : 'not started', c.started ? 'good' : 'bad')}
      </section>
      <section class="mz-card">
        <div class="mz-section-head">
          <h3>Inbound protocols</h3>
          <span>${Object.keys(this.state.inbounds || {}).length} protocols</span>
        </div>
        <div class="mz-chip-row">
          ${Object.entries(this.state.inbounds || {}).map(([protocol, list]) => `<span class="mz-chip">${escapeHTML(protocol)} · ${list.length}</span>`).join('') || '<span class="mz-muted">No inbounds loaded</span>'}
        </div>
      </section>
    `;
  }

  renderUsers() {
    const filters = this.state.userFilters;
    const users = this.state.users?.users || [];
    const total = this.state.users?.total || 0;
    return `
      <section class="mz-card">
        <div class="mz-section-head">
          <h3>Users</h3>
          <span>${total} total</span>
        </div>
        <form class="mz-toolbar" data-form="user-filter">
          <input name="search" value="${escapeAttr(filters.search)}" placeholder="search users" />
          <select name="status">
            ${option('', 'all', filters.status)}
            ${['active', 'disabled', 'limited', 'expired', 'on_hold'].map((item) => option(item, item, filters.status)).join('')}
          </select>
          <select name="sort">
            ${[
              ['-created_at', 'newest'],
              ['created_at', 'oldest'],
              ['username', 'username'],
              ['-used_traffic', 'traffic'],
              ['expire', 'expire']
            ].map(([value, label]) => option(value, label, filters.sort)).join('')}
          </select>
          <button class="mz-button ghost" type="submit">filter</button>
          <button class="mz-button primary" type="button" data-action="user-new">new user</button>
          <button class="mz-button ghost" type="button" data-action="users-reset">reset all usage</button>
        </form>
      </section>
      ${this.state.editing?.type === 'user' ? this.renderUserForm(this.state.editing.item) : ''}
      <section class="mz-card mz-table-card">
        <table class="mz-table">
          <thead>
            <tr><th>username</th><th>status</th><th>usage</th><th>expire</th><th>proxies</th><th></th></tr>
          </thead>
          <tbody>
            ${users.map((user) => `
              <tr>
                <td>
                  <strong>${escapeHTML(user.username)}</strong>
                  ${user.online_at ? `<small>online ${formatDate(user.online_at)}</small>` : ''}
                </td>
                <td>${statusBadge(user.status)}</td>
                <td>${usageBar(user.used_traffic, user.data_limit, user.lifetime_used_traffic)}</td>
                <td>${formatExpire(user.expire)}</td>
                <td>${Object.keys(user.proxies || {}).map((key) => `<span class="mz-chip mini">${escapeHTML(key)}</span>`).join('')}</td>
                <td class="mz-row-actions">
                  ${rowMenu(this.state, `user:${user.username}`, [
                    { label: 'Edit', action: 'user-edit', attrs: { username: user.username } },
                    { label: 'Copy subscription', action: 'user-copy-sub', attrs: { username: user.username } },
                    { label: 'Copy links', action: 'user-copy-links', attrs: { username: user.username } },
                    { label: 'Reset usage', action: 'user-reset', attrs: { username: user.username } },
                    { label: 'Revoke subscription', action: 'user-revoke', attrs: { username: user.username } },
                    { label: 'Delete', action: 'user-delete', danger: true, attrs: { username: user.username } }
                  ])}
                </td>
              </tr>
            `).join('') || emptyRow(6, 'No users')}
          </tbody>
        </table>
        <div class="mz-pagination">
          <button class="mz-button ghost" type="button" data-action="users-prev" ${filters.offset <= 0 ? 'disabled' : ''}>prev</button>
          <span>${filters.offset + 1}-${Math.min(filters.offset + Number(filters.limit), total)} of ${total}</span>
          <button class="mz-button ghost" type="button" data-action="users-next" ${filters.offset + Number(filters.limit) >= total ? 'disabled' : ''}>next</button>
        </div>
      </section>
    `;
  }

  renderUserForm(user = null) {
    const isEdit = !!user;
    const selectedProxies = Object.keys(user?.proxies || this.defaultProxies());
    const selectedInbounds = user?.inbounds || defaultInbounds(this.state.inbounds, selectedProxies);
    return `
      <section class="mz-card mz-editor">
        <div class="mz-section-head">
          <h3>${isEdit ? 'Edit user' : 'New user'}</h3>
          <button class="mz-button ghost" type="button" data-action="edit-close">close</button>
        </div>
        <form class="mz-form" data-form="${isEdit ? 'user-update' : 'user-create'}" data-username="${escapeAttr(user?.username || '')}">
          <div class="mz-form-section">
          <div class="mz-grid three">
            <label><span>username</span><input name="username" value="${escapeAttr(user?.username || '')}" ${isEdit ? 'readonly' : ''} required /></label>
            <label><span>status</span><select name="status">
              ${['active', 'disabled', 'on_hold'].map((item) => option(item, item, user?.status || 'active')).join('')}
            </select></label>
            <label><span>traffic GB</span><input name="data_limit_gb" type="number" min="0" step="0.1" value="${user?.data_limit ? bytesToGB(user.data_limit) : 0}" /></label>
            <label><span>expire days</span><input name="expire_days" type="number" min="0" step="1" value="${expireToDays(user?.expire)}" /></label>
            <label><span>reset</span><select name="data_limit_reset_strategy">
              ${['no_reset', 'day', 'week', 'month', 'year'].map((item) => option(item, item, user?.data_limit_reset_strategy || 'no_reset')).join('')}
            </select></label>
            <label><span>on hold days</span><input name="on_hold_days" type="number" min="0" step="1" value="${user?.on_hold_expire_duration ? Math.ceil(user.on_hold_expire_duration / 86400) : 0}" /></label>
          </div>
          </div>
          <div class="mz-form-section">
            <label><span>note</span><textarea name="note" rows="3">${escapeHTML(user?.note || '')}</textarea></label>
          </div>
          <div class="mz-form-section mz-form-block">
            <span>proxies</span>
            <div class="mz-check-grid">
              ${Object.keys(this.state.inbounds || {}).map((protocol) => checkbox('proxy', protocol, selectedProxies.includes(protocol), protocol)).join('')}
            </div>
          </div>
          <div class="mz-form-section mz-form-block">
            <span>inbounds</span>
            ${Object.entries(this.state.inbounds || {}).map(([protocol, list]) => `
              <details class="mz-details" open>
                <summary>${escapeHTML(protocol)}</summary>
                <div class="mz-check-grid">
                  ${list.map((inbound) => checkbox(`inbound:${protocol}`, inbound.tag, (selectedInbounds[protocol] || []).includes(inbound.tag), `${inbound.tag} · ${inbound.network}/${inbound.tls}`)).join('')}
                </div>
              </details>
            `).join('')}
          </div>
          <button class="mz-button primary" type="submit">${isEdit ? 'save user' : 'create user'}</button>
        </form>
      </section>
    `;
  }

  renderAdmins() {
    return `
      <section class="mz-card">
        <div class="mz-section-head"><h3>Admins</h3><span>${this.state.admins.length} admins</span></div>
        <form class="mz-toolbar" data-form="admin-create">
          <input name="username" placeholder="username" required />
          <input name="password" placeholder="password" type="password" required />
          ${checkbox('is_sudo', 'on', false, 'sudo')}
          <input name="telegram_id" placeholder="telegram id" />
          <input name="discord_webhook" placeholder="discord webhook" />
          <button class="mz-button primary" type="submit">add admin</button>
        </form>
      </section>
      <section class="mz-card mz-table-card">
        <table class="mz-table">
          <thead><tr><th>username</th><th>role</th><th>usage</th><th>contact</th><th></th></tr></thead>
          <tbody>
            ${this.state.admins.map((admin) => `
              <tr>
                <td><strong>${escapeHTML(admin.username)}</strong></td>
                <td>${admin.is_sudo ? 'sudo' : 'admin'}</td>
                <td>${formatBytes(admin.users_usage)}</td>
                <td>${admin.telegram_id || admin.discord_webhook ? `${escapeHTML(admin.telegram_id || '')} ${escapeHTML(admin.discord_webhook || '')}` : '—'}</td>
                <td class="mz-row-actions">
                  ${rowMenu(this.state, `admin:${admin.username}`, [
                    { label: 'Reset usage', action: 'admin-reset', attrs: { username: admin.username } },
                    { label: 'Disable users', action: 'admin-disable-users', attrs: { username: admin.username } },
                    { label: 'Activate users', action: 'admin-activate-users', attrs: { username: admin.username } },
                    { label: 'Delete', action: 'admin-delete', danger: true, disabled: admin.is_sudo, attrs: { username: admin.username } }
                  ])}
                </td>
              </tr>
            `).join('') || emptyRow(5, 'No admins or insufficient permissions')}
          </tbody>
        </table>
      </section>
    `;
  }

  renderNodes() {
    return `
      <section class="mz-card">
        <div class="mz-section-head"><h3>Nodes</h3><span>${this.state.nodes.length} nodes</span></div>
        <button class="mz-button primary" type="button" data-action="node-new">new node</button>
      </section>
      ${this.state.editing?.type === 'node' ? this.renderNodeForm(this.state.editing.item) : ''}
      <section class="mz-card mz-table-card">
        <table class="mz-table">
          <thead><tr><th>name</th><th>address</th><th>ports</th><th>status</th><th>coefficient</th><th></th></tr></thead>
          <tbody>
            ${this.state.nodes.map((node) => `
              <tr>
                <td><strong>${escapeHTML(node.name)}</strong><small>${escapeHTML(node.xray_version || '')}</small></td>
                <td>${escapeHTML(node.address)}</td>
                <td>${node.port} / ${node.api_port}</td>
                <td>${statusBadge(node.status)}${node.message ? `<small>${escapeHTML(node.message)}</small>` : ''}</td>
                <td>${node.usage_coefficient}</td>
                <td class="mz-row-actions">
                  ${rowMenu(this.state, `node:${node.id}`, [
                    { label: 'Edit', action: 'node-edit', attrs: { id: node.id } },
                    { label: 'Reconnect', action: 'node-reconnect', attrs: { id: node.id } },
                    { label: 'Delete', action: 'node-delete', danger: true, attrs: { id: node.id } }
                  ])}
                </td>
              </tr>
            `).join('') || emptyRow(6, 'No nodes')}
          </tbody>
        </table>
      </section>
    `;
  }

  renderNodeForm(node = null) {
    const isEdit = !!node;
    return `
      <section class="mz-card mz-editor">
        <div class="mz-section-head">
          <h3>${isEdit ? 'Edit node' : 'New node'}</h3>
          <button class="mz-button ghost" type="button" data-action="edit-close">close</button>
        </div>
        <form data-form="${isEdit ? 'node-update' : 'node-create'}" data-id="${node?.id || ''}">
          <div class="mz-grid three">
            <label><span>name</span><input name="name" value="${escapeAttr(node?.name || '')}" required /></label>
            <label><span>address</span><input name="address" value="${escapeAttr(node?.address || '')}" required /></label>
            <label><span>port</span><input name="port" type="number" value="${node?.port || 62050}" required /></label>
            <label><span>api port</span><input name="api_port" type="number" value="${node?.api_port || 62051}" required /></label>
            <label><span>usage coefficient</span><input name="usage_coefficient" type="number" step="0.1" value="${node?.usage_coefficient || 1}" required /></label>
            ${isEdit ? `<label><span>status</span><select name="status">${['connected', 'connecting', 'error', 'disabled'].map((item) => option(item, item, node?.status || '')).join('')}</select></label>` : checkbox('add_as_new_host', 'on', true, 'add as host')}
          </div>
          <button class="mz-button primary" type="submit">${isEdit ? 'save node' : 'create node'}</button>
        </form>
      </section>
    `;
  }

  renderHosts() {
    return this.renderJsonEditor({
      title: 'Hosts',
      caption: 'Proxy hosts grouped by inbound tag.',
      form: 'hosts-save',
      value: this.state.hosts,
      button: 'save hosts'
    });
  }

  renderTemplates() {
    return `
      <section class="mz-card">
        <div class="mz-section-head"><h3>User templates</h3><span>${this.state.templates.length} templates</span></div>
        <button class="mz-button primary" type="button" data-action="template-new">new template</button>
      </section>
      ${this.state.editing?.type === 'template' ? this.renderTemplateForm(this.state.editing.item) : ''}
      <section class="mz-card mz-table-card">
        <table class="mz-table">
          <thead><tr><th>name</th><th>traffic</th><th>expire duration</th><th>prefix/suffix</th><th></th></tr></thead>
          <tbody>
            ${this.state.templates.map((template) => `
              <tr>
                <td><strong>${escapeHTML(template.name || `template ${template.id}`)}</strong></td>
                <td>${formatBytes(template.data_limit)}</td>
                <td>${template.expire_duration ? `${Math.round(template.expire_duration / 86400)} days` : 'unlimited'}</td>
                <td>${escapeHTML(template.username_prefix || '')} / ${escapeHTML(template.username_suffix || '')}</td>
                <td class="mz-row-actions">
                  ${rowMenu(this.state, `template:${template.id}`, [
                    { label: 'Edit', action: 'template-edit', attrs: { id: template.id } },
                    { label: 'Delete', action: 'template-delete', danger: true, attrs: { id: template.id } }
                  ])}
                </td>
              </tr>
            `).join('') || emptyRow(5, 'No templates')}
          </tbody>
        </table>
      </section>
    `;
  }

  renderTemplateForm(template = null) {
    const isEdit = !!template;
    return `
      <section class="mz-card mz-editor">
        <div class="mz-section-head">
          <h3>${isEdit ? 'Edit template' : 'New template'}</h3>
          <button class="mz-button ghost" type="button" data-action="edit-close">close</button>
        </div>
        <form data-form="${isEdit ? 'template-update' : 'template-create'}" data-id="${template?.id || ''}">
          <div class="mz-grid three">
            <label><span>name</span><input name="name" value="${escapeAttr(template?.name || '')}" required /></label>
            <label><span>traffic GB</span><input name="data_limit_gb" type="number" min="0" step="0.1" value="${template?.data_limit ? bytesToGB(template.data_limit) : 0}" /></label>
            <label><span>expire days</span><input name="expire_days" type="number" min="0" value="${template?.expire_duration ? Math.round(template.expire_duration / 86400) : 0}" /></label>
            <label><span>username prefix</span><input name="username_prefix" value="${escapeAttr(template?.username_prefix || '')}" /></label>
            <label><span>username suffix</span><input name="username_suffix" value="${escapeAttr(template?.username_suffix || '')}" /></label>
          </div>
          <div class="mz-form-block">
            <span>inbounds</span>
            ${Object.entries(this.state.inbounds || {}).map(([protocol, list]) => `
              <details class="mz-details" open>
                <summary>${escapeHTML(protocol)}</summary>
                <div class="mz-check-grid">
                  ${list.map((inbound) => checkbox(`inbound:${protocol}`, inbound.tag, (template?.inbounds?.[protocol] || []).includes(inbound.tag), `${inbound.tag} · ${inbound.network}/${inbound.tls}`)).join('')}
                </div>
              </details>
            `).join('')}
          </div>
          <button class="mz-button primary" type="submit">${isEdit ? 'save template' : 'create template'}</button>
        </form>
      </section>
    `;
  }

  renderCore() {
    const core = this.state.core || {};
    return `
      <section class="mz-core-row">
        ${statCard('Core version', core.version || '—', core.started ? 'running' : 'stopped')}
        <div class="mz-card mz-core-actions">
          <div class="mz-section-head">
            <h3>Core actions</h3>
            <span>Xray config</span>
          </div>
          <div class="mz-header-actions">
            <button class="mz-button ghost" type="button" data-action="core-restart">restart core</button>
          </div>
        </div>
      </section>
      ${this.renderJsonEditor({
        title: 'Core config',
        caption: 'Editing this JSON restarts Xray through Marzban.',
        form: 'core-save',
        value: core.config || {},
        button: 'save core config'
      })}
    `;
  }

  renderJsonEditor({ title, caption, form, value, button }) {
    return `
      <section class="mz-card mz-editor">
        <div class="mz-section-head"><h3>${title}</h3><span>${caption}</span></div>
        <form data-form="${form}">
          <textarea class="mz-json" name="json" spellcheck="false">${escapeHTML(JSON.stringify(value || {}, null, 2))}</textarea>
          <button class="mz-button primary" type="submit">${button}</button>
        </form>
      </section>
    `;
  }

  async onClick(event) {
    const target = event.target.closest('[data-tab], [data-action], [data-menu]');
    if (!target) {
      if (this.state.openMenu) {
        this.state.openMenu = null;
        this.render();
      }
      return;
    }

    if (target.dataset.menu) {
      event.preventDefault();
      this.state.openMenu = this.state.openMenu === target.dataset.menu ? null : target.dataset.menu;
      this.render();
      return;
    }

    if (target.dataset.tab) {
      this.state.tab = target.dataset.tab;
      this.state.editing = null;
      this.state.openMenu = null;
      await this.loadTab();
      return;
    }

    const action = target.dataset.action;
    this.state.openMenu = null;
    try {
      if (action === 'refresh') await this.loadTab();
      if (action === 'disconnect') await this.disconnect();
      if (action === 'edit-close') {
        this.state.editing = null;
        this.render();
      }
      if (action === 'user-new') {
        this.state.editing = { type: 'user', item: null };
        this.render();
      }
      if (action === 'user-edit') await this.editUser(target.dataset.username);
      if (action === 'user-copy-sub') await this.copyUserValue(target.dataset.username, 'subscription');
      if (action === 'user-copy-links') await this.copyUserValue(target.dataset.username, 'links');
      if (action === 'user-delete') await this.confirmed(`Delete ${target.dataset.username}?`, () => this.api(`/user/${encodeURIComponent(target.dataset.username)}`, { method: 'DELETE' }).then(() => this.loadTab()));
      if (action === 'user-reset') await this.api(`/user/${encodeURIComponent(target.dataset.username)}/reset`, { method: 'POST' }).then(() => this.loadTab());
      if (action === 'user-revoke') await this.confirmed(`Revoke subscription for ${target.dataset.username}?`, () => this.api(`/user/${encodeURIComponent(target.dataset.username)}/revoke_sub`, { method: 'POST' }).then(() => this.loadTab()));
      if (action === 'users-reset') await this.confirmed('Reset usage for all users?', () => this.api('/users/reset', { method: 'POST' }).then(() => this.loadTab()));
      if (action === 'users-prev') {
        this.state.userFilters.offset = Math.max(0, Number(this.state.userFilters.offset) - Number(this.state.userFilters.limit));
        await this.loadTab();
      }
      if (action === 'users-next') {
        this.state.userFilters.offset = Number(this.state.userFilters.offset) + Number(this.state.userFilters.limit);
        await this.loadTab();
      }
      if (action === 'admin-delete') await this.confirmed(`Delete admin ${target.dataset.username}?`, () => this.api(`/admin/${encodeURIComponent(target.dataset.username)}`, { method: 'DELETE' }).then(() => this.loadTab()));
      if (action === 'admin-reset') await this.api(`/admin/usage/reset/${encodeURIComponent(target.dataset.username)}`, { method: 'POST' }).then(() => this.loadTab());
      if (action === 'admin-disable-users') await this.confirmed(`Disable all users owned by ${target.dataset.username}?`, () => this.api(`/admin/${encodeURIComponent(target.dataset.username)}/users/disable`, { method: 'POST' }).then(() => this.loadTab()));
      if (action === 'admin-activate-users') await this.api(`/admin/${encodeURIComponent(target.dataset.username)}/users/activate`, { method: 'POST' }).then(() => this.loadTab());
      if (action === 'node-new') {
        this.state.editing = { type: 'node', item: null };
        this.render();
      }
      if (action === 'node-edit') {
        this.state.editing = { type: 'node', item: this.state.nodes.find((item) => String(item.id) === target.dataset.id) };
        this.render();
      }
      if (action === 'node-reconnect') await this.api(`/node/${target.dataset.id}/reconnect`, { method: 'POST' }).then(() => this.loadTab());
      if (action === 'node-delete') await this.confirmed('Delete node?', () => this.api(`/node/${target.dataset.id}`, { method: 'DELETE' }).then(() => this.loadTab()));
      if (action === 'template-new') {
        this.state.editing = { type: 'template', item: null };
        this.render();
      }
      if (action === 'template-edit') {
        this.state.editing = { type: 'template', item: this.state.templates.find((item) => String(item.id) === target.dataset.id) };
        this.render();
      }
      if (action === 'template-delete') await this.confirmed('Delete template?', () => this.api(`/user_template/${target.dataset.id}`, { method: 'DELETE' }).then(() => this.loadTab()));
      if (action === 'core-restart') await this.confirmed('Restart Xray core?', () => this.api('/core/restart', { method: 'POST' }).then(() => this.loadTab()));
    } catch (error) {
      this.showError(error);
    }
  }

  async onSubmit(event) {
    const form = event.target;
    if (!form.dataset.form) return;
    event.preventDefault();

    try {
      if (form.dataset.form === 'connect') await this.connect(form);
      if (form.dataset.form === 'user-filter') await this.filterUsers(form);
      if (form.dataset.form === 'user-create') await this.saveUser(form, false);
      if (form.dataset.form === 'user-update') await this.saveUser(form, true);
      if (form.dataset.form === 'admin-create') await this.createAdmin(form);
      if (form.dataset.form === 'node-create') await this.saveNode(form, false);
      if (form.dataset.form === 'node-update') await this.saveNode(form, true);
      if (form.dataset.form === 'template-create') await this.saveTemplate(form, false);
      if (form.dataset.form === 'template-update') await this.saveTemplate(form, true);
      if (form.dataset.form === 'hosts-save') await this.saveJSON(form, '/hosts', 'PUT', 'hosts');
      if (form.dataset.form === 'core-save') await this.saveJSON(form, '/core/config', 'PUT', 'core');
    } catch (error) {
      this.showError(error);
    }
  }

  onChange(event) {
    if (event.target.name !== 'proxy') return;
    const form = event.target.closest('form');
    if (!form) return;
    const selected = new Set(formDataAll(form, 'proxy'));
    form.querySelectorAll('[name^="inbound:"]').forEach((input) => {
      const protocol = input.name.split(':')[1];
      input.closest('label').classList.toggle('muted', !selected.has(protocol));
    });
  }

  async connect(form) {
    const payload = Object.fromEntries(new FormData(form).entries());
    this.state.busy = true;
    this.renderConnect();
    const session = await this.request('/connect', { method: 'POST', body: payload });
    this.state.session = session;
    this.state.connected = true;
    this.state.tab = 'overview';
    await this.loadTab();
  }

  async disconnect() {
    await this.request('/disconnect', { method: 'POST' });
    this.state.connected = false;
    this.state.session = null;
    this.renderConnect();
  }

  async filterUsers(form) {
    const data = Object.fromEntries(new FormData(form).entries());
    this.state.userFilters = { ...this.state.userFilters, ...data, offset: 0 };
    await this.loadTab();
  }

  async editUser(username) {
    const user = await this.api(`/user/${encodeURIComponent(username)}`);
    this.state.editing = { type: 'user', item: user };
    this.render();
  }

  async copyUserValue(username, field) {
    const user = await this.api(`/user/${encodeURIComponent(username)}`);
    const text = field === 'links'
      ? (user.links || []).join('\n')
      : user.subscription_url || '';
    if (!text) throw new Error(`No ${field} found for ${username}`);
    await copyText(text);
    this.myrax.toast?.({ title: 'Copied', message: `${username} ${field} copied.`, timeout: 1800 });
  }

  async saveUser(form, isEdit) {
    const payload = this.userPayload(form, isEdit);
    const username = form.dataset.username || payload.username;
    await this.api(isEdit ? `/user/${encodeURIComponent(username)}` : '/user', {
      method: isEdit ? 'PUT' : 'POST',
      body: payload
    });
    this.state.editing = null;
    await this.loadTab();
  }

  userPayload(form, isEdit) {
    const data = Object.fromEntries(new FormData(form).entries());
    const proxies = {};
    formDataAll(form, 'proxy').forEach((protocol) => {
      proxies[protocol] = protocol === 'shadowsocks' ? { method: 'chacha20-ietf-poly1305' } : {};
    });
    const inbounds = inboundsFromForm(form);
    const expireDays = Number(data.expire_days || 0);
    const holdDays = Number(data.on_hold_days || 0);
    const payload = {
      proxies,
      inbounds,
      expire: expireDays > 0 ? Math.floor(Date.now() / 1000) + expireDays * 86400 : 0,
      data_limit: Number(data.data_limit_gb || 0) > 0 ? Math.round(Number(data.data_limit_gb) * 1024 ** 3) : 0,
      data_limit_reset_strategy: data.data_limit_reset_strategy || 'no_reset',
      status: data.status || 'active',
      note: data.note || '',
      on_hold_expire_duration: holdDays > 0 ? holdDays * 86400 : null
    };
    if (!isEdit) payload.username = data.username;
    return payload;
  }

  async createAdmin(form) {
    const data = Object.fromEntries(new FormData(form).entries());
    await this.api('/admin', {
      method: 'POST',
      body: {
        username: data.username,
        password: data.password,
        is_sudo: data.is_sudo === 'on',
        telegram_id: data.telegram_id ? Number(data.telegram_id) : null,
        discord_webhook: data.discord_webhook || null
      }
    });
    await this.loadTab();
  }

  async saveNode(form, isEdit) {
    const data = Object.fromEntries(new FormData(form).entries());
    const payload = {
      name: data.name,
      address: data.address,
      port: Number(data.port),
      api_port: Number(data.api_port),
      usage_coefficient: Number(data.usage_coefficient || 1)
    };
    if (isEdit) payload.status = data.status;
    if (!isEdit) payload.add_as_new_host = data.add_as_new_host === 'on';
    await this.api(isEdit ? `/node/${form.dataset.id}` : '/node', {
      method: isEdit ? 'PUT' : 'POST',
      body: payload
    });
    this.state.editing = null;
    await this.loadTab();
  }

  async saveTemplate(form, isEdit) {
    const data = Object.fromEntries(new FormData(form).entries());
    const payload = {
      name: data.name || null,
      data_limit: Number(data.data_limit_gb || 0) > 0 ? Math.round(Number(data.data_limit_gb) * 1024 ** 3) : 0,
      expire_duration: Number(data.expire_days || 0) > 0 ? Number(data.expire_days) * 86400 : 0,
      username_prefix: data.username_prefix || null,
      username_suffix: data.username_suffix || null,
      inbounds: inboundsFromForm(form)
    };
    await this.api(isEdit ? `/user_template/${form.dataset.id}` : '/user_template', {
      method: isEdit ? 'PUT' : 'POST',
      body: payload
    });
    this.state.editing = null;
    await this.loadTab();
  }

  async saveJSON(form, path, method) {
    const text = new FormData(form).get('json');
    let payload;
    try {
      payload = JSON.parse(text);
    } catch {
      throw new Error('Invalid JSON');
    }
    await this.api(path, { method, body: payload });
    await this.loadTab();
  }

  defaultProxies() {
    const entries = Object.keys(this.state.inbounds || {});
    return Object.fromEntries(entries.map((key) => [key, {}]));
  }

  async confirmed(message, fn) {
    if (!window.confirm(message)) return;
    await fn();
  }

  showError(error) {
    this.state.error = error.message || String(error);
    this.render();
    this.myrax.toast?.({ title: 'Marzban error', message: this.state.error, tone: 'error', timeout: 4500 });
  }
}

function statCard(title, value, meta, variant = '') {
  return `<article class="mz-stat ${variant}"><span>${escapeHTML(title)}</span><strong>${escapeHTML(value)}</strong><small>${escapeHTML(meta || '')}</small></article>`;
}

function statusBadge(status) {
  const value = status || 'unknown';
  return `<span class="mz-status ${escapeAttr(value)}">${escapeHTML(value)}</span>`;
}

function rowMenu(state, id, items) {
  const menuId = String(id);
  const open = state.openMenu === menuId;
  const buttons = items.map((item) => {
    const attrs = Object.entries(item.attrs || {})
      .map(([key, value]) => ` data-${escapeAttr(key)}="${escapeAttr(value)}"`)
      .join('');
    return `
      <button class="${item.danger ? 'danger' : ''}" type="button" data-action="${escapeAttr(item.action)}"${attrs} ${item.disabled ? 'disabled' : ''}>
        ${escapeHTML(item.label)}
      </button>
    `;
  }).join('');
  return `
    <div class="mz-action-menu ${open ? 'open' : ''}">
      <button class="mz-menu-trigger" type="button" aria-label="row actions" aria-expanded="${open ? 'true' : 'false'}" data-menu="${escapeAttr(menuId)}">...</button>
      ${open ? `<div class="mz-menu" role="menu">${buttons}</div>` : ''}
    </div>
  `;
}

function usageBar(used = 0, total = 0, lifetime = 0) {
  const unlimited = !total;
  const value = unlimited ? 0 : Math.min(100, (used / total) * 100);
  return `
    <div class="mz-usage">
      <div><i style="width:${value}%"></i></div>
      <small>${formatBytes(used)} / ${unlimited ? '∞' : formatBytes(total)} · total ${formatBytes(lifetime)}</small>
    </div>
  `;
}

function option(value, label, current) {
  return `<option value="${escapeAttr(value)}" ${String(current || '') === String(value) ? 'selected' : ''}>${escapeHTML(label)}</option>`;
}

function checkbox(name, value, checked, label) {
  return `<label class="mz-check"><input type="checkbox" name="${escapeAttr(name)}" value="${escapeAttr(value)}" ${checked ? 'checked' : ''} /><i aria-hidden="true"></i><span>${escapeHTML(label)}</span></label>`;
}

function emptyRow(cols, text) {
  return `<tr><td colspan="${cols}" class="mz-empty">${escapeHTML(text)}</td></tr>`;
}

function defaultInbounds(inbounds, proxies) {
  const output = {};
  proxies.forEach((protocol) => {
    output[protocol] = (inbounds[protocol] || []).map((item) => item.tag);
  });
  return output;
}

function inboundsFromForm(form) {
  const inbounds = {};
  form.querySelectorAll('input[name^="inbound:"]:checked').forEach((input) => {
    const protocol = input.name.split(':')[1];
    inbounds[protocol] = inbounds[protocol] || [];
    inbounds[protocol].push(input.value);
  });
  return inbounds;
}

async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }

  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.left = '-9999px';
  textarea.style.top = '0';
  document.body.appendChild(textarea);
  textarea.select();
  textarea.setSelectionRange(0, textarea.value.length);
  try {
    if (!document.execCommand('copy')) {
      throw new Error('Clipboard copy is not available in this browser context');
    }
  } finally {
    textarea.remove();
  }
}

function formDataAll(form, name) {
  return new FormData(form).getAll(name).map(String);
}

function formatBytes(value) {
  const bytes = Number(value || 0);
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** index).toFixed(index ? 1 : 0)} ${units[index]}`;
}

function bytesToGB(value) {
  return Number((Number(value || 0) / 1024 ** 3).toFixed(3));
}

function expireToDays(expire) {
  if (!expire) return 0;
  return Math.max(0, Math.ceil((Number(expire) - Math.floor(Date.now() / 1000)) / 86400));
}

function formatExpire(expire) {
  if (!expire) return 'unlimited';
  return new Date(Number(expire) * 1000).toLocaleDateString();
}

function formatDate(value) {
  if (!value) return '';
  return new Date(value).toLocaleString();
}

function round(value) {
  if (value === undefined || value === null || Number.isNaN(Number(value))) return '—';
  return Number(value).toFixed(1);
}

function normalizeError(value) {
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value || 'Unknown error');
}

function escapeHTML(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function escapeAttr(value) {
  return escapeHTML(value);
}
