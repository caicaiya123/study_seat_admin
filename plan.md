# 4号模块开发计划：管理端前端 + RBAC

本文档用于指导 4 号成员完成自习座位预约系统中的管理端 Web 与 RBAC 权限模块。后续开发、联调、测试和上传华为云 DevCloud 均按本文档推进。

## 一、个人负责范围

4 号负责 `study-seat-admin-auth` 模块，核心目标是完成管理后台页面、登录鉴权、角色权限维护、菜单和按钮级权限展示，并与 2 号后端核心业务接口联调。

主要交付物：

- 管理端 Web 页面
- 管理员登录与 token 使用方案
- RBAC 角色、权限、用户授权页面
- 菜单和按钮级权限展示逻辑
- 自习室管理、座位管理、预约记录、违约记录页面
- 管理员代预约、管理员取消预约操作
- 权限联调说明与模块自测记录

## 二、严格依据的用户故事

来自 `story.md` 的管理端相关故事：

- 管理员希望设定哪些自习室可用，用于动态管理开放学习空间。
- 管理员希望为自习室设置开放时间，用于控制不同自习室开放安排。
- 管理员希望标记靠近固定插座或移动导轨插座的座位，便于学生筛选。
- 管理员希望查看自习室和座位的预约情况，用于调整管理策略。
- 管理员希望调整最大预约时间和最大预约小时数等系统参数。
- 管理员希望维护角色、给用户分配角色，用于建立权限体系。
- 管理端角色用户希望在授权情况下查看预约记录和违约记录。
- 管理端角色用户希望在授权情况下为用户预约或取消预约。
- 管理端角色用户希望在授权情况下登记和注销座位、自习室。
- 管理端界面只展示当前用户被授权的功能，避免误操作。

## 三、页面与功能拆分

### 1. 登录与权限初始化

目标：

- 提供管理员登录入口。
- 登录成功后保存 token。
- 所有请求自动携带 `Authorization: Bearer <token>`。
- 页面初始化时请求当前用户权限上下文。

需要调用：

- `GET /api/v1/me/permissions`

前端要保存：

- `role_codes`
- `permission_codes`
- `menus`
- `buttons`

验收标准：

- 未登录访问管理端页面时跳转登录页。
- 登录后能获取权限上下文。
- 无权限菜单不展示，无权限按钮隐藏或禁用。
- 前端只做展示收敛，最终权限以服务端校验为准。

### 2. 管理端布局与动态菜单

目标：

- 搭建管理后台基础布局。
- 根据 `menus` 动态渲染侧边栏。
- 根据 `permission_codes` 或 `buttons` 控制页面操作按钮。

建议菜单：

- 首页 / 统计总览
- 自习室管理
- 座位管理
- 预约记录
- 违约记录
- 角色管理
- 用户授权
- 系统参数

建议权限工具：

- `hasPermission(code)`
- `hasMenu(menuCode)`
- `hasButton(buttonCode)`

验收标准：

- 不同权限账号看到不同菜单。
- 没有操作权限时不显示新增、编辑、停用、授权等按钮。

### 3. 自习室管理

目标：

- 展示自习室台账。
- 支持按日期、状态、开放范围等条件筛选。
- 支持新增自习室、编辑开放时间、停用或恢复自习室。

需要调用：

- `GET /api/v1/rooms?view=admin&include_disabled=true`
- `POST /api/v1/admin/rooms`
- `PUT /api/v1/admin/rooms/{room_id}`
- `POST /api/v1/admin/rooms/{room_id}/disable`

关键字段：

- `room_id`
- `name`
- `department_scope`
- `open_time`
- `close_time`
- `is_overnight`
- `status`
- `available_seat_count`
- `total_seat_count`
- `disabled_seat_count`
- `usage_rate`

验收标准：

- 能查看启用和停用的自习室。
- 能新增自习室。
- 能编辑自习室名称、开放范围、开放时间、是否通宵。
- 能停用或恢复自习室。
- 接口错误时显示统一错误提示。

### 4. 座位管理

目标：

- 展示某个自习室下的座位台账。
- 支持按自习室、状态、电源、靠窗条件筛选。
- 支持新增座位、编辑座位、停用或恢复座位。

需要调用：

- `GET /api/v1/rooms/{room_id}/seats?view=admin&include_disabled=true`
- `POST /api/v1/admin/seats`
- `PUT /api/v1/admin/seats/{seat_id}`
- `POST /api/v1/admin/seats/{seat_id}/disable`

关键字段：

- `seat_id`
- `seat_no`
- `room_id`
- `has_power`
- `window_side`
- `status`
- `available`

验收标准：

- 能按房间查看座位。
- 能查看座位是否带电源、是否靠窗、是否启用。
- 能新增、编辑、停用、恢复座位。
- 停用座位不破坏历史预约记录。

### 5. 预约记录与管理员代操作

目标：

