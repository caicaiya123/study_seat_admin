# 管理端数据与 MySQL 对接契约

本文档补充 4 号管理端前端的数据来源和后续 MySQL 对接方式。

## 一、结论

`collaboration.md` 已明确技术栈是 `Python + JS + MySQL`，并约定：

- 后端 API 服务端口：`backend:8000`
- 前端 Web 服务端口：`frontend:8080`
- MySQL 服务端口：`mysql:3306`
- 数据库环境变量：`DB_HOST`、`DB_PORT`、`DB_NAME`、`DB_USER`、`DB_PASSWORD`
- 前端请求后端基础地址：`API_BASE_URL`

但当前协作文档没有给出完整 MySQL 表结构。因此 4 号前端先内置 mock 数据完成页面和交互演示，后续通过真实 `/api/v1` REST 接口接入后端，由后端读写 MySQL。

重要边界：

- 前端不直接连接 MySQL。
- 前端只调用 REST API。
- Python 后端负责 MySQL 连接、事务、权限校验和业务规则。
- 前端 mock 数据仅用于联调前演示，不作为最终数据源。

## 二、当前前端 mock 数据范围

当前 `src/app.js` 中的 mock 覆盖：

- `rooms`：自习室台账
- `seats`：座位台账
- `reservations`：预约记录
- `violations`：违约记录
- `roles`：角色
- `users`：用户
- `systemParams`：系统参数

mock 数据会保存到浏览器 localStorage：

```text
studySeatAdmin.mockDb
```

因此新增、编辑、停用、授权等操作刷新后仍会保留。需要重置 mock 数据时，可在浏览器 DevTools Console 执行：

```js
localStorage.removeItem("studySeatAdmin.mockDb")
location.reload()
```

## 三、建议 MySQL 表

后端可按以下表支撑 4 号管理端功能。

### 1. 用户表 `users`

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `user_id` | BIGINT PK | 用户 ID |
| `username` | VARCHAR(64) UNIQUE | 登录账号 |
| `password_hash` | VARCHAR(255) | 密码哈希 |
| `user_name` | VARCHAR(64) | 显示姓名 |
| `department_id` | VARCHAR(64) | 院系 ID |
| `type` | VARCHAR(20) | `student` / `admin` |
| `status` | VARCHAR(20) | `enabled` / `disabled` |
| `created_at` | DATETIME | 创建时间 |
| `updated_at` | DATETIME | 更新时间 |

### 2. 角色表 `roles`

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `role_id` | BIGINT PK | 角色 ID |
| `role_code` | VARCHAR(64) UNIQUE | 角色编码 |
| `role_name` | VARCHAR(64) | 角色名称 |
| `created_at` | DATETIME | 创建时间 |
| `updated_at` | DATETIME | 更新时间 |

### 3. 权限表 `permissions`

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `permission_code` | VARCHAR(64) PK | 权限编码 |
| `permission_name` | VARCHAR(64) | 权限名称 |
| `permission_type` | VARCHAR(20) | `menu` / `button` / `api` |

### 4. 用户角色表 `user_roles`

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `user_id` | BIGINT | 用户 ID |
| `role_id` | BIGINT | 角色 ID |

建议联合主键：

```sql
PRIMARY KEY (user_id, role_id)
```

### 5. 角色权限表 `role_permissions`

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `role_id` | BIGINT | 角色 ID |
| `permission_code` | VARCHAR(64) | 权限编码 |

建议联合主键：

```sql
PRIMARY KEY (role_id, permission_code)
```

### 6. 自习室表 `rooms`

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `room_id` | BIGINT PK | 自习室 ID |
| `name` | VARCHAR(100) | 自习室名称 |
| `department_scope` | VARCHAR(64) | 开放范围 |
| `open_time` | TIME | 开放时间 |
| `close_time` | TIME | 关闭时间 |
| `is_overnight` | BOOLEAN | 是否通宵 |
| `status` | VARCHAR(20) | `enabled` / `disabled` |
| `created_at` | DATETIME | 创建时间 |
| `updated_at` | DATETIME | 更新时间 |

### 7. 座位表 `seats`

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `seat_id` | BIGINT PK | 座位 ID |
| `room_id` | BIGINT | 所属自习室 |
| `seat_no` | VARCHAR(32) | 座位编号 |
| `has_power` | BOOLEAN | 是否有电源 |
| `window_side` | BOOLEAN | 是否靠窗 |
| `status` | VARCHAR(20) | `enabled` / `disabled` |
| `created_at` | DATETIME | 创建时间 |
| `updated_at` | DATETIME | 更新时间 |

