# 管理端权限联调说明

本文档记录 4 号管理端 Web 与 RBAC 模块的权限编码、接口调用和自测口径。

## 一、权限上下文接口

管理端登录后必须请求：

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
    "permission_codes": ["room.read", "room.write", "seat.read", "seat.write"],
    "menus": ["room-management", "seat-management"],
    "buttons": ["room-create", "room-edit", "seat-create", "seat-edit"]
  },
  "trace_id": "req-20260424-0401"
}
```

前端处理原则：

- `menus` 控制侧边栏是否显示。
- `buttons` 控制新增、编辑、停用、代预约、授权等按钮是否显示。
- `permission_codes` 作为兜底能力判断。
- 前端仅做展示收敛，真实权限仍以后端接口校验为准。

## 二、菜单编码

| 菜单编码 | 页面 | 依赖权限 |
| --- | --- | --- |
| `dashboard` | 首页统计 | `stats.read` |
| `room-management` | 自习室管理 | `room.read` |
| `seat-management` | 座位管理 | `seat.read` |
| `reservation-records` | 预约记录 | `reservation.read` |
| `violation-records` | 违约记录 | `violation.read` |
| `role-management` | 角色管理 | `role.read` |
| `user-authorization` | 用户授权 | `user_role.read` |
| `system-params` | 系统参数 | `system_param.read` |

## 三、按钮编码

| 按钮编码 | 用途 | 依赖权限 |
| --- | --- | --- |
| `room-create` | 新增自习室 | `room.write` |
| `room-edit` | 编辑自习室 | `room.write` |
| `room-disable` | 停用/恢复自习室 | `room.write` |
| `seat-create` | 新增座位 | `seat.write` |
| `seat-edit` | 编辑座位 | `seat.write` |
| `seat-disable` | 停用/恢复座位 | `seat.write` |
| `reservation-create-for-user` | 管理员代预约 | `reservation.assist` |
| `reservation-cancel` | 管理员取消预约 | `reservation.cancel` |
| `role-create` | 新增角色 | `role.write` |
| `role-edit` | 编辑角色 | `role.write` |
| `role-delete` | 删除角色 | `role.delete` |
| `user-role-save` | 保存用户授权 | `user_role.write` |
| `system-param-save` | 修改系统参数 | `system_param.write` |

## 四、接口调用记录模板

### 1. 查询自习室台账

```bash
curl -X GET "http://localhost:8000/api/v1/rooms?view=admin&include_disabled=true" \
  -H "Authorization: Bearer <admin_token>"
```

前端页面：自习室管理  
权限要求：`room.read`

### 2. 新增自习室

```bash
curl -X POST "http://localhost:8000/api/v1/admin/rooms" \
  -H "Authorization: Bearer <admin_token>" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "图书馆三楼自习室",
    "department_scope": "school",
    "open_time": "07:00",
    "close_time": "22:00",
    "is_overnight": false
  }'
```

前端页面：自习室管理  
权限要求：`room.write`

### 3. 查询座位台账

```bash
curl -X GET "http://localhost:8000/api/v1/rooms/101/seats?view=admin&include_disabled=true" \
  -H "Authorization: Bearer <admin_token>"
```

前端页面：座位管理  
权限要求：`seat.read`

### 4. 管理员代预约

```bash
curl -X POST "http://localhost:8000/api/v1/reservations" \
  -H "Authorization: Bearer <admin_token>" \
  -H "Content-Type: application/json" \
  -d '{
    "seat_id": 5001,
    "start_time": "2026-04-24T19:00:00+08:00",
    "duration_hours": 2,
    "target_user_id": 20001
  }'
```

前端页面：预约记录  
权限要求：`reservation.assist`

### 5. 管理员取消预约

```bash
curl -X POST "http://localhost:8000/api/v1/reservations/9001/cancel" \
  -H "Authorization: Bearer <admin_token>" \
  -H "Content-Type: application/json" \
  -d '{
    "reason": "admin_cancel"
  }'
```

前端页面：预约记录  
权限要求：`reservation.cancel`

### 6. 查询违约记录

```bash
curl -X GET "http://localhost:8000/api/v1/violations?scope=all&date_from=2026-04-01&date_to=2026-04-30" \
  -H "Authorization: Bearer <admin_token>"
```

前端页面：违约记录  
权限要求：`violation.read`

### 7. 维护角色

```bash
curl -X POST "http://localhost:8000/api/v1/admin/roles" \
  -H "Authorization: Bearer <admin_token>" \
  -H "Content-Type: application/json" \
  -d '{
    "role_name": "值班管理员",
    "permission_codes": ["room.read", "reservation.read", "violation.read"]
  }'
```

前端页面：角色管理  
权限要求：`role.write`

### 8. 用户授权

```bash
curl -X PUT "http://localhost:8000/api/v1/admin/users/10002/roles" \
  -H "Authorization: Bearer <admin_token>" \
  -H "Content-Type: application/json" \
  -d '{
    "role_ids": [302]
  }'
```

前端页面：用户授权  
权限要求：`user_role.write`

## 五、自测记录

| 场景 | Mock 账号 | 结果 |
| --- | --- | --- |
| 全权限菜单和按钮展示 | `admin` | 通过 |
| 资源管理员无 RBAC 菜单 | `room_admin` | 通过 |
| 只读用户无新增、编辑、删除按钮 | `viewer` | 通过 |
| 自习室新增、编辑、停用、恢复 | `admin` | 通过 |
| 座位新增、编辑、停用、恢复 | `admin` | 通过 |
| 管理员代预约与取消预约 | `admin` | 通过 |
| 角色新增、编辑、删除 | `admin` | 通过 |
| 用户角色授权 | `admin` | 通过 |

截图建议：

- 使用 `admin` 登录后的完整菜单。
- 使用 `viewer` 登录后的只读菜单和无按钮状态。
- 自习室管理新增弹窗。
- 预约记录中的代预约弹窗。
- 角色管理权限点勾选弹窗。