- 管理端查看全量预约记录。
- 支持按日期、状态、自习室、用户过滤。
- 支持管理员代用户预约。
- 支持管理员取消用户预约。

需要调用：

- `GET /api/v1/reservations?scope=all`
- `POST /api/v1/reservations`
- `POST /api/v1/reservations/{reservation_id}/cancel`

查询参数：

- `scope=all`
- `status`
- `date`
- `room_id`
- `user_id`

代预约请求体：

```json
{
  "seat_id": 5001,
  "start_time": "2026-04-24T19:00:00+08:00",
  "duration_hours": 2,
  "target_user_id": 20001
}
```

取消预约请求体：

```json
{
  "reason": "admin_cancel"
}
```

验收标准：

- 能按条件查询预约记录。
- 能看到预约状态：`upcoming | checked_in | cancelled | completed | violated`。
- 管理员代预约必须传 `target_user_id`。
- 管理员取消预约必须记录 `admin_cancel` 原因。

### 6. 违约记录

目标：

- 管理端查看全量违约记录。
- 支持按日期区间、用户筛选。

需要调用：

- `GET /api/v1/violations?scope=all`

查询参数：

- `scope=all`
- `user_id`
- `date_from`
- `date_to`

验收标准：

- 能查看违约用户、违约时间、关联预约、座位和自习室信息。
- 能按用户和日期范围过滤。
- 无权限用户看不到违约记录菜单。

### 7. 角色管理

目标：

- 管理角色列表。
- 支持新增、编辑、删除角色。
- 为角色配置权限点。

需要调用：

- `GET /api/v1/admin/roles`
- `POST /api/v1/admin/roles`
- `PUT /api/v1/admin/roles/{role_id}`
- `DELETE /api/v1/admin/roles/{role_id}`

请求体：

```json
{
  "role_name": "值班管理员",
  "permission_codes": ["room.read", "reservation.read", "violation.read"]
}
```

验收标准：

- 能查看角色列表。
- 能维护角色名称。
- 能通过权限树或权限勾选列表配置 `permission_codes`。
- 删除角色前给出确认提示。

### 8. 用户授权

目标：

- 给用户分配一个或多个角色。

需要调用：

- `PUT /api/v1/admin/users/{user_id}/roles`

请求体：

```json
{
  "role_ids": [301, 302]
}
```

验收标准：

- 能输入或选择用户。
- 能选择角色列表。
- 提交后用户获得对应角色。
- 用户重新登录或刷新权限后菜单和按钮发生变化。

### 9. 统计总览与系统参数

统计总览为可选增强，但建议做一个简洁首页，便于展示。

可选统计接口：

- `GET /api/v1/admin/stats/overview`
- `GET /api/v1/admin/stats/rooms`
- `GET /api/v1/admin/stats/timeslots`

系统参数接口：

- `GET /api/v1/admin/system-params`
- `PUT /api/v1/admin/system-params/{param_key}`

验收标准：

- 首页能展示预约数、签到数、违约数。
- 系统参数页能查看和修改最大预约小时数等配置。

## 四、接口统一约定

所有接口遵守 `collaboration.md`：

- 后端统一为 REST + JSON。
- 接口前缀统一为 `/api/v1`。
- 鉴权统一使用 `Authorization: Bearer <token>`。
- 时间字段统一为 `YYYY-MM-DDTHH:mm:ss+08:00`。
- 日期字段统一为 `YYYY-MM-DD`。
- 前端不能自行做最终权限判定，必须以后端权限校验为准。

统一响应格式：

```json
{
  "code": 0,
  "message": "OK",
  "data": {},
  "trace_id": "req-20260424-0001"
}
```

统一错误码：

- `4001 PARAM_INVALID`
- `4003 FORBIDDEN`
- `4041 NOT_FOUND`
- `4091 SEAT_CONFLICT`
- `4092 CHECKIN_CODE_INVALID`
- `4093 RESERVATION_TIMEOUT`

## 五、建议前端目录结构

后续创建 `study-seat-admin-auth` 后，可按如下结构组织：

```text
study-seat-admin-auth/
  src/
    api/
      request.js
      auth.js
      rooms.js
      seats.js
      reservations.js
      violations.js
      roles.js
      users.js
      stats.js
      systemParams.js
    router/
      index.js
      guards.js
    stores/
      auth.js
      permission.js
    utils/
      permission.js
      time.js
    layouts/
      AdminLayout.vue
    pages/
      Login.vue
      Dashboard.vue
      RoomManagement.vue
      SeatManagement.vue
      ReservationRecords.vue
      ViolationRecords.vue
      RoleManagement.vue
      UserAuthorization.vue
      SystemParams.vue
    components/
      PermissionGate.vue
      DataTable.vue
      FilterBar.vue
      RoomForm.vue
      SeatForm.vue
      RoleForm.vue
```

## 六、与其他成员的协作点

### 与 2 号后端核心业务负责人

