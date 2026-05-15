# 4号管理端与2号后端对接文档

本文档用于 4 号管理端前端与 2 号核心业务后端进行接口、权限、数据持久化对接。

MySQL 表结构建议、API 到表的映射、前后端数据边界详见：

- [mysql-api-contract.md](./mysql-api-contract.md)

权限编码、菜单编码、按钮编码和接口调用样例详见：

- [permission-integration.md](./permission-integration.md)

## 一、当前 4 号前端状态

4 号管理端前端模块已完成可演示版本，目录为：

```text
study-seat-admin-auth/
```

已完成页面：

- 登录页
- Dashboard / 管理首页
- 自习室管理
- 座位管理
- 预约记录
- 违约记录
- 角色管理
- 用户授权
- 系统参数

已完成前端基础能力：

- API 请求封装
- Mock / 真实接口模式切换
- Bearer Token 自动携带
- `GET /api/v1/me/permissions` 权限上下文接入
- 基于 `menus` 的动态菜单
- 基于 `buttons` / `permission_codes` 的按钮级权限展示
- 统一表格、筛选栏、弹窗表单
- Mock 数据 localStorage 持久化

本地运行：

```bash
cd study-seat-admin-auth
python3 -m http.server 5173 --directory .
```

访问：

```text
http://127.0.0.1:5173
```

Mock 账号：

```text
admin / admin123
room_admin / admin123
viewer / admin123
```

## 二、对接原则

前端不直接连接 MySQL。

对接链路为：

```text
管理端前端 JS -> /api/v1 REST API -> Python 后端 -> MySQL
```

前端只负责：

- 页面展示
- 表单提交
- token 携带
- 菜单和按钮级展示控制
- 错误提示

后端必须负责：

- 登录认证
- token 签发和解析
- 最终权限校验
- MySQL 读写
- 预约冲突校验
- 系统参数规则校验
- 资源停用、预约取消、角色授权等业务一致性

## 三、需要 2 号后端确认的接口

### 1. 登录接口

当前前端暂定：

```text
POST /api/v1/auth/login
```

请求体：

```json
{
  "username": "admin",
  "password": "admin123"
}
```

期望响应：

```json
{
  "code": 0,
  "message": "OK",
  "data": {
    "token": "admin_token",
    "user": {
      "user_id": 10001,
      "username": "admin",
      "display_name": "系统管理员"
    }
  },
  "trace_id": "req-20260424-login"
}
```

待确认：

- 后端是否采用 `POST /api/v1/auth/login`
- 如果不是，请给出最终登录路径
- `user` 字段是否返回 `user_id`、`username`、`display_name`
- token 是否为 JWT 或普通 bearer token

如果路径变化，前端只需修改：

```text
study-seat-admin-auth/src/app.js
ENDPOINTS.login
```

### 2. 权限上下文接口

必须实现：

```text
GET /api/v1/me/permissions
Authorization: Bearer <token>
```

期望响应：

```json
{
  "code": 0,
  "message": "OK",
  "data": {
    "role_codes": ["room_admin"],
    "permission_codes": ["room.read", "room.write", "seat.read"],
    "menus": ["room-management", "seat-management"],
    "buttons": ["room-create", "room-edit", "seat-create"]
  },
  "trace_id": "req-20260424-permissions"
}
```

待确认：

- `menus` 是否按前端菜单编码返回
- `buttons` 是否按前端按钮编码返回
- `permission_codes` 是否包含角色所有权限点
- 无权限时返回 `4003 FORBIDDEN` 还是空数组

菜单和按钮编码详见：

- [permission-integration.md](./permission-integration.md)

### 3. 用户列表接口，可选

`collaboration.md` 中已经定义了用户授权写接口：

```text
PUT /api/v1/admin/users/{user_id}/roles
```

但没有定义用户列表查询接口。为了管理端页面体验，前端当前支持可选接口：

```text
GET /api/v1/admin/users
```

期望响应：

```json
{
  "code": 0,
  "message": "OK",
  "data": [
    {
      "user_id": 10002,
      "user_name": "资源管理员",
      "type": "admin",
      "role_ids": [302]
    }
  ],
  "trace_id": "req-20260424-users"
}
```

待确认：

- 2 号是否愿意补 `GET /api/v1/admin/users`
- 如果暂时不补，前端仍可通过“手动授权”输入 `user_id`，直接调用 `PUT /api/v1/admin/users/{user_id}/roles`

## 四、管理端需要后端实现的接口清单

### 登录与权限

```text
POST /api/v1/auth/login
GET  /api/v1/me/permissions
```

### 自习室管理

```text
GET  /api/v1/rooms?view=admin&include_disabled=true
POST /api/v1/admin/rooms
PUT  /api/v1/admin/rooms/{room_id}
POST /api/v1/admin/rooms/{room_id}/disable
```

### 座位管理

```text
GET  /api/v1/rooms/{room_id}/seats?view=admin&include_disabled=true
POST /api/v1/admin/seats
PUT  /api/v1/admin/seats/{seat_id}
POST /api/v1/admin/seats/{seat_id}/disable
```

### 预约与违约