### 8. 预约表 `reservations`

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `reservation_id` | BIGINT PK | 预约 ID |
| `user_id` | BIGINT | 学生用户 ID |
| `seat_id` | BIGINT | 座位 ID |
| `room_id` | BIGINT | 自习室 ID |
| `start_time` | DATETIME | 开始时间 |
| `end_time` | DATETIME | 结束时间 |
| `status` | VARCHAR(20) | `upcoming` / `checked_in` / `cancelled` / `completed` / `violated` |
| `cancel_reason` | VARCHAR(64) | 取消原因 |
| `created_by` | BIGINT | 操作者 ID |
| `created_at` | DATETIME | 创建时间 |
| `updated_at` | DATETIME | 更新时间 |

### 9. 违约表 `violations`

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `violation_id` | BIGINT PK | 违约 ID |
| `reservation_id` | BIGINT | 关联预约 |
| `user_id` | BIGINT | 用户 ID |
| `violation_time` | DATETIME | 违约时间 |
| `reason` | VARCHAR(64) | 违约原因 |
| `created_at` | DATETIME | 创建时间 |

### 10. 系统参数表 `system_params`

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `param_key` | VARCHAR(64) PK | 参数键 |
| `label` | VARCHAR(64) | 展示名称 |
| `value` | VARCHAR(255) | 参数值 |
| `description` | VARCHAR(255) | 参数说明 |
| `updated_at` | DATETIME | 更新时间 |

## 四、前端接口到 MySQL 表映射

| 前端功能 | API | 后端主要读写表 |
| --- | --- | --- |
| 登录 | `POST /api/v1/auth/login` | `users`、`user_roles`、`roles` |
| 当前权限上下文 | `GET /api/v1/me/permissions` | `users`、`user_roles`、`roles`、`role_permissions`、`permissions` |
| 自习室列表 | `GET /api/v1/rooms?view=admin&include_disabled=true` | `rooms`、`seats`、`reservations` |
| 新增自习室 | `POST /api/v1/admin/rooms` | `rooms` |
| 编辑自习室 | `PUT /api/v1/admin/rooms/{room_id}` | `rooms` |
| 停用/恢复自习室 | `POST /api/v1/admin/rooms/{room_id}/disable` | `rooms` |
| 座位列表 | `GET /api/v1/rooms/{room_id}/seats?view=admin&include_disabled=true` | `seats`、`reservations` |
| 新增座位 | `POST /api/v1/admin/seats` | `seats` |
| 编辑座位 | `PUT /api/v1/admin/seats/{seat_id}` | `seats` |
| 停用/恢复座位 | `POST /api/v1/admin/seats/{seat_id}/disable` | `seats` |
| 预约记录 | `GET /api/v1/reservations?scope=all` | `reservations`、`rooms`、`seats`、`users` |
| 管理员代预约 | `POST /api/v1/reservations` | `reservations`、`seats`、`system_params` |
| 管理员取消预约 | `POST /api/v1/reservations/{reservation_id}/cancel` | `reservations` |
| 违约记录 | `GET /api/v1/violations?scope=all` | `violations`、`reservations`、`rooms`、`seats`、`users` |
| 角色列表 | `GET /api/v1/admin/roles` | `roles`、`role_permissions` |
| 新增角色 | `POST /api/v1/admin/roles` | `roles`、`role_permissions` |
| 编辑角色 | `PUT /api/v1/admin/roles/{role_id}` | `roles`、`role_permissions` |
| 删除角色 | `DELETE /api/v1/admin/roles/{role_id}` | `roles`、`role_permissions`、`user_roles` |
| 用户授权 | `PUT /api/v1/admin/users/{user_id}/roles` | `user_roles` |
| 用户列表，可选补充 | `GET /api/v1/admin/users` | `users`、`user_roles` |
| 系统参数 | `GET /api/v1/admin/system-params` | `system_params` |
| 修改系统参数 | `PUT /api/v1/admin/system-params/{param_key}` | `system_params` |

说明：`collaboration.md` 已定义用户授权写接口，但没有定义用户列表查询接口。当前前端支持两种方式：如果后端提供 `GET /api/v1/admin/users`，页面显示用户表格；如果后端暂时不提供，管理员仍可通过“手动授权”输入 `user_id` 并调用 `PUT /api/v1/admin/users/{user_id}/roles`。

## 五、后端需要保证的规则

- 所有管理端写接口必须校验 `Authorization: Bearer <token>`。
- 服务端从 token 中解析 `user_id`、`role_codes`、`department_id`。
- 前端传入的 `view=admin`、`scope=all` 不能替代权限校验。
- 自习室和座位停用建议逻辑删除，不物理删除。
- 同一座位同一时段必须避免预约冲突。
- 管理员代预约必须校验 `target_user_id` 是否存在且是学生。
- 管理员取消预约必须记录 `reason=admin_cancel`。

## 六、前端切换真实 MySQL 数据的步骤

1. 后端启动 Python API，并连接 MySQL。
2. 后端实现本文件和 `collaboration.md` 约定的接口。
3. 管理端登录页选择“真实接口”。
4. 接口基址填写：

```text
http://localhost:8000/api/v1
```

5. 登录后前端会自动使用真实 API，不再使用 mock 数据。