需要确认：

- token 中是否包含 `user_id`、`role_codes`、`department_id`。
- 管理端资源维护接口是否已实现。
- `GET /api/v1/me/permissions` 返回的 `menus` 和 `buttons` 编码。
- 管理员代预约时 `target_user_id` 的权限校验规则。
- 停用自习室或座位时，已有预约如何处理。

### 与 3 号学生端负责人

需要确认：

- 登录 token 存储方式是否统一。
- 学生端和管理端是否共用用户身份接口。

### 与 5 号测试 / DevOps 负责人

需要提供：

- 管理端构建命令。
- 管理端环境变量说明。
- 管理端接口测试用例。
- 权限测试账号和测试角色。

### 与 6 号智能助手 / 统计负责人

需要确认：

- 统计接口字段。
- 管理端首页展示哪些统计卡片。
- 违约记录和提醒事件的展示口径。

## 七、开发阶段计划

### 阶段 1：基础骨架与权限入口

目标：

- 建立 `study-seat-admin-auth` 项目。
- 完成登录页、请求封装、token 保存。
- 完成权限上下文获取。
- 完成后台布局和动态菜单。

产出：

- 可登录的管理后台。
- 菜单能根据权限动态展示。

### 阶段 2：资源管理核心页面

目标：

- 完成自习室管理。
- 完成座位管理。
- 完成新增、编辑、停用、恢复操作。

产出：

- 管理员可以维护自习室和座位台账。

### 阶段 3：运营记录与代操作

目标：

- 完成预约记录页面。
- 完成违约记录页面。
- 完成管理员代预约和取消预约。

产出：

- 管理员可以查询记录并协助用户处理预约。

### 阶段 4：完整 RBAC

目标：

- 完成角色管理。
- 完成用户授权。
- 完成权限树或权限勾选组件。
- 完成按钮级权限控制。

产出：

- 不同管理角色只能看到自己被授权的菜单和按钮。

### 阶段 5：联调、测试与 DevCloud

目标：

- 与后端接口联调。
- 补充基本测试用例。
- 配合 5 号完成构建、部署、流水线。
- 将提交和工作项关联到华为云 DevCloud。

产出：

- 管理端可演示版本。
- 权限联调说明。
- DevCloud 构建和部署记录。

## 八、自测清单

- 登录成功后能进入管理端。
- 未登录访问页面会跳转登录页。
- 无权限菜单不显示。
- 无权限按钮不显示或禁用。
- 自习室列表能加载。
- 自习室新增、编辑、停用、恢复可用。
- 座位列表能按自习室加载。
- 座位新增、编辑、停用、恢复可用。
- 预约记录能按日期、状态、房间、用户筛选。
- 管理员代预约能正确传 `target_user_id`。
- 管理员取消预约能正确传 `admin_cancel`。
- 违约记录能按日期区间和用户筛选。
- 角色能新增、编辑、删除。
- 用户能分配角色。
- 权限变化后菜单和按钮能更新。
- 接口返回 `4003 FORBIDDEN` 时显示无权限提示。
- 接口返回非 0 `code` 时显示错误信息。

## 九、Git 与华为云提交计划

当前建议流程：

1. 本地初始化 Git 仓库。
2. 将 `story.md`、`collaboration.md`、`shuoming.md`、`plan.md` 纳入版本管理。
3. 创建个人开发分支，例如 `feature/admin-rbac-plan`。
4. 后续开发 4 号模块时继续使用功能分支，例如 `feature/admin-web`、`feature/rbac`。
5. 本地提交后推送到个人 Git 仓库。
6. 创建华为云 CodeArts Repo 后，同步添加华为云远程仓库。
7. 每次开发完成后同时推送到 GitHub 和华为云。
8. 在华为云 DevCloud 工作项中关联提交记录、构建任务和部署任务。

建议远程仓库设置：

```bash
git remote add origin <你的GitHub仓库地址>
git remote add huawei <华为云CodeArts仓库地址>
git push origin feature/admin-rbac-plan
git push huawei feature/admin-rbac-plan
```

注意：

- GitHub 可以作为个人开发仓库或备份。
- 课程检查重点在 DevCloud，因此不能只保留 GitHub。
- 最晚在开始代码开发前，应完成华为云仓库创建和首次同步。

## 十、阶段验收口径

第一阶段建议展示：

- 管理端基础页面。
- 登录与权限上下文。
- 自习室和座位管理基本功能。
- 基础 RBAC 菜单展示。

第二阶段建议展示：

- 预约记录、违约记录。
- 管理员代预约和取消预约。
- 完整角色管理和用户授权。
- 按权限展示菜单和按钮。
- 自动化构建、部署、流水线记录。

期末建议展示：

- 完整管理端演示流程。
- 不同角色登录后的菜单差异。
- 管理员维护资源、查看记录、处理预约。
- 与后端、学生端、统计模块的整体联调效果。