```text
GET  /api/v1/reservations?scope=all
POST /api/v1/reservations
POST /api/v1/reservations/{reservation_id}/cancel
GET  /api/v1/violations?scope=all
```

### RBAC

```text
GET    /api/v1/admin/roles
POST   /api/v1/admin/roles
PUT    /api/v1/admin/roles/{role_id}
DELETE /api/v1/admin/roles/{role_id}
PUT    /api/v1/admin/users/{user_id}/roles
GET    /api/v1/admin/users
```

其中 `GET /api/v1/admin/users` 为可选补充接口。

### 系统参数与统计，可用于展示增强

```text
GET /api/v1/admin/system-params
PUT /api/v1/admin/system-params/{param_key}
GET /api/v1/admin/stats/overview
GET /api/v1/admin/stats/rooms
GET /api/v1/admin/stats/timeslots
```

## 五、统一响应格式

所有接口必须使用 `collaboration.md` 中的统一格式：

```json
{
  "code": 0,
  "message": "OK",
  "data": {},
  "trace_id": "req-20260424-0001"
}
```

错误响应：

```json
{
  "code": 4003,
  "message": "FORBIDDEN",
  "data": null,
  "trace_id": "req-20260424-0002"
}
```

前端已按该格式解析：

- `code === 0`：认为成功
- `code !== 0`：展示 `message`
- HTTP 非 2xx：展示 HTTP 错误或后端 `message`

## 六、需要优先打通的接口顺序

建议 2 号后端按以下顺序提供接口，便于逐步联调：

1. `POST /api/v1/auth/login`
2. `GET /api/v1/me/permissions`
3. `GET /api/v1/rooms?view=admin&include_disabled=true`
4. `GET /api/v1/rooms/{room_id}/seats?view=admin&include_disabled=true`
5. 自习室和座位的新增、编辑、停用/恢复接口
6. `GET /api/v1/reservations?scope=all`
7. 管理员代预约与取消预约接口
8. `GET /api/v1/violations?scope=all`
9. 角色管理和用户授权接口
10. 系统参数和统计接口

这样可以先完成“登录 -> 权限 -> 资源台账”的主路径，再接运营和 RBAC。

## 七、后端权限校验要求

前端已经根据权限上下文隐藏菜单和按钮，但这只是用户体验控制。

后端仍必须校验：

- 当前 token 是否有效
- 当前用户是否有访问接口权限
- 当前用户是否能执行写操作
- 管理员代预约时是否有 `reservation.assist`
- 管理员取消预约时是否有 `reservation.cancel`
- 角色维护时是否有 `role.write` / `role.delete`
- 用户授权时是否有 `user_role.write`

不要只依赖前端是否展示按钮。

## 八、MySQL 持久化说明

前端当前 mock 数据存在浏览器 localStorage：

```text
studySeatAdmin.mockDb
```

这只是联调前的演示数据。

真实环境数据必须由后端写入 MySQL。建议表结构、字段、API 到表映射见：

- [mysql-api-contract.md](./mysql-api-contract.md)

特别注意：

- 自习室和座位建议逻辑停用，不物理删除。
- 角色删除需要同步处理 `role_permissions` 和 `user_roles`。
- 预约取消要保留 `cancel_reason=admin_cancel`。
- 预约冲突校验必须在后端完成。

## 九、联调检查清单

### 登录权限

- 管理员能登录并获取 token。
- 登录后前端能请求 `GET /api/v1/me/permissions`。
- 不同角色返回不同 `menus` 和 `buttons`。
- 无权限接口返回 `4003 FORBIDDEN`。

### 资源台账

- 管理端能看到启用和停用自习室。
- 新增、编辑、停用、恢复自习室后列表刷新正确。
- 座位能显示 `has_power`、`window_side`、`status`。
- 新增、编辑、停用、恢复座位后列表刷新正确。

### 运营记录

- 能查询全量预约记录。
- 能按日期、状态、自习室、用户筛选。
- 管理员代预约会传 `target_user_id`。
- 管理员取消预约会传 `reason=admin_cancel`。
- 能查询全量违约记录。

### RBAC

- 能查询角色列表。
- 能新增、编辑、删除角色。
- 能给用户分配角色。
- 用户重新登录或刷新权限后，菜单和按钮变化正确。

## 十、对接会议要确认的问题

建议和 2 号对接时逐项确认：

- 登录接口最终路径是什么？
- token 中是否包含 `user_id`、`role_codes`、`department_id`？
- `GET /api/v1/me/permissions` 的 `menus`、`buttons` 是否按前端编码返回？
- 是否补充 `GET /api/v1/admin/users`？
- 自习室、座位停用时，已有预约如何处理？
- 管理员代预约是否允许给任意学生预约？
- 角色删除时，如果已有用户绑定该角色，后端如何处理？
- 系统参数接口是否由 2 号实现，还是放到后续阶段？
- 统计接口是否由 6 号实现，还是后端先提供 mock/聚合结果？

## 十一、前端切换真实接口方式

登录页选择：

```text
真实接口
```

接口基址填写：

```text
http://localhost:8000/api/v1
```

然后使用后端提供的真实管理员账号登录。

如果接口路径、字段或权限编码有变化，需要同步修改：

```text
study-seat-admin-auth/src/app.js
```
