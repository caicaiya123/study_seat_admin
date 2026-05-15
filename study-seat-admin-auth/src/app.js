(function () {
  "use strict";

  const STORAGE = {
    token: "studySeatAdmin.token",
    profile: "studySeatAdmin.profile",
    permissions: "studySeatAdmin.permissions",
    apiMode: "studySeatAdmin.apiMode",
    apiBase: "studySeatAdmin.apiBase",
    mockDb: "studySeatAdmin.mockDb"
  };

  const ENDPOINTS = {
    login: "/auth/login",
    permissions: "/me/permissions",
    rooms: "/rooms",
    roomSeats: (roomId) => `/rooms/${roomId}/seats`,
    adminRooms: "/admin/rooms",
    adminRoom: (roomId) => `/admin/rooms/${roomId}`,
    adminRoomStatus: (roomId) => `/admin/rooms/${roomId}/disable`,
    adminSeats: "/admin/seats",
    adminSeat: (seatId) => `/admin/seats/${seatId}`,
    adminSeatStatus: (seatId) => `/admin/seats/${seatId}/disable`,
    reservations: "/reservations",
    reservationCancel: (reservationId) => `/reservations/${reservationId}/cancel`,
    violations: "/violations",
    roles: "/admin/roles",
    role: (roleId) => `/admin/roles/${roleId}`,
    users: "/admin/users",
    userRoles: (userId) => `/admin/users/${userId}/roles`,
    systemParams: "/admin/system-params",
    systemParam: (key) => `/admin/system-params/${key}`,
    statsOverview: "/admin/stats/overview",
    statsRooms: "/admin/stats/rooms",
    statsTimeslots: "/admin/stats/timeslots"
  };

  const MENU_ITEMS = [
    { code: "dashboard", label: "首页", view: "dashboard", permission: "stats.read", kicker: "Dashboard" },
    { code: "room-management", label: "自习室管理", view: "rooms", permission: "room.read", kicker: "Resources" },
    { code: "seat-management", label: "座位管理", view: "seats", permission: "seat.read", kicker: "Resources" },
    { code: "reservation-records", label: "预约记录", view: "reservations", permission: "reservation.read", kicker: "Operations" },
    { code: "violation-records", label: "违约记录", view: "violations", permission: "violation.read", kicker: "Operations" },
    { code: "role-management", label: "角色管理", view: "roles", permission: "role.read", kicker: "RBAC" },
    { code: "user-authorization", label: "用户授权", view: "user-auth", permission: "user_role.read", kicker: "RBAC" },
    { code: "system-params", label: "系统参数", view: "system-params", permission: "system_param.read", kicker: "Settings" }
  ];

  const PERMISSION_OPTIONS = [
    ["stats.read", "查看统计"],
    ["room.read", "查看自习室"],
    ["room.write", "维护自习室"],
    ["seat.read", "查看座位"],
    ["seat.write", "维护座位"],
    ["reservation.read", "查看预约"],
    ["reservation.assist", "管理员代预约"],
    ["reservation.cancel", "管理员取消预约"],
    ["violation.read", "查看违约"],
    ["role.read", "查看角色"],
    ["role.write", "维护角色"],
    ["role.delete", "删除角色"],
    ["user_role.read", "查看用户授权"],
    ["user_role.write", "分配用户角色"],
    ["system_param.read", "查看系统参数"],
    ["system_param.write", "维护系统参数"]
  ];

  const BUTTON_PERMISSION = {
    "room-create": "room.write",
    "room-edit": "room.write",
    "room-disable": "room.write",
    "seat-create": "seat.write",
    "seat-edit": "seat.write",
    "seat-disable": "seat.write",
    "reservation-create-for-user": "reservation.assist",
    "reservation-cancel": "reservation.cancel",
    "role-create": "role.write",
    "role-edit": "role.write",
    "role-delete": "role.delete",
    "user-role-save": "user_role.write",
    "system-param-save": "system_param.write"
  };

  const VIEW_TITLES = Object.fromEntries(MENU_ITEMS.map((item) => [item.view, item]));

  const state = {
    token: localStorage.getItem(STORAGE.token),
    profile: readJson(STORAGE.profile, null),
    permissions: readJson(STORAGE.permissions, null),
    apiMode: localStorage.getItem(STORAGE.apiMode) || "mock",
    apiBase: localStorage.getItem(STORAGE.apiBase) || "http://localhost:8000/api/v1",
    view: "dashboard",
    rooms: [],
    seats: [],
    reservations: [],
    violations: [],
    roles: [],
    users: [],
    systemParams: [],
    selectedRoomId: ""
  };

  const dom = {};

  document.addEventListener("DOMContentLoaded", init);

  function init() {
    dom.loginScreen = document.getElementById("login-screen");
    dom.loginForm = document.getElementById("login-form");
    dom.username = document.getElementById("login-username");
    dom.password = document.getElementById("login-password");
    dom.apiMode = document.getElementById("api-mode");
    dom.apiBase = document.getElementById("api-base");
    dom.appShell = document.getElementById("app-shell");
    dom.menu = document.getElementById("sidebar-menu");
    dom.main = document.getElementById("main-view");
    dom.title = document.getElementById("view-title");
    dom.kicker = document.getElementById("view-kicker");
    dom.connection = document.getElementById("connection-badge");
    dom.currentUser = document.getElementById("current-user");
    dom.logout = document.getElementById("logout-button");
    dom.modal = document.getElementById("modal");
    dom.modalForm = document.getElementById("modal-form");
    dom.modalTitle = document.getElementById("modal-title");
    dom.modalBody = document.getElementById("modal-body");
    dom.modalFooter = document.getElementById("modal-footer");

    dom.apiMode.value = state.apiMode;
    dom.apiBase.value = state.apiBase;
    bindGlobalEvents();

    if (state.token) {
      loadPermissions().then(showApp).catch(() => logout(false));
    } else {
      showLogin();
    }
  }

  function bindGlobalEvents() {
    dom.loginForm.addEventListener("submit", handleLogin);
    dom.loginForm.addEventListener("click", (event) => {
      const account = event.target.dataset.fillAccount;
      if (!account) return;
      dom.username.value = account;
      dom.password.value = "admin123";
      dom.apiMode.value = "mock";
    });
    dom.logout.addEventListener("click", () => logout(true));
    dom.menu.addEventListener("click", (event) => {
      const button = event.target.closest("[data-view]");
      if (!button) return;
      setView(button.dataset.view);
    });
    document.getElementById("modal-close").addEventListener("click", closeModal);
  }

  async function handleLogin(event) {
    event.preventDefault();
    const username = dom.username.value.trim();
    const password = dom.password.value;
    state.apiMode = dom.apiMode.value;
    state.apiBase = normalizeBase(dom.apiBase.value);
    localStorage.setItem(STORAGE.apiMode, state.apiMode);
    localStorage.setItem(STORAGE.apiBase, state.apiBase);

    try {
      setBusy(dom.loginForm, true);
      const data = await apiRequest(ENDPOINTS.login, {
        method: "POST",
        body: { username, password },
        auth: false
      });
      state.token = data.token;
      state.profile = data.user || { username };
      writeSession();
      await loadPermissions();
      showApp();
      toast("登录成功", "权限上下文已加载");
    } catch (error) {
      toast("登录失败", error.message, "error");
    } finally {
      setBusy(dom.loginForm, false);
    }
  }

  async function loadPermissions() {
    const data = await apiRequest(ENDPOINTS.permissions);
    state.permissions = normalizePermissions(data);
    localStorage.setItem(STORAGE.permissions, JSON.stringify(state.permissions));
  }

  function showLogin() {
    dom.loginScreen.hidden = false;
    dom.appShell.hidden = true;
  }

  function showApp() {
    dom.loginScreen.hidden = true;
    dom.appShell.hidden = false;
    dom.connection.textContent = state.apiMode === "mock" ? "Mock" : "Real API";
    dom.currentUser.textContent = state.profile ? `${state.profile.display_name || state.profile.username || "管理员"}` : "管理员";
    renderMenu();
    const firstView = MENU_ITEMS.find((item) => canView(item))?.view || "dashboard";
    if (!canView(VIEW_TITLES[state.view])) state.view = firstView;
    setView(state.view);
  }

  function logout(showMessage) {
    state.token = null;
    state.profile = null;
    state.permissions = null;
    localStorage.removeItem(STORAGE.token);
    localStorage.removeItem(STORAGE.profile);
    localStorage.removeItem(STORAGE.permissions);
    showLogin();
    if (showMessage) toast("已退出", "本地 token 已清除");
  }

  function writeSession() {
    localStorage.setItem(STORAGE.token, state.token);
    localStorage.setItem(STORAGE.profile, JSON.stringify(state.profile));
  }

  function renderMenu() {
    dom.menu.innerHTML = MENU_ITEMS.filter(canView).map((item) => `
      <button type="button" class="${state.view === item.view ? "active" : ""}" data-view="${item.view}">
        <span>${escapeHtml(item.label)}</span>
        <span>›</span>
      </button>
    `).join("");
  }

  function setView(view) {
    state.view = view;
    renderMenu();
    const meta = VIEW_TITLES[view] || VIEW_TITLES.dashboard;
    dom.title.textContent = meta.label;
    dom.kicker.textContent = meta.kicker;
    dom.main.focus();
    renderCurrentView();
  }

  async function renderCurrentView() {
    try {
      renderLoading();
      if (state.view === "dashboard") await renderDashboard();
      if (state.view === "rooms") await renderRooms();
      if (state.view === "seats") await renderSeats();
      if (state.view === "reservations") await renderReservations();
      if (state.view === "violations") await renderViolations();
      if (state.view === "roles") await renderRoles();
      if (state.view === "user-auth") await renderUserAuth();
      if (state.view === "system-params") await renderSystemParams();
    } catch (error) {
      renderError(error.message);
    }
  }

  function renderLoading() {
    dom.main.innerHTML = `<div class="loading">加载中</div>`;
  }

  function renderError(message) {
    dom.main.innerHTML = `
      <div class="empty-state">
        <strong>页面加载失败</strong>
        <p>${escapeHtml(message)}</p>
        <button type="button" class="secondary-action" data-refresh>重新加载</button>
      </div>
    `;
    dom.main.querySelector("[data-refresh]").addEventListener("click", renderCurrentView);
  }

  async function renderDashboard() {
    const date = today();
    const [overview, rooms, timeslots] = await Promise.all([
      safeApi(ENDPOINTS.statsOverview, { params: { date } }, { date, reservation_count: 0, checkin_count: 0, violation_count: 0 }),
      safeApi(ENDPOINTS.statsRooms, { params: { date } }, []),
      safeApi(ENDPOINTS.statsTimeslots, { params: { date } }, [])
    ]);

    dom.main.innerHTML = `
      <section class="stat-grid">
        ${statItem("统计日期", overview.date || date)}
        ${statItem("预约数", overview.reservation_count)}
        ${statItem("签到数", overview.checkin_count)}
        ${statItem("违约数", overview.violation_count)}
      </section>

      <section class="panel">
        <div class="section-header">
          <h3>自习室利用率</h3>
          <button type="button" class="secondary-action" data-refresh-dashboard>刷新</button>
        </div>
        ${renderRoomsUsage(rooms)}
      </section>

      <section class="panel">
        <h3>时段使用情况</h3>
        ${renderTimeslots(timeslots)}
      </section>
    `;
    dom.main.querySelector("[data-refresh-dashboard]").addEventListener("click", renderDashboard);
  }

  function statItem(label, value) {
    return `<div class="stat-item"><span>${escapeHtml(label)}</span><strong>${escapeHtml(String(value ?? "--"))}</strong></div>`;
  }

  function renderRoomsUsage(rooms) {
    if (!rooms.length) return `<div class="empty-state">暂无统计数据</div>`;
    return renderTable([
      ["room_name", "自习室"],
      ["room_usage_rate", "房间利用率", (row) => percent(row.room_usage_rate)],
      ["seat_usage_rate", "座位利用率", (row) => percent(row.seat_usage_rate)],
      ["reservation_count", "预约数"]
    ], rooms);
  }

  function renderTimeslots(rows) {
    if (!rows.length) return `<div class="empty-state">暂无时段数据</div>`;
    return renderTable([
      ["timeslot", "时段"],
      ["reservation_count", "预约数"],
      ["checkin_count", "签到数"],
      ["violation_count", "违约数"]
    ], rows);
  }

  async function renderRooms() {
    const query = readQuery("roomsQuery", {
      date: today(),
      status: "",
      department_scope: "",
      keyword: ""
    });
    state.rooms = await apiRequest(ENDPOINTS.rooms, {
      params: { view: "admin", include_disabled: true, date: query.date }
    });
    const rows = state.rooms.filter((room) => {
      return (!query.status || room.status === query.status)
        && (!query.department_scope || String(room.department_scope).includes(query.department_scope))
        && (!query.keyword || room.name.includes(query.keyword));
    });

    dom.main.innerHTML = `
      ${renderRoomFilters(query)}
      ${renderTable([
        ["room_id", "ID"],
        ["name", "自习室"],
        ["department_scope", "开放范围"],
        ["open_time", "开放"],
        ["close_time", "关闭"],
        ["is_overnight", "通宵", (row) => yesNo(row.is_overnight)],
        ["available_seat_count", "可用座位"],
        ["total_seat_count", "总座位"],
        ["disabled_seat_count", "停用座位"],
        ["usage_rate", "利用率", (row) => percent(row.usage_rate)],
        ["status", "状态", (row) => statusBadge(row.status)],
        ["actions", "操作", (row) => renderRoomActions(row)]
      ], rows)}
    `;
    bindRoomsPage();
  }

  function renderRoomFilters(query) {
    return `
      <form id="rooms-query" class="toolbar">
        <div class="filter-grid">
          ${inputField("date", "日期", query.date, "date")}
          ${selectField("status", "状态", query.status, [["", "全部"], ["enabled", "启用"], ["disabled", "停用"]])}
          ${inputField("department_scope", "开放范围", query.department_scope)}
          ${inputField("keyword", "名称", query.keyword)}
          <button type="submit" class="secondary-action">查询</button>
        </div>
        ${canButton("room-create") ? `<button type="button" class="primary-action" data-room-create>新增自习室</button>` : ""}
      </form>
    `;
  }

  function renderRoomActions(row) {
    const buttons = [];
    if (canButton("room-edit")) buttons.push(`<button type="button" class="table-action" data-room-edit="${row.room_id}">编辑</button>`);
    if (canButton("room-disable")) {
      const next = row.status === "enabled" ? "disabled" : "enabled";
      buttons.push(`<button type="button" class="table-action ${next === "disabled" ? "danger" : "primary"}" data-room-status="${row.room_id}" data-next-status="${next}">${next === "disabled" ? "停用" : "恢复"}</button>`);
    }
    return actionWrap(buttons);
  }

  function bindRoomsPage() {
    dom.main.querySelector("#rooms-query").addEventListener("submit", (event) => {
      event.preventDefault();
      writeQuery("roomsQuery", formObject(event.currentTarget));
      renderRooms();
    });
    const create = dom.main.querySelector("[data-room-create]");
    if (create) create.addEventListener("click", () => openRoomModal());
    dom.main.querySelectorAll("[data-room-edit]").forEach((button) => {
      button.addEventListener("click", () => openRoomModal(findById(state.rooms, "room_id", button.dataset.roomEdit)));
    });
    dom.main.querySelectorAll("[data-room-status]").forEach((button) => {
      button.addEventListener("click", () => updateRoomStatus(button.dataset.roomStatus, button.dataset.nextStatus));
    });
  }

  function openRoomModal(room) {
    const isEdit = Boolean(room);
    openModal(isEdit ? "编辑自习室" : "新增自习室", `
      <div class="two-col">
        ${inputField("name", "自习室名称", room?.name || "", "text", true)}
        ${inputField("department_scope", "开放范围", room?.department_scope || "school", "text", true)}
        ${inputField("open_time", "开放时间", room?.open_time || "07:00", "time", true)}
        ${inputField("close_time", "关闭时间", room?.close_time || "22:00", "time", true)}
      </div>
      <label class="check-row">
        <input type="checkbox" name="is_overnight" ${room?.is_overnight ? "checked" : ""}>
        <span>通宵开放</span>
      </label>
    `, async (form) => {
      const body = formObject(form);
      body.is_overnight = form.elements.is_overnight.checked;
      if (isEdit) {
        await apiRequest(ENDPOINTS.adminRoom(room.room_id), { method: "PUT", body });
        toast("修改成功", "自习室信息已更新");
      } else {
        await apiRequest(ENDPOINTS.adminRooms, { method: "POST", body });
        toast("新增成功", "自习室已加入台账");
      }
      closeModal();
      renderRooms();
    });
  }

  async function updateRoomStatus(roomId, status) {
    if (!window.confirm(`确认${status === "disabled" ? "停用" : "恢复"}该自习室？`)) return;
    await apiRequest(ENDPOINTS.adminRoomStatus(roomId), { method: "POST", body: { status } });
    toast("操作成功", "自习室状态已更新");
    renderRooms();
  }

  async function renderSeats() {
    await ensureRooms();
    const firstRoom = state.rooms[0]?.room_id ? String(state.rooms[0].room_id) : "";
    const query = readQuery("seatsQuery", {
      room_id: state.selectedRoomId || firstRoom,
      status: "",
      has_power: "",
      window_side: ""
    });
    state.selectedRoomId = query.room_id;
    if (!query.room_id) {
      dom.main.innerHTML = `<div class="empty-state">请先在自习室管理中新增自习室</div>`;
      return;
    }

    state.seats = await apiRequest(ENDPOINTS.roomSeats(query.room_id), {
      params: {
        view: "admin",
        include_disabled: true,
        has_power: emptyToUndefined(query.has_power),
        window_side: emptyToUndefined(query.window_side)
      }
    });
    const rows = state.seats.filter((seat) => !query.status || seat.status === query.status);

    dom.main.innerHTML = `
      ${renderSeatFilters(query)}
      ${renderTable([
        ["seat_id", "ID"],
        ["seat_no", "座位号"],
        ["room_id", "自习室ID"],
        ["has_power", "电源", (row) => yesNo(row.has_power)],
        ["window_side", "靠窗", (row) => yesNo(row.window_side)],
        ["available", "当前可约", (row) => yesNo(row.available)],
        ["status", "状态", (row) => statusBadge(row.status)],
        ["actions", "操作", (row) => renderSeatActions(row)]
      ], rows)}
    `;
    bindSeatsPage();
  }

  function renderSeatFilters(query) {
    return `
      <form id="seats-query" class="toolbar">
        <div class="filter-grid">
          ${selectField("room_id", "自习室", query.room_id, state.rooms.map((room) => [room.room_id, room.name]))}
          ${selectField("status", "状态", query.status, [["", "全部"], ["enabled", "启用"], ["disabled", "停用"]])}
          ${selectField("has_power", "电源", query.has_power, [["", "全部"], ["true", "有"], ["false", "无"]])}
          ${selectField("window_side", "靠窗", query.window_side, [["", "全部"], ["true", "是"], ["false", "否"]])}
          <button type="submit" class="secondary-action">查询</button>
        </div>
        ${canButton("seat-create") ? `<button type="button" class="primary-action" data-seat-create>新增座位</button>` : ""}
      </form>
    `;
  }

  function renderSeatActions(row) {
    const buttons = [];
    if (canButton("seat-edit")) buttons.push(`<button type="button" class="table-action" data-seat-edit="${row.seat_id}">编辑</button>`);
    if (canButton("seat-disable")) {
      const next = row.status === "enabled" ? "disabled" : "enabled";
      buttons.push(`<button type="button" class="table-action ${next === "disabled" ? "danger" : "primary"}" data-seat-status="${row.seat_id}" data-next-status="${next}">${next === "disabled" ? "停用" : "恢复"}</button>`);
    }
    return actionWrap(buttons);
  }

  function bindSeatsPage() {
    dom.main.querySelector("#seats-query").addEventListener("submit", (event) => {
      event.preventDefault();
      const query = formObject(event.currentTarget);
      state.selectedRoomId = query.room_id;
      writeQuery("seatsQuery", query);
      renderSeats();
    });
    const create = dom.main.querySelector("[data-seat-create]");
    if (create) create.addEventListener("click", () => openSeatModal());
    dom.main.querySelectorAll("[data-seat-edit]").forEach((button) => {
      button.addEventListener("click", () => openSeatModal(findById(state.seats, "seat_id", button.dataset.seatEdit)));
    });
    dom.main.querySelectorAll("[data-seat-status]").forEach((button) => {
      button.addEventListener("click", () => updateSeatStatus(button.dataset.seatStatus, button.dataset.nextStatus));
    });
  }

  function openSeatModal(seat) {
    const isEdit = Boolean(seat);
    openModal(isEdit ? "编辑座位" : "新增座位", `
      <div class="two-col">
        ${inputField("seat_no", "座位编号", seat?.seat_no || "", "text", true)}
        ${selectField("room_id", "所属自习室", seat?.room_id || state.selectedRoomId, state.rooms.map((room) => [room.room_id, room.name]))}
      </div>
      <div class="two-col">
        <label class="check-row"><input type="checkbox" name="has_power" ${seat?.has_power ? "checked" : ""}><span>靠近电源</span></label>
        <label class="check-row"><input type="checkbox" name="window_side" ${seat?.window_side ? "checked" : ""}><span>靠窗</span></label>
      </div>
    `, async (form) => {
      const body = formObject(form);
      body.room_id = Number(body.room_id);
      body.has_power = form.elements.has_power.checked;
      body.window_side = form.elements.window_side.checked;
      if (isEdit) {
        await apiRequest(ENDPOINTS.adminSeat(seat.seat_id), { method: "PUT", body });
        toast("修改成功", "座位信息已更新");
      } else {
        await apiRequest(ENDPOINTS.adminSeats, { method: "POST", body });
        toast("新增成功", "座位已加入台账");
      }
      closeModal();
      renderSeats();
    });
  }

  async function updateSeatStatus(seatId, status) {
    if (!window.confirm(`确认${status === "disabled" ? "停用" : "恢复"}该座位？`)) return;
    await apiRequest(ENDPOINTS.adminSeatStatus(seatId), { method: "POST", body: { status } });
    toast("操作成功", "座位状态已更新");
    renderSeats();
  }

  async function renderReservations() {
    await Promise.all([ensureRooms(), ensureUsers()]);
    const query = readQuery("reservationsQuery", {
      date: today(),
      status: "",
      room_id: "",
      user_id: ""
    });
    state.reservations = await apiRequest(ENDPOINTS.reservations, {
      params: {
        scope: "all",
        date: query.date,
        status: query.status,
        room_id: query.room_id,
        user_id: query.user_id
      }
    });
    dom.main.innerHTML = `
      ${renderReservationFilters(query)}
      ${renderTable([
        ["reservation_id", "预约ID"],
        ["user_id", "用户ID"],
        ["user_name", "用户"],
        ["room_name", "自习室"],
        ["seat_no", "座位"],
        ["start_time", "开始时间"],
        ["end_time", "结束时间"],
        ["status", "状态", (row) => statusBadge(row.status)],
        ["actions", "操作", (row) => renderReservationActions(row)]
      ], state.reservations)}
    `;
    bindReservationsPage();
  }

  function renderReservationFilters(query) {
    return `
      <form id="reservations-query" class="toolbar">
        <div class="filter-grid">
          ${inputField("date", "日期", query.date, "date")}
          ${selectField("status", "状态", query.status, [["", "全部"], ["upcoming", "待开始"], ["checked_in", "已签到"], ["cancelled", "已取消"], ["completed", "已完成"], ["violated", "违约"]])}
          ${selectField("room_id", "自习室", query.room_id, [["", "全部"], ...state.rooms.map((room) => [room.room_id, room.name])])}
          ${inputField("user_id", "用户ID", query.user_id)}
          <button type="submit" class="secondary-action">查询</button>
        </div>
        ${canButton("reservation-create-for-user") ? `<button type="button" class="primary-action" data-reservation-create>代预约</button>` : ""}
      </form>
    `;
  }

  function renderReservationActions(row) {
    const buttons = [];
    if (canButton("reservation-cancel") && ["upcoming", "checked_in"].includes(row.status)) {
      buttons.push(`<button type="button" class="table-action danger" data-reservation-cancel="${row.reservation_id}">取消</button>`);
    }
    return actionWrap(buttons);
  }

  function bindReservationsPage() {
    dom.main.querySelector("#reservations-query").addEventListener("submit", (event) => {
      event.preventDefault();
      writeQuery("reservationsQuery", formObject(event.currentTarget));
      renderReservations();
    });
    const create = dom.main.querySelector("[data-reservation-create]");
    if (create) create.addEventListener("click", openReservationModal);
    dom.main.querySelectorAll("[data-reservation-cancel]").forEach((button) => {
      button.addEventListener("click", () => cancelReservation(button.dataset.reservationCancel));
    });
  }

  async function openReservationModal() {
    await ensureRooms();
    const seatGroups = await Promise.all(state.rooms.map(async (room) => {
      const seats = await apiRequest(ENDPOINTS.roomSeats(room.room_id), {
        params: { view: "admin", include_disabled: true, available_only: true }
      });
      return seats
        .filter((seat) => seat.available && seat.status === "enabled")
        .map((seat) => ({ ...seat, room_name: room.name }));
    }));
    const seats = seatGroups.flat();
    openModal("管理员代预约", `
      <div class="two-col">
        ${inputField("target_user_id", "目标学生ID", "20001", "number", true)}
        ${selectField("seat_id", "座位", "", seats.map((seat) => [seat.seat_id, `${seat.room_name} / ${seat.seat_no}`]))}
        ${inputField("start_time", "开始时间", `${today()}T19:00:00+08:00`, "text", true)}
        ${inputField("duration_hours", "预约小时数", "2", "number", true)}
      </div>
    `, async (form) => {
      const body = formObject(form);
      body.target_user_id = Number(body.target_user_id);
      body.seat_id = Number(body.seat_id);
      body.duration_hours = Number(body.duration_hours);
      await apiRequest(ENDPOINTS.reservations, { method: "POST", body });
      toast("代预约成功", "预约记录已创建");
      closeModal();
      renderReservations();
    });
  }

  async function cancelReservation(reservationId) {
    if (!window.confirm("确认由管理员取消该预约？")) return;
    await apiRequest(ENDPOINTS.reservationCancel(reservationId), {
      method: "POST",
      body: { reason: "admin_cancel" }
    });
    toast("取消成功", "预约已取消并保留操作原因");
    renderReservations();
  }

  async function renderViolations() {
    await ensureUsers();
    const query = readQuery("violationsQuery", {
      date_from: firstDayOfMonth(),
      date_to: today(),
      user_id: ""
    });
    state.violations = await apiRequest(ENDPOINTS.violations, {
      params: {
        scope: "all",
        date_from: query.date_from,
        date_to: query.date_to,
        user_id: query.user_id
      }
    });
    dom.main.innerHTML = `
      ${renderViolationFilters(query)}
      ${renderTable([
        ["violation_id", "违约ID"],
        ["user_id", "用户ID"],
        ["user_name", "用户"],
        ["reservation_id", "预约ID"],
        ["room_name", "自习室"],
        ["seat_no", "座位"],
        ["violation_time", "违约时间"],
        ["reason", "原因"]
      ], state.violations)}
    `;
    dom.main.querySelector("#violations-query").addEventListener("submit", (event) => {
      event.preventDefault();
      writeQuery("violationsQuery", formObject(event.currentTarget));
      renderViolations();
    });
  }

  function renderViolationFilters(query) {
    return `
      <form id="violations-query" class="toolbar">
        <div class="filter-grid">
          ${inputField("date_from", "开始日期", query.date_from, "date")}
          ${inputField("date_to", "结束日期", query.date_to, "date")}
          ${inputField("user_id", "用户ID", query.user_id)}
          <button type="submit" class="secondary-action">查询</button>
        </div>
      </form>
    `;
  }

  async function renderRoles() {
    state.roles = await apiRequest(ENDPOINTS.roles);
    dom.main.innerHTML = `
      <div class="toolbar">
        <div class="muted">角色权限用于控制管理端菜单和按钮展示。</div>
        ${canButton("role-create") ? `<button type="button" class="primary-action" data-role-create>新增角色</button>` : ""}
      </div>
      ${renderTable([
        ["role_id", "角色ID"],
        ["role_code", "角色编码"],
        ["role_name", "角色名称"],
        ["permission_codes", "权限点", (row) => row.permission_codes.map((code) => `<span class="pill">${escapeHtml(code)}</span>`).join(" ")],
        ["actions", "操作", (row) => renderRoleActions(row)]
      ], state.roles)}
    `;
    const create = dom.main.querySelector("[data-role-create]");
    if (create) create.addEventListener("click", () => openRoleModal());
    dom.main.querySelectorAll("[data-role-edit]").forEach((button) => {
      button.addEventListener("click", () => openRoleModal(findById(state.roles, "role_id", button.dataset.roleEdit)));
    });
    dom.main.querySelectorAll("[data-role-delete]").forEach((button) => {
      button.addEventListener("click", () => deleteRole(button.dataset.roleDelete));
    });
  }

  function renderRoleActions(row) {
    const buttons = [];
    if (canButton("role-edit")) buttons.push(`<button type="button" class="table-action" data-role-edit="${row.role_id}">编辑</button>`);
    if (canButton("role-delete")) buttons.push(`<button type="button" class="table-action danger" data-role-delete="${row.role_id}">删除</button>`);
    return actionWrap(buttons);
  }

  function openRoleModal(role) {
    const isEdit = Boolean(role);
    openModal(isEdit ? "编辑角色" : "新增角色", `
      <div class="two-col">
        ${inputField("role_name", "角色名称", role?.role_name || "", "text", true)}
        ${inputField("role_code", "角色编码", role?.role_code || "", "text")}
      </div>
      <div class="checkbox-group">
        <span>权限点</span>
        <div class="permission-list">
          ${PERMISSION_OPTIONS.map(([code, label]) => `
            <label class="check-row">
              <input type="checkbox" name="permission_codes" value="${code}" ${role?.permission_codes?.includes(code) ? "checked" : ""}>
              <span>${escapeHtml(label)} <span class="muted">${escapeHtml(code)}</span></span>
            </label>
          `).join("")}
        </div>
      </div>
    `, async (form) => {
      const body = formObject(form);
      body.permission_codes = checkedValues(form, "permission_codes");
      if (isEdit) {
        await apiRequest(ENDPOINTS.role(role.role_id), { method: "PUT", body });
        toast("修改成功", "角色权限已更新");
      } else {
        await apiRequest(ENDPOINTS.roles, { method: "POST", body });
        toast("新增成功", "角色已创建");
      }
      closeModal();
      renderRoles();
    });
  }

  async function deleteRole(roleId) {
    if (!window.confirm("确认删除该角色？")) return;
    await apiRequest(ENDPOINTS.role(roleId), { method: "DELETE" });
    toast("删除成功", "角色已删除");
    renderRoles();
  }

  async function renderUserAuth() {
    await Promise.all([ensureUsers(), ensureRoles()]);
    dom.main.innerHTML = `
      <div class="toolbar">
        <div class="muted">用户授权提交后，用户刷新权限上下文即可看到新的菜单和按钮。</div>
        ${canButton("user-role-save") ? `<button type="button" class="primary-action" data-user-auth-manual>手动授权</button>` : ""}
      </div>
      ${renderTable([
        ["user_id", "用户ID"],
        ["user_name", "姓名"],
        ["type", "类型"],
        ["role_ids", "角色", (row) => roleNames(row.role_ids)],
        ["actions", "操作", (row) => canButton("user-role-save") ? `<button type="button" class="table-action primary" data-user-auth="${row.user_id}">授权</button>` : actionWrap([])]
      ], state.users)}
    `;
    const manual = dom.main.querySelector("[data-user-auth-manual]");
    if (manual) manual.addEventListener("click", () => openUserAuthModal(null));
    dom.main.querySelectorAll("[data-user-auth]").forEach((button) => {
      button.addEventListener("click", () => openUserAuthModal(findById(state.users, "user_id", button.dataset.userAuth)));
    });
  }

  function openUserAuthModal(user) {
    openModal("用户授权", `
      <div class="two-col">
        ${inputField("user_id", "用户ID", user?.user_id || "", "text", true)}
        ${inputField("user_name", "姓名", user?.user_name || "", "text")}
      </div>
      <div class="checkbox-group">
        <span>角色</span>
        <div class="permission-list">
          ${state.roles.map((role) => `
            <label class="check-row">
              <input type="checkbox" name="role_ids" value="${role.role_id}" ${user?.role_ids?.includes(role.role_id) ? "checked" : ""}>
              <span>${escapeHtml(role.role_name)}</span>
            </label>
          `).join("")}
        </div>
      </div>
    `, async (form) => {
      const userId = form.elements.user_id.value.trim();
      const roleIds = checkedValues(form, "role_ids").map(Number);
      await apiRequest(ENDPOINTS.userRoles(userId), { method: "PUT", body: { role_ids: roleIds } });
      toast("授权成功", "用户角色已更新");
      closeModal();
      renderUserAuth();
    });
  }

  async function renderSystemParams() {
    state.systemParams = await apiRequest(ENDPOINTS.systemParams);
    dom.main.innerHTML = `
      <div class="toolbar">
        <div class="muted">系统参数由后端规则引擎最终执行，管理端负责展示和提交修改。</div>
      </div>
      ${renderTable([
        ["param_key", "参数键"],
        ["label", "名称"],
        ["value", "当前值"],
        ["description", "说明"],
        ["actions", "操作", (row) => canButton("system-param-save") ? `<button type="button" class="table-action" data-param-edit="${row.param_key}">修改</button>` : actionWrap([])]
      ], state.systemParams)}
    `;
    dom.main.querySelectorAll("[data-param-edit]").forEach((button) => {
      button.addEventListener("click", () => openParamModal(findById(state.systemParams, "param_key", button.dataset.paramEdit)));
    });
  }

  function openParamModal(param) {
    openModal("修改系统参数", `
      <div class="two-col">
        ${inputField("param_key", "参数键", param.param_key, "text", true)}
        ${inputField("value", "参数值", param.value, "number", true)}
      </div>
    `, async (form) => {
      const body = formObject(form);
      await apiRequest(ENDPOINTS.systemParam(param.param_key), { method: "PUT", body: { value: Number(body.value) } });
      toast("修改成功", "系统参数已更新");
      closeModal();
      renderSystemParams();
    });
  }

  async function ensureRooms() {
    if (!state.rooms.length) {
      state.rooms = await apiRequest(ENDPOINTS.rooms, { params: { view: "admin", include_disabled: true } });
    }
  }

  async function ensureUsers() {
    if (!state.users.length) {
      state.users = await safeApi(ENDPOINTS.users, {}, []);
    }
  }

  async function ensureRoles() {
    if (!state.roles.length) {
      state.roles = await apiRequest(ENDPOINTS.roles);
    }
  }

  async function safeApi(endpoint, options, fallback) {
    try {
      return await apiRequest(endpoint, options);
    } catch (error) {
      return fallback;
    }
  }

  async function apiRequest(endpoint, options = {}) {
    const method = options.method || "GET";
    const params = cleanParams(options.params || {});
    const body = options.body;
    const auth = options.auth !== false;

    if (state.apiMode === "mock") {
      const response = await MockApi.request({ endpoint, method, params, body, token: auth ? state.token : null });
      if (response.code !== 0) throw new Error(response.message || "request failed");
      return clone(response.data);
    }

    const url = buildUrl(state.apiBase, endpoint, params);
    const headers = { Accept: "application/json" };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (auth && state.token) headers.Authorization = `Bearer ${state.token}`;
    const response = await fetch(url, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      throw new Error(payload?.message || `HTTP ${response.status}`);
    }
    if (!payload || payload.code !== 0) {
      throw new Error(payload?.message || "接口返回格式不正确");
    }
    return payload.data;
  }

  const MockApi = (function createMockApi() {
    let db = loadMockDb();

    const accounts = {
      admin: {
        password: "admin123",
        token: "mock-admin-token",
        user: { user_id: 10001, username: "admin", display_name: "系统管理员" },
        role_codes: ["system_admin"],
        permission_codes: PERMISSION_OPTIONS.map(([code]) => code)
      },
      room_admin: {
        password: "admin123",
        token: "mock-room-admin-token",
        user: { user_id: 10002, username: "room_admin", display_name: "资源管理员" },
        role_codes: ["room_admin"],
        permission_codes: [
          "stats.read",
          "room.read",
          "room.write",
          "seat.read",
          "seat.write",
          "reservation.read",
          "reservation.assist",
          "reservation.cancel",
          "violation.read"
        ]
      },
      viewer: {
        password: "admin123",
        token: "mock-viewer-token",
        user: { user_id: 10003, username: "viewer", display_name: "只读管理员" },
        role_codes: ["operation_viewer"],
        permission_codes: [
          "stats.read",
          "room.read",
          "seat.read",
          "reservation.read",
          "violation.read",
          "role.read",
          "user_role.read",
          "system_param.read"
        ]
      }
    };

    function request({ endpoint, method, params, body, token }) {
      return new Promise((resolve) => {
        window.setTimeout(() => {
          const response = route(endpoint, method, params, body, token);
          if (method !== "GET" && response.code === 0) saveMockDb(db);
          resolve(response);
        }, 120);
      });
    }

    function route(endpoint, method, params, body, token) {
      const account = Object.values(accounts).find((item) => item.token === token);
      if (endpoint === ENDPOINTS.login && method === "POST") return login(body);
      if (!account) return fail(4003, "FORBIDDEN");

      if (endpoint === ENDPOINTS.permissions && method === "GET") return ok(permissionContext(account));
      if (endpoint === ENDPOINTS.rooms && method === "GET") return guard(account, "room.read", () => ok(queryRooms(params)));
      if (/^\/rooms\/\d+\/seats$/.test(endpoint) && method === "GET") {
        return guard(account, "seat.read", () => ok(querySeats(Number(part(endpoint, 2)), params)));
      }
      if (endpoint === ENDPOINTS.adminRooms && method === "POST") return guard(account, "room.write", () => ok(createRoom(body)));
      if (/^\/admin\/rooms\/\d+$/.test(endpoint) && method === "PUT") return guard(account, "room.write", () => ok(updateRoom(Number(part(endpoint, 3)), body)));
      if (/^\/admin\/rooms\/\d+\/disable$/.test(endpoint) && method === "POST") return guard(account, "room.write", () => ok(setRoomStatus(Number(part(endpoint, 3)), body.status)));
      if (endpoint === ENDPOINTS.adminSeats && method === "POST") return guard(account, "seat.write", () => ok(createSeat(body)));
      if (/^\/admin\/seats\/\d+$/.test(endpoint) && method === "PUT") return guard(account, "seat.write", () => ok(updateSeat(Number(part(endpoint, 3)), body)));
      if (/^\/admin\/seats\/\d+\/disable$/.test(endpoint) && method === "POST") return guard(account, "seat.write", () => ok(setSeatStatus(Number(part(endpoint, 3)), body.status)));
      if (endpoint === ENDPOINTS.reservations && method === "GET") return guard(account, "reservation.read", () => ok(queryReservations(params)));
      if (endpoint === ENDPOINTS.reservations && method === "POST") return guard(account, "reservation.assist", () => createReservation(body));
      if (/^\/reservations\/\d+\/cancel$/.test(endpoint) && method === "POST") return guard(account, "reservation.cancel", () => ok(cancelReservationMock(Number(part(endpoint, 2)), body.reason)));
      if (endpoint === ENDPOINTS.violations && method === "GET") return guard(account, "violation.read", () => ok(queryViolations(params)));
      if (endpoint === ENDPOINTS.roles && method === "GET") return guard(account, "role.read", () => ok(db.roles));
      if (endpoint === ENDPOINTS.roles && method === "POST") return guard(account, "role.write", () => ok(createRole(body)));
      if (/^\/admin\/roles\/\d+$/.test(endpoint) && method === "PUT") return guard(account, "role.write", () => ok(updateRole(Number(part(endpoint, 3)), body)));
      if (/^\/admin\/roles\/\d+$/.test(endpoint) && method === "DELETE") return guard(account, "role.delete", () => ok(deleteRoleMock(Number(part(endpoint, 3)))));
      if (endpoint === ENDPOINTS.users && method === "GET") return guard(account, "user_role.read", () => ok(db.users));
      if (/^\/admin\/users\/\d+\/roles$/.test(endpoint) && method === "PUT") return guard(account, "user_role.write", () => ok(assignRoles(Number(part(endpoint, 3)), body.role_ids)));
      if (endpoint === ENDPOINTS.systemParams && method === "GET") return guard(account, "system_param.read", () => ok(db.systemParams));
      if (/^\/admin\/system-params\/[\w-]+$/.test(endpoint) && method === "PUT") return guard(account, "system_param.write", () => ok(updateParam(part(endpoint, 3), body.value)));
      if (endpoint === ENDPOINTS.statsOverview && method === "GET") return guard(account, "stats.read", () => ok(statsOverview(params.date)));
      if (endpoint === ENDPOINTS.statsRooms && method === "GET") return guard(account, "stats.read", () => ok(statsRooms()));
      if (endpoint === ENDPOINTS.statsTimeslots && method === "GET") return guard(account, "stats.read", () => ok(statsTimeslots()));

      return fail(4041, "NOT_FOUND");
    }

    function login(body) {
      const account = accounts[body?.username];
      if (!account || account.password !== body.password) return fail(4003, "username or password invalid");
      return ok({ token: account.token, user: account.user });
    }

    function guard(account, permission, handler) {
      if (!account.permission_codes.includes(permission)) return fail(4003, "FORBIDDEN");
      try {
        return handler();
      } catch (error) {
        return fail(error.code || 4001, error.message || "PARAM_INVALID");
      }
    }

    function permissionContext(account) {
      const permissionSet = new Set(account.permission_codes);
      const menus = MENU_ITEMS.filter((item) => permissionSet.has(item.permission)).map((item) => item.code);
      const buttons = Object.entries(BUTTON_PERMISSION)
        .filter(([, permission]) => permissionSet.has(permission))
        .map(([button]) => button);
      return {
        role_codes: account.role_codes,
        permission_codes: account.permission_codes,
        menus,
        buttons
      };
    }

    function queryRooms(params) {
      return db.rooms.map((room) => roomDto(room)).filter((room) => {
        if (params.include_disabled !== true && params.include_disabled !== "true" && room.status === "disabled") return false;
        return true;
      });
    }

    function roomDto(room) {
      const seats = db.seats.filter((seat) => seat.room_id === room.room_id);
      const disabledSeats = seats.filter((seat) => seat.status === "disabled").length;
      const enabledSeats = seats.filter((seat) => seat.status === "enabled").length;
      return {
        ...room,
        total_seat_count: seats.length,
        disabled_seat_count: disabledSeats,
        available_seat_count: enabledSeats - occupiedSeatIds().filter((seatId) => seats.some((seat) => seat.seat_id === seatId)).length,
        usage_rate: seats.length ? round((seats.length - disabledSeats) / seats.length) : 0
      };
    }

    function querySeats(roomId, params) {
      return db.seats.filter((seat) => seat.room_id === roomId).filter((seat) => {
        if (params.include_disabled !== true && params.include_disabled !== "true" && seat.status === "disabled") return false;
        if (params.has_power !== undefined && String(seat.has_power) !== String(params.has_power)) return false;
        if (params.window_side !== undefined && String(seat.window_side) !== String(params.window_side)) return false;
        return true;
      }).map((seat) => ({
        ...seat,
        available: seat.status === "enabled" && !occupiedSeatIds().includes(seat.seat_id)
      }));
    }

    function createRoom(body) {
      requireFields(body, ["name", "department_scope", "open_time", "close_time"]);
      const room = {
        room_id: nextId(db.rooms, "room_id", 101),
        name: body.name,
        department_scope: body.department_scope,
        open_time: body.open_time,
        close_time: body.close_time,
        is_overnight: Boolean(body.is_overnight),
        status: "enabled"
      };
      db.rooms.push(room);
      return roomDto(room);
    }

    function updateRoom(roomId, body) {
      const room = findRequired(db.rooms, "room_id", roomId);
      Object.assign(room, pick(body, ["name", "department_scope", "open_time", "close_time", "is_overnight"]));
      return roomDto(room);
    }

    function setRoomStatus(roomId, status) {
      const room = findRequired(db.rooms, "room_id", roomId);
      room.status = status;
      return roomDto(room);
    }

    function createSeat(body) {
      requireFields(body, ["seat_no", "room_id"]);
      findRequired(db.rooms, "room_id", Number(body.room_id));
      const seat = {
        seat_id: nextId(db.seats, "seat_id", 5001),
        seat_no: body.seat_no,
        room_id: Number(body.room_id),
        has_power: Boolean(body.has_power),
        window_side: Boolean(body.window_side),
        status: "enabled"
      };
      db.seats.push(seat);
      return { ...seat, available: true };
    }

    function updateSeat(seatId, body) {
      const seat = findRequired(db.seats, "seat_id", seatId);
      Object.assign(seat, pick(body, ["seat_no", "has_power", "window_side", "status"]));
      if (body.room_id) seat.room_id = Number(body.room_id);
      return { ...seat, available: seat.status === "enabled" };
    }

    function setSeatStatus(seatId, status) {
      const seat = findRequired(db.seats, "seat_id", seatId);
      seat.status = status;
      return { ...seat, available: status === "enabled" };
    }

    function queryReservations(params) {
      return db.reservations.filter((item) => {
        if (params.date && !item.start_time.startsWith(params.date)) return false;
        if (params.status && !params.status.split(",").includes(item.status)) return false;
        if (params.room_id && String(item.room_id) !== String(params.room_id)) return false;
        if (params.user_id && String(item.user_id) !== String(params.user_id)) return false;
        return true;
      }).map(enrichReservation);
    }

    function createReservation(body) {
      requireFields(body, ["seat_id", "start_time", "duration_hours", "target_user_id"]);
      const seat = findRequired(db.seats, "seat_id", Number(body.seat_id));
      if (seat.status !== "enabled") return fail(4091, "seat disabled");
      const start = new Date(body.start_time);
      const end = new Date(start.getTime() + Number(body.duration_hours) * 60 * 60 * 1000);
      const conflict = db.reservations.some((item) => item.seat_id === seat.seat_id && ["upcoming", "checked_in"].includes(item.status) && timeOverlap(item.start_time, item.end_time, body.start_time, isoWithOffset(end)));
      if (conflict) return fail(4091, "seat time slot conflict");
      const reservation = {
        reservation_id: nextId(db.reservations, "reservation_id", 9001),
        user_id: Number(body.target_user_id),
        seat_id: seat.seat_id,
        room_id: seat.room_id,
        start_time: body.start_time,
        end_time: isoWithOffset(end),
        status: "upcoming"
      };
      db.reservations.unshift(reservation);
      return ok(enrichReservation(reservation));
    }

    function cancelReservationMock(reservationId, reason) {
      const reservation = findRequired(db.reservations, "reservation_id", reservationId);
      reservation.status = "cancelled";
      reservation.cancel_reason = reason || "admin_cancel";
      return enrichReservation(reservation);
    }

    function queryViolations(params) {
      return db.violations.filter((item) => {
        if (params.date_from && item.violation_time.slice(0, 10) < params.date_from) return false;
        if (params.date_to && item.violation_time.slice(0, 10) > params.date_to) return false;
        if (params.user_id && String(item.user_id) !== String(params.user_id)) return false;
        return true;
      }).map((item) => {
        const reservation = enrichReservation(findRequired(db.reservations, "reservation_id", item.reservation_id));
        return { ...item, user_name: reservation.user_name, room_name: reservation.room_name, seat_no: reservation.seat_no };
      });
    }

    function createRole(body) {
      requireFields(body, ["role_name"]);
      const role = {
        role_id: nextId(db.roles, "role_id", 301),
        role_code: body.role_code || slug(body.role_name),
        role_name: body.role_name,
        permission_codes: body.permission_codes || []
      };
      db.roles.push(role);
      return role;
    }

    function updateRole(roleId, body) {
      const role = findRequired(db.roles, "role_id", roleId);
      Object.assign(role, pick(body, ["role_name", "role_code", "permission_codes"]));
      return role;
    }

    function deleteRoleMock(roleId) {
      db.roles = db.roles.filter((role) => role.role_id !== roleId);
      db.users.forEach((user) => {
        user.role_ids = user.role_ids.filter((id) => id !== roleId);
      });
      return { role_id: roleId };
    }

    function assignRoles(userId, roleIds) {
      let user = db.users.find((item) => item.user_id === userId);
      if (!user) {
        user = { user_id: userId, user_name: `用户${userId}`, type: "admin", role_ids: [] };
        db.users.push(user);
      }
      user.role_ids = roleIds;
      return user;
    }

    function updateParam(key, value) {
      const param = findRequired(db.systemParams, "param_key", key);
      param.value = value;
      return param;
    }

    function statsOverview(date) {
      const rows = db.reservations.filter((item) => !date || item.start_time.startsWith(date));
      return {
        date: date || today(),
        reservation_count: rows.length,
        checkin_count: rows.filter((item) => ["checked_in", "completed"].includes(item.status)).length,
        violation_count: db.violations.length
      };
    }

    function statsRooms() {
      return db.rooms.map((room) => {
        const seats = db.seats.filter((seat) => seat.room_id === room.room_id);
        const reservations = db.reservations.filter((item) => item.room_id === room.room_id);
        return {
          room_id: room.room_id,
          room_name: room.name,
          room_usage_rate: round(reservations.length / Math.max(seats.length * 4, 1)),
          seat_usage_rate: round(reservations.filter((item) => ["checked_in", "completed"].includes(item.status)).length / Math.max(reservations.length, 1)),
          reservation_count: reservations.length
        };
      });
    }

    function statsTimeslots() {
      const slots = ["08:00", "10:00", "14:00", "19:00"];
      return slots.map((slot, index) => ({
        timeslot: `${slot}-${String(Number(slot.slice(0, 2)) + 2).padStart(2, "0")}:00`,
        reservation_count: [8, 12, 15, 22][index],
        checkin_count: [7, 10, 12, 18][index],
        violation_count: [0, 1, 1, 2][index]
      }));
    }

    function enrichReservation(item) {
      const user = db.users.find((candidate) => candidate.user_id === item.user_id) || {};
      const seat = db.seats.find((candidate) => candidate.seat_id === item.seat_id) || {};
      const room = db.rooms.find((candidate) => candidate.room_id === item.room_id) || {};
      return {
        ...item,
        user_name: user.user_name || `用户${item.user_id}`,
        seat_no: seat.seat_no || "--",
        room_name: room.name || "--"
      };
    }

    function occupiedSeatIds() {
      return db.reservations.filter((item) => item.status === "upcoming").map((item) => item.seat_id);
    }

    function ok(data) {
      return { code: 0, message: "OK", data, trace_id: `mock-${Date.now()}` };
    }

    function fail(code, message) {
      return { code, message, data: null, trace_id: `mock-${Date.now()}` };
    }

    return { request };
  })();

  function seedData() {
    return {
      rooms: [
        { room_id: 101, name: "图书馆三楼自习室", department_scope: "school", open_time: "07:00", close_time: "22:00", is_overnight: false, status: "enabled" },
        { room_id: 102, name: "信息学院自习室", department_scope: "CS", open_time: "08:00", close_time: "23:00", is_overnight: false, status: "enabled" },
        { room_id: 103, name: "东区通宵自习室", department_scope: "school", open_time: "00:00", close_time: "23:59", is_overnight: true, status: "disabled" }
      ],
      seats: [
        { seat_id: 5001, seat_no: "A-01", room_id: 101, has_power: true, window_side: true, status: "enabled" },
        { seat_id: 5002, seat_no: "A-02", room_id: 101, has_power: true, window_side: false, status: "enabled" },
        { seat_id: 5003, seat_no: "B-01", room_id: 101, has_power: false, window_side: true, status: "disabled" },
        { seat_id: 5004, seat_no: "B-02", room_id: 101, has_power: false, window_side: false, status: "enabled" },
        { seat_id: 5101, seat_no: "C-01", room_id: 102, has_power: true, window_side: false, status: "enabled" },
        { seat_id: 5102, seat_no: "C-02", room_id: 102, has_power: false, window_side: true, status: "enabled" },
        { seat_id: 5201, seat_no: "D-01", room_id: 103, has_power: true, window_side: true, status: "disabled" }
      ],
      reservations: [
        { reservation_id: 9001, user_id: 20001, seat_id: 5001, room_id: 101, start_time: `${today()}T19:00:00+08:00`, end_time: `${today()}T21:00:00+08:00`, status: "upcoming" },
        { reservation_id: 9002, user_id: 20002, seat_id: 5002, room_id: 101, start_time: `${today()}T10:00:00+08:00`, end_time: `${today()}T12:00:00+08:00`, status: "checked_in" },
        { reservation_id: 9003, user_id: 20003, seat_id: 5101, room_id: 102, start_time: `${today()}T14:00:00+08:00`, end_time: `${today()}T16:00:00+08:00`, status: "completed" },
        { reservation_id: 9004, user_id: 20001, seat_id: 5102, room_id: 102, start_time: `${today()}T08:00:00+08:00`, end_time: `${today()}T10:00:00+08:00`, status: "violated" }
      ],
      violations: [
        { violation_id: 7001, reservation_id: 9004, user_id: 20001, violation_time: `${today()}T08:15:00+08:00`, reason: "timeout_no_checkin" }
      ],
      roles: [
        { role_id: 301, role_code: "system_admin", role_name: "系统管理员", permission_codes: PERMISSION_OPTIONS.map(([code]) => code) },
        { role_id: 302, role_code: "room_admin", role_name: "资源管理员", permission_codes: ["stats.read", "room.read", "room.write", "seat.read", "seat.write", "reservation.read", "reservation.assist", "reservation.cancel", "violation.read"] },
        { role_id: 303, role_code: "operation_viewer", role_name: "运营查看员", permission_codes: ["stats.read", "room.read", "seat.read", "reservation.read", "violation.read"] }
      ],
      users: [
        { user_id: 10001, user_name: "系统管理员", type: "admin", role_ids: [301] },
        { user_id: 10002, user_name: "资源管理员", type: "admin", role_ids: [302] },
        { user_id: 20001, user_name: "张同学", type: "student", role_ids: [] },
        { user_id: 20002, user_name: "李同学", type: "student", role_ids: [] },
        { user_id: 20003, user_name: "王同学", type: "student", role_ids: [] }
      ],
      systemParams: [
        { param_key: "max_reservation_hours", label: "最大预约小时数", value: 4, description: "单次预约不超过该小时数" },
        { param_key: "max_advance_time", label: "最大提前预约天数", value: 7, description: "最早允许提前预约的天数" },
        { param_key: "checkin_timeout_minutes", label: "签到超时分钟", value: 15, description: "开始后未签到自动取消的分钟数" }
      ]
    };
  }

  function loadMockDb() {
    const db = readJson(STORAGE.mockDb, null);
    return db || seedData();
  }

  function saveMockDb(db) {
    localStorage.setItem(STORAGE.mockDb, JSON.stringify(db));
  }

  function renderTable(columns, rows) {
    if (!rows.length) return `<div class="empty-state">暂无数据</div>`;
    return `
      <div class="table-wrap">
        <table>
          <thead>
            <tr>${columns.map(([, label]) => `<th>${escapeHtml(label)}</th>`).join("")}</tr>
          </thead>
          <tbody>
            ${rows.map((row) => `
              <tr>
                ${columns.map(([key, , formatter]) => `<td>${formatter ? formatter(row) : escapeHtml(row[key] ?? "--")}</td>`).join("")}
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  function inputField(name, label, value = "", type = "text", required = false) {
    return `
      <label class="filter-field ${type === "text" ? "wide" : ""}">
        <span>${escapeHtml(label)}</span>
        <input name="${escapeHtml(name)}" type="${escapeHtml(type)}" value="${escapeHtml(value ?? "")}" ${required ? "required" : ""}>
      </label>
    `;
  }

  function selectField(name, label, value, options) {
    return `
      <label class="filter-field">
        <span>${escapeHtml(label)}</span>
        <select name="${escapeHtml(name)}">
          ${options.map(([optionValue, optionLabel]) => `
            <option value="${escapeHtml(optionValue)}" ${String(optionValue) === String(value) ? "selected" : ""}>${escapeHtml(optionLabel)}</option>
          `).join("")}
        </select>
      </label>
    `;
  }

  function openModal(title, body, onSubmit) {
    dom.modalTitle.textContent = title;
    dom.modalBody.innerHTML = body;
    dom.modalFooter.innerHTML = `
      <button type="button" class="ghost-action" data-modal-cancel>取消</button>
      <button type="submit" class="primary-action">保存</button>
    `;
    dom.modalForm.onsubmit = async (event) => {
      event.preventDefault();
      try {
        setBusy(dom.modalForm, true);
        await onSubmit(dom.modalForm);
      } catch (error) {
        toast("操作失败", error.message, "error");
      } finally {
        setBusy(dom.modalForm, false);
      }
    };
    dom.modalFooter.querySelector("[data-modal-cancel]").addEventListener("click", closeModal);
    dom.modal.showModal();
  }

  function closeModal() {
    dom.modal.close();
    dom.modalForm.onsubmit = null;
  }

  function normalizePermissions(data) {
    return {
      role_codes: data?.role_codes || [],
      permission_codes: data?.permission_codes || [],
      menus: data?.menus || [],
      buttons: data?.buttons || []
    };
  }

  function canView(item) {
    if (!item || !state.permissions) return false;
    return state.permissions.menus.includes(item.code) || state.permissions.permission_codes.includes(item.permission);
  }

  function hasPermission(code) {
    return Boolean(state.permissions?.permission_codes?.includes(code));
  }

  function canButton(code) {
    return Boolean(state.permissions?.buttons?.includes(code) || hasPermission(BUTTON_PERMISSION[code]));
  }

  function actionWrap(buttons) {
    return buttons.length ? `<div class="table-actions">${buttons.join("")}</div>` : `<span class="muted">--</span>`;
  }

  function statusBadge(status) {
    const label = {
      enabled: "启用",
      disabled: "停用",
      upcoming: "待开始",
      checked_in: "已签到",
      cancelled: "已取消",
      completed: "已完成",
      violated: "违约"
    }[status] || status;
    return `<span class="status-badge ${escapeHtml(status)}">${escapeHtml(label)}</span>`;
  }

  function yesNo(value) {
    return value ? `<span class="status-badge enabled">是</span>` : `<span class="status-badge disabled">否</span>`;
  }

  function percent(value) {
    if (value === undefined || value === null || Number.isNaN(Number(value))) return "--";
    return `${Math.round(Number(value) * 100)}%`;
  }

  function roleNames(roleIds) {
    if (!roleIds?.length) return `<span class="muted">未分配</span>`;
    return roleIds.map((id) => {
      const role = state.roles.find((item) => item.role_id === id);
      return `<span class="pill">${escapeHtml(role?.role_name || id)}</span>`;
    }).join(" ");
  }

  function formObject(form) {
    const object = {};
    new FormData(form).forEach((value, key) => {
      if (object[key] !== undefined) {
        object[key] = Array.isArray(object[key]) ? [...object[key], value] : [object[key], value];
      } else {
        object[key] = value;
      }
    });
    return object;
  }

  function checkedValues(form, name) {
    return Array.from(form.querySelectorAll(`input[name="${name}"]:checked`)).map((input) => input.value);
  }

  function cleanParams(params) {
    return Object.fromEntries(Object.entries(params).filter(([, value]) => value !== "" && value !== undefined && value !== null));
  }

  function buildUrl(base, endpoint, params) {
    const url = new URL(`${normalizeBase(base)}${endpoint}`, window.location.href);
    Object.entries(params).forEach(([key, value]) => url.searchParams.set(key, value));
    return url.toString();
  }

  function normalizeBase(value) {
    return String(value || "/api/v1").replace(/\/$/, "");
  }

  function emptyToUndefined(value) {
    if (value === "" || value === undefined || value === null) return undefined;
    return value;
  }

  function readQuery(key, fallback) {
    return readJson(`studySeatAdmin.${key}`, fallback);
  }

  function writeQuery(key, value) {
    localStorage.setItem(`studySeatAdmin.${key}`, JSON.stringify(value));
  }

  function readJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function findById(rows, key, value) {
    return rows.find((row) => String(row[key]) === String(value));
  }

  function findRequired(rows, key, value) {
    const row = findById(rows, key, value);
    if (!row) {
      const error = new Error("target data not found");
      error.code = 4041;
      throw error;
    }
    return row;
  }

  function requireFields(body, fields) {
    fields.forEach((field) => {
      if (body?.[field] === undefined || body?.[field] === "") {
        const error = new Error(`${field} is required`);
        error.code = 4001;
        throw error;
      }
    });
  }

  function pick(object, keys) {
    return Object.fromEntries(keys.filter((key) => object?.[key] !== undefined).map((key) => [key, object[key]]));
  }

  function nextId(rows, key, start) {
    return Math.max(start - 1, ...rows.map((row) => Number(row[key]) || 0)) + 1;
  }

  function part(endpoint, index) {
    return endpoint.split("/")[index];
  }

  function slug(value) {
    return String(value || "role").trim().toLowerCase().replace(/\s+/g, "_");
  }

  function round(value) {
    return Math.round(value * 100) / 100;
  }

  function timeOverlap(startA, endA, startB, endB) {
    return new Date(startA) < new Date(endB) && new Date(startB) < new Date(endA);
  }

  function isoWithOffset(date) {
    const pad = (value) => String(value).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}+08:00`;
  }

  function today() {
    const now = new Date();
    const pad = (value) => String(value).padStart(2, "0");
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  }

  function firstDayOfMonth() {
    return `${today().slice(0, 8)}01`;
  }

  function escapeHtml(value) {
    return String(value)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function setBusy(form, busy) {
    Array.from(form.elements).forEach((element) => {
      element.disabled = busy;
    });
  }

  function toast(title, message, type = "success") {
    const region = document.getElementById("toast-region");
    const item = document.createElement("div");
    item.className = `toast ${type}`;
    item.innerHTML = `<strong>${escapeHtml(title)}</strong><span>${escapeHtml(message || "")}</span>`;
    region.appendChild(item);
    window.setTimeout(() => item.remove(), 3600);
  }
})();
