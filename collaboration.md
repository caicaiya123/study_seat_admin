统一协作约定：

- 技术栈按 [tech.md](/Users/wc/Desktop/software_pj/tech.md) 统一为 `Python + JS + MySQL`。
- 后端统一采用 `REST + JSON`，接口前缀统一为 `/api/v1`。
- 统一鉴权方式：`Authorization: Bearer <token>`。服务端从 token 中解析 `user_id`、`role_codes`、`department_id`，前端不自行做最终权限判定。
- 学生端、管理端、智能助手共用同一套查询与预约核心服务，通过 `view`、`scope`、`target_user_id` 等参数区分调用场景，但最终权限校验必须在服务端完成。
- 时间字段统一为 `YYYY-MM-DDTHH:mm:ss+08:00`，日期字段统一为 `YYYY-MM-DD`。
- 统一响应格式：

```json
{
  "code": 0,
  "message": "OK",
  "data": {},
  "trace_id": "req-20260424-0001"
}
```

- 统一错误响应示例：

```json
{
  "code": 4091,
  "message": "seat time slot conflict",
  "data": null,
  "trace_id": "req-20260424-0002"
}
```

- 关键实体字段统一命名：
  - `room_id`：自习室主键 ID
  - `seat_id`：座位主键 ID
  - `reservation_id`：预约记录主键 ID
  - `user_id`：用户主键 ID
  - `role_id`：角色主键 ID
- 常用参数统一含义：
  - `view`：调用视角。`student` 表示学生端，`admin` 表示管理端，`assistant` 表示智能助手
  - `scope`：数据范围。`self` 表示当前登录用户本人，`all` 表示管理员全量查看，`user` 表示管理员指定某个用户
  - `available_only`：是否仅返回可预约资源。`true` 时过滤掉不可用资源
  - `include_disabled`：是否包含被停用的自习室或座位。仅管理端可用
  - `has_power`：是否靠近固定插座或移动导轨插座
  - `window_side`：是否靠窗
  - `target_user_id`：管理员代学生执行预约或取消操作时，目标学生的 ID
  - `checkin_code`：教室当天动态签到码，Web 端输入该码完成签到
- 关键状态统一约定：
  - `reservation.status`：`upcoming | checked_in | cancelled | completed | violated`
  - `seat.status`：`enabled | disabled`
  - `room.status`：`enabled | disabled`
- 关键错误码统一保留：
  - `4001 PARAM_INVALID`：参数格式不正确或业务参数缺失
  - `4003 FORBIDDEN`：无权访问该接口或无权操作该资源
  - `4041 NOT_FOUND`：目标数据不存在
  - `4091 SEAT_CONFLICT`：同一座位同一时段已被预约
  - `4092 CHECKIN_CODE_INVALID`：签到码错误或已过期
  - `4093 RESERVATION_TIMEOUT`：预约已超时，不能再签到

# 2号：后端核心业务负责人

## 共享资源查询模块

### 输入输出

- 输入含义：
  - 调用方上下文：表示请求来自学生端、管理端还是智能助手。该信息主要影响默认过滤条件和返回字段，不替代权限校验
  - `date`：要查询哪一天的资源可用情况，例如 `2026-04-24`
  - `start_time`：预约开始时间，用于计算该时段哪些座位可用
  - `duration_hours`：预约时长，单位小时，用于判断某个时段是否被完全占用
  - `room_id`：指定某个自习室后，只查询该自习室内的座位
  - `has_power`：只查询带电源或不限制电源的座位
  - `window_side`：只查询靠窗或不限制靠窗的座位
  - `available_only`：学生端和助手端通常传 `true`，只看能预约的资源
  - `include_disabled`：管理端查看台账时可传 `true`，把被停用的自习室和座位一起查出来
- 输出含义：
  - 自习室列表：
    - `room_id`：自习室唯一 ID
    - `name`：自习室名称
    - `department_scope`：开放范围，例如全校开放或某院系开放
    - `open_time`：当天开放开始时间
    - `close_time`：当天关闭时间
    - `is_overnight`：是否通宵开放
    - `available_seat_count`：在给定时段下可预约的座位数量
  - 座位列表：
    - `seat_id`：座位唯一 ID
    - `seat_no`：对学生可见的座位编号
    - `room_id`：座位所属自习室 ID
    - `has_power`：该座位是否带电源
    - `window_side`：该座位是否靠窗
    - `status`：该座位是否启用
    - `available`：在给定时段下是否可预约
  - 管理端附加字段：
    - `total_seat_count`：该自习室总座位数
    - `disabled_seat_count`：被停用的座位数
    - `usage_rate`：按指定日期或时段统计的利用率

### 内部功能

- 统一处理自习室开放时间、自习室可用性、院系开放范围过滤。
- 统一计算某时段座位可预约状态，避免学生端和管理端各写一套查询逻辑。
- 支持学生端的“查可用座位”、管理端的“查资源情况”、智能助手的“查空座/找靠窗”。
- 查询层只负责读模型拼装，不在本模块内写预约、签到、违约逻辑。

### API接口约定

#### `GET /api/v1/rooms`

- 接口功能：
  - 查询指定日期和时段下可见的自习室列表
  - 给学生端返回可预约视角的数据
  - 给管理端返回资源台账和利用率视角的数据
- 参数说明：
  - `view`：必填。`student | admin | assistant`
  - `date`：选填。查询哪一天的自习室信息
  - `start_time`：选填。需要联动查询某一时段空位时传入
  - `duration_hours`：选填。与 `start_time` 配合使用
  - `available_only`：选填。`true` 时只看当前有可用座位的自习室
- 使用示例：

```bash
curl -X GET "http://localhost:8000/api/v1/rooms?view=student&date=2026-04-24&start_time=2026-04-24T19:00:00%2B08:00&duration_hours=2&available_only=true" \
  -H "Authorization: Bearer <student_token>"
```

```json
{
  "code": 0,
  "message": "OK",
  "data": [
    {
      "room_id": 101,
      "name": "图书馆三楼自习室",
      "department_scope": "school",
      "open_time": "07:00",
      "close_time": "22:00",
      "is_overnight": false,
      "available_seat_count": 18
    }
  ],
  "trace_id": "req-20260424-0101"
}
```

#### `GET /api/v1/rooms/{room_id}/seats`

- 接口功能：
  - 查询某个自习室下的座位清单
  - 支持按时段、电源、靠窗等条件筛选
- 参数说明：
  - 路径参数 `room_id`：必填。自习室 ID
  - `view`：必填。`student | admin | assistant`
  - `date`：选填。查询哪一天
  - `start_time`：选填。预约开始时间
  - `duration_hours`：选填。预约时长
  - `has_power`：选填。`true | false`
  - `window_side`：选填。`true | false`
  - `available_only`：选填。仅返回可预约座位
  - `include_disabled`：选填。管理端查看停用座位时使用
- 使用示例：

```bash
curl -X GET "http://localhost:8000/api/v1/rooms/101/seats?view=student&date=2026-04-24&start_time=2026-04-24T19:00:00%2B08:00&duration_hours=2&has_power=true&available_only=true" \
  -H "Authorization: Bearer <student_token>"
```

```json
{
  "code": 0,
  "message": "OK",
  "data": [
    {
      "seat_id": 5001,
      "seat_no": "A-01",
      "room_id": 101,
      "has_power": true,
      "window_side": true,
      "status": "enabled",
      "available": true
    }
  ],
  "trace_id": "req-20260424-0102"
}
```

#### `GET /api/v1/seats/availability`

- 接口功能：
  - 专门给座位检索和智能助手做精确可用性判断
  - 当筛选条件较多时，统一由这个接口给出最终候选座位
- 参数说明：
  - `room_id`：选填。不传表示跨自习室查座位
  - `date`：必填。目标日期
  - `start_time`：必填。预约开始时间
  - `duration_hours`：必填。预约时长
  - `has_power`：选填。是否有电源
  - `window_side`：选填。是否靠窗
- 使用示例：

```bash
curl -X GET "http://localhost:8000/api/v1/seats/availability?date=2026-04-24&start_time=2026-04-24T19:00:00%2B08:00&duration_hours=2&window_side=true" \
  -H "Authorization: Bearer <student_token>"
```

```json
{
  "code": 0,
  "message": "OK",
  "data": [
    {
      "seat_id": 5001,
      "seat_no": "A-01",
      "room_id": 101,
      "room_name": "图书馆三楼自习室",
      "has_power": true,
      "window_side": true,
      "available": true
    }
  ],
  "trace_id": "req-20260424-0103"
}
```

## 预约履约与规则引擎模块

### 输入输出

- 输入含义：
  - `seat_id`：用户想预约的座位 ID
  - `start_time`：预约起始时刻，必须落在整点
  - `duration_hours`：预约时长，单位小时，不能超过系统参数限制
  - `target_user_id`：仅管理员代预约时使用，表示帮谁预约
  - `reservation_id`：已存在预约记录的 ID，用于取消、签到、查询状态
  - `checkin_code`：签到时输入的教室动态码
  - `reason`：取消原因。主要用于留痕和审计
- 输出含义：
  - 预约结果：
    - `reservation_id`：新创建的预约记录 ID
    - `seat_id`：预约的是哪个座位
    - `room_id`：该座位所属自习室
    - `start_time`、`end_time`：预约时间范围
    - `status`：当前状态，通常为 `upcoming`
  - 签到结果：
    - `status=checked_in`
    - `checked_in_at`：签到时间
  - 超时释放结果：
    - `status=cancelled`
    - `cancel_reason=timeout`
    - 同时系统生成一条违约记录
  - 历史记录结果：
    - 除预约基本信息外，保留 `seat_no` 和 `room_name`，方便前端做再次预约

### 内部功能

- 统一实现预约规则：
  - 必须按整点小时预约
  - 单次预约不超过系统参数允许的最大时长
  - 同一座位同一时段不可重复预约
- 统一实现履约规则：
  - 到场签到
  - 预约开始后 15 分钟未签到自动取消
  - 自动释放座位并记录违约
- 学生预约与管理端代预约共用同一套领域服务，只通过 `target_user_id` 区分操作者。
- 对 6 号输出领域事件，供提醒通知模块消费。

### API接口约定

#### `POST /api/v1/reservations`

- 接口功能：
  - 创建预约
  - 学生自己预约和管理员代预约都走这个接口
- 参数说明：
  - `seat_id`：必填。目标座位 ID
  - `start_time`：必填。预约开始时间，必须是整点
  - `duration_hours`：必填。预约时长
  - `target_user_id`：选填。管理员代预约时必传，学生本人预约时不能传
- 学生预约示例：

```bash
curl -X POST "http://localhost:8000/api/v1/reservations" \
  -H "Authorization: Bearer <student_token>" \
  -H "Content-Type: application/json" \
  -d '{
    "seat_id": 5001,
    "start_time": "2026-04-24T19:00:00+08:00",
    "duration_hours": 2
  }'
```

- 管理员代预约示例：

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

- 成功响应示例：

```json
{
  "code": 0,
  "message": "OK",
  "data": {
    "reservation_id": 9001,
    "seat_id": 5001,
    "room_id": 101,
    "start_time": "2026-04-24T19:00:00+08:00",
    "end_time": "2026-04-24T21:00:00+08:00",
    "status": "upcoming"
  },
  "trace_id": "req-20260424-0201"
}
```

#### `GET /api/v1/reservations`

- 接口功能：
  - 查询当前预约或按条件查询预约记录
  - 学生端查看自己的当前预约，管理端查看全量预约记录
- 参数说明：
  - `scope`：必填。`self | all`
  - `status`：选填。可传一个或多个状态，逗号分隔
  - `date`：选填。按预约日期筛选
  - `room_id`：选填。按自习室筛选
  - `user_id`：选填。管理端按用户筛选时使用
- 使用示例：

```bash
curl -X GET "http://localhost:8000/api/v1/reservations?scope=self&status=upcoming,checked_in" \
  -H "Authorization: Bearer <student_token>"
```

#### `GET /api/v1/reservations/history`

- 接口功能：
  - 查询历史预约记录
  - 给学生端“历史预约”和“再次预约”页面提供数据
- 参数说明：
  - `scope`：必填。`self | user`
  - `user_id`：选填。管理员替指定用户查历史时传入
- 使用示例：

```bash
curl -X GET "http://localhost:8000/api/v1/reservations/history?scope=self" \
  -H "Authorization: Bearer <student_token>"
```

#### `POST /api/v1/reservations/{reservation_id}/cancel`

- 接口功能：
  - 取消一条未开始或允许取消的预约
- 参数说明：
  - 路径参数 `reservation_id`：必填。预约记录 ID
  - `reason`：必填。取消原因，例如 `user_cancel`、`admin_cancel`
- 使用示例：

```bash
curl -X POST "http://localhost:8000/api/v1/reservations/9001/cancel" \
  -H "Authorization: Bearer <student_token>" \
  -H "Content-Type: application/json" \
  -d '{
    "reason": "user_cancel"
  }'
```

#### `POST /api/v1/reservations/{reservation_id}/check-in`

- 接口功能：
  - 对已经到场的预约进行签到
- 参数说明：
  - 路径参数 `reservation_id`：必填。预约记录 ID
  - `checkin_code`：必填。当天教室屏幕展示的动态码
- 使用示例：

```bash
curl -X POST "http://localhost:8000/api/v1/reservations/9001/check-in" \
  -H "Authorization: Bearer <student_token>" \
  -H "Content-Type: application/json" \
  -d '{
    "checkin_code": "RM101-0424"
  }'
```

#### `GET /api/v1/violations`

- 接口功能：
  - 查询违约记录
  - 学生端看自己的违约情况，管理端做违约管理
- 参数说明：
  - `scope`：必填。`self | all`
  - `user_id`：选填。管理端按用户筛选
  - `date_from`、`date_to`：选填。按时间范围查询
- 使用示例：

```bash
curl -X GET "http://localhost:8000/api/v1/violations?scope=all&date_from=2026-04-01&date_to=2026-04-30" \
  -H "Authorization: Bearer <admin_token>"
```

#### 领域事件约定

- 事件功能：
  - 给 6 号通知模块和统计模块提供异步消费入口
- 事件字段含义：
  - `reservation_id`：哪条预约触发了事件
  - `user_id`：事件所属用户
  - `room_id`、`seat_id`：事件涉及的资源
  - `start_time`、`end_time`：预约时段
  - `event_type`：事件名称
- 事件示例：

```json
{
  "event_type": "reservation.cancelled.timeout",
  "reservation_id": 9001,
  "user_id": 20001,
  "room_id": 101,
  "seat_id": 5001,
  "start_time": "2026-04-24T19:00:00+08:00",
  "end_time": "2026-04-24T21:00:00+08:00"
}
```

## 资源维护模块

### 输入输出

- 输入含义：
  - 自习室登记/修改参数：
    - `name`：自习室名称
    - `department_scope`：开放范围，例如 `school` 或某个院系编码
    - `open_time`、`close_time`：开放时间
    - `is_overnight`：是否通宵
    - `status`：启用或停用
  - 座位登记/修改参数：
    - `seat_no`：学生可见座位编号
    - `room_id`：所属自习室
    - `has_power`：是否带电源
    - `window_side`：是否靠窗
    - `status`：是否启用
- 输出含义：
  - 更新后的自习室台账：供管理端展示和查询模块读取
  - 更新后的座位台账：供学生端、管理端和助手复用
  - 标准 DTO：保证前后端不用区分“新增后返回”和“查询返回”的字段结构

### 内部功能

- 统一管理自习室登记、注销、开放时间配置。
- 统一管理座位登记、注销、停用、特征标记。
- 采用逻辑注销/停用，不建议物理删除，避免破坏预约历史和统计数据。
- 所有资源变更后，查询模块读取同一份主数据。

### API接口约定

#### `POST /api/v1/admin/rooms`

- 接口功能：新增自习室
- 参数说明：
  - `name`：必填。自习室名称
  - `department_scope`：必填。开放范围
  - `open_time`、`close_time`：必填。开放时间
  - `is_overnight`：选填。默认 `false`
- 使用示例：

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

#### `PUT /api/v1/admin/rooms/{room_id}`

- 接口功能：修改自习室信息
- 参数说明：
  - 路径参数 `room_id`：必填。自习室 ID
  - 请求体支持更新：`name`、`department_scope`、`open_time`、`close_time`、`is_overnight`
- 使用示例：

```bash
curl -X PUT "http://localhost:8000/api/v1/admin/rooms/101" \
  -H "Authorization: Bearer <admin_token>" \
  -H "Content-Type: application/json" \
  -d '{
    "open_time": "08:00",
    "close_time": "23:00"
  }'
```

#### `POST /api/v1/admin/rooms/{room_id}/disable`

- 接口功能：停用或恢复自习室
- 参数说明：
  - 路径参数 `room_id`：必填
  - `status`：必填。`enabled | disabled`
- 使用示例：

```bash
curl -X POST "http://localhost:8000/api/v1/admin/rooms/101/disable" \
  -H "Authorization: Bearer <admin_token>" \
  -H "Content-Type: application/json" \
  -d '{
    "status": "disabled"
  }'
```

#### `POST /api/v1/admin/seats`

- 接口功能：新增座位
- 参数说明：
  - `seat_no`：必填。座位编号
  - `room_id`：必填。所属自习室
  - `has_power`：选填。是否带电源
  - `window_side`：选填。是否靠窗
- 使用示例：

```bash
curl -X POST "http://localhost:8000/api/v1/admin/seats" \
  -H "Authorization: Bearer <admin_token>" \
  -H "Content-Type: application/json" \
  -d '{
    "seat_no": "A-01",
    "room_id": 101,
    "has_power": true,
    "window_side": true
  }'
```

#### `PUT /api/v1/admin/seats/{seat_id}`

- 接口功能：修改座位信息
- 参数说明：
  - 路径参数 `seat_id`：必填。座位 ID
  - 请求体支持更新：`seat_no`、`has_power`、`window_side`、`status`
- 使用示例：

```bash
curl -X PUT "http://localhost:8000/api/v1/admin/seats/5001" \
  -H "Authorization: Bearer <admin_token>" \
  -H "Content-Type: application/json" \
  -d '{
    "has_power": true,
    "window_side": false
  }'
```

#### `POST /api/v1/admin/seats/{seat_id}/disable`

- 接口功能：停用或恢复座位
- 参数说明：
  - 路径参数 `seat_id`：必填
  - `status`：必填。`enabled | disabled`
- 使用示例：

```bash
curl -X POST "http://localhost:8000/api/v1/admin/seats/5001/disable" \
  -H "Authorization: Bearer <admin_token>" \
  -H "Content-Type: application/json" \
  -d '{
    "status": "disabled"
  }'
```

## RBAC与系统参数模块

### 输入输出

- 输入含义：
  - `role_name`：角色名称，例如“教务管理员”
  - `permission_codes`：角色拥有的权限编码列表
  - `user_id`：被授权用户 ID
  - `role_ids`：分配给用户的角色 ID 列表
  - `param_key`、`value`：系统参数项及其值
- 输出含义：
  - 角色列表：给管理端角色管理页面展示
  - 权限上下文：
    - `role_codes`：当前用户的角色编码
    - `permission_codes`：当前用户可操作的权限点
    - `menus`：允许显示的菜单
    - `buttons`：允许显示的按钮
  - 系统参数：
    - `max_reservation_hours`：最大预约小时数
    - `max_advance_time`：最早允许提前预约的时长，若后续需要可扩展

### 内部功能

- 维护角色、权限编码、用户角色映射。
- 为 4 号提供菜单/按钮级权限渲染所需的权限上下文。
- 为预约模块提供最大预约时长等规则配置。
- 权限判断由后端统一执行，前端仅做展示收敛。

### API接口约定

#### `GET /api/v1/admin/roles`

- 接口功能：查询角色列表
- 参数说明：无特殊查询参数，可后续扩展分页
- 使用示例：

```bash
curl -X GET "http://localhost:8000/api/v1/admin/roles" \
  -H "Authorization: Bearer <admin_token>"
```

#### `POST /api/v1/admin/roles`

- 接口功能：新增角色
- 参数说明：
  - `role_name`：必填。角色名称
  - `permission_codes`：必填。该角色拥有的权限点
- 使用示例：

```bash
curl -X POST "http://localhost:8000/api/v1/admin/roles" \
  -H "Authorization: Bearer <admin_token>" \
  -H "Content-Type: application/json" \
  -d '{
    "role_name": "值班管理员",
    "permission_codes": ["room.read", "reservation.read", "violation.read"]
  }'
```

#### `PUT /api/v1/admin/roles/{role_id}`

- 接口功能：修改角色及权限
- 参数说明：
  - 路径参数 `role_id`：必填
  - 请求体支持：`role_name`、`permission_codes`
- 使用示例：

```bash
curl -X PUT "http://localhost:8000/api/v1/admin/roles/301" \
  -H "Authorization: Bearer <admin_token>" \
  -H "Content-Type: application/json" \
  -d '{
    "permission_codes": ["room.read", "room.write", "reservation.read"]
  }'
```

#### `DELETE /api/v1/admin/roles/{role_id}`

- 接口功能：删除角色
- 参数说明：
  - 路径参数 `role_id`：必填
- 使用示例：

```bash
curl -X DELETE "http://localhost:8000/api/v1/admin/roles/301" \
  -H "Authorization: Bearer <admin_token>"
```

#### `PUT /api/v1/admin/users/{user_id}/roles`

- 接口功能：给用户分配角色
- 参数说明：
  - 路径参数 `user_id`：必填
  - `role_ids`：必填。角色 ID 数组
- 使用示例：

```bash
curl -X PUT "http://localhost:8000/api/v1/admin/users/20001/roles" \
  -H "Authorization: Bearer <admin_token>" \
  -H "Content-Type: application/json" \
  -d '{
    "role_ids": [301, 302]
  }'
```

#### `GET /api/v1/me/permissions`

- 接口功能：查询当前登录人的角色和权限上下文
- 参数说明：无
- 使用示例：

```bash
curl -X GET "http://localhost:8000/api/v1/me/permissions" \
  -H "Authorization: Bearer <admin_token>"
```

```json
{
  "code": 0,
  "message": "OK",
  "data": {
    "role_codes": ["room_admin"],
    "permission_codes": ["room.read", "room.write", "seat.write"],
    "menus": ["room-management", "seat-management"],
    "buttons": ["room-create", "room-edit", "seat-disable"]
  },
  "trace_id": "req-20260424-0401"
}
```

#### `GET /api/v1/admin/system-params`

- 接口功能：查询当前系统参数
- 参数说明：无
- 使用示例：

```bash
curl -X GET "http://localhost:8000/api/v1/admin/system-params" \
  -H "Authorization: Bearer <admin_token>"
```

#### `PUT /api/v1/admin/system-params/{param_key}`

- 接口功能：更新某个系统参数
- 参数说明：
  - 路径参数 `param_key`：必填，例如 `max_reservation_hours`
  - `value`：必填。新的参数值
- 使用示例：

```bash
curl -X PUT "http://localhost:8000/api/v1/admin/system-params/max_reservation_hours" \
  -H "Authorization: Bearer <admin_token>" \
  -H "Content-Type: application/json" \
  -d '{
    "value": 4
  }'
```

# 3号：学生端前端负责人

## 学生端资源查询与筛选模块

### 输入输出

- 输入含义：
  - 日期：学生打算哪天去自习
  - 开始时间：学生从几点开始使用座位
  - 预约时长：学生计划连续学习多久
  - 自习室：如果学生已先选中某个自习室，则只查该房间座位
  - 电源条件：是否必须带电源
  - 页面跳转来源：
    - 普通查询入口：学生手动筛选
    - 智能助手入口：由 6 号返回 `filters` 后跳转
- 输出含义：
  - 自习室列表页：显示可选自习室及可用座位数
  - 座位列表页：显示具体可预约座位
  - 已选中 `room_id`、`seat_id`：给预约流程复用，不让用户重复选择

### 内部功能

- 做一个统一筛选表单组件，供“自习室列表”和“座位列表”复用。
- 将筛选条件同步到 URL Query，便于刷新和分享演示链接。
- 对空数据、冲突、接口错误做统一状态展示。
- 接收 6 号智能助手返回的筛选条件或座位卡片，直接跳转到同一查询页，不单独做第二套展示页面。

### API接口约定

#### 查询自习室列表

- 复用接口：`GET /api/v1/rooms`
- 关键参数含义：
  - `view=student`：告诉后端按学生视角返回数据
  - `available_only=true`：只返回当前有空位的自习室
  - `date`、`start_time`、`duration_hours`：决定可用座位数的计算口径
- 前端使用示例：

```js
this.$http.get('/api/v1/rooms', {
  params: {
    view: 'student',
    date: '2026-04-24',
    start_time: '2026-04-24T19:00:00+08:00',
    duration_hours: 2,
    available_only: true
  }
})
```

#### 查询某个自习室的座位列表

- 复用接口：`GET /api/v1/rooms/{room_id}/seats`
- 关键参数含义：
  - `room_id`：当前选中的自习室
  - `has_power`：是否筛选带电源座位
  - `window_side`：是否筛选靠窗座位
- 前端使用示例：

```js
this.$http.get(`/api/v1/rooms/${roomId}/seats`, {
  params: {
    view: 'student',
    date: this.query.date,
    start_time: this.query.start_time,
    duration_hours: this.query.duration_hours,
    has_power: this.query.has_power,
    window_side: this.query.window_side,
    available_only: true
  }
})
```

#### 精确判断某个筛选组合下的可用座位

- 复用接口：`GET /api/v1/seats/availability`
- 适用场景：
  - 智能助手跳转后直接做全局查座
  - 前端想先跨房间搜座位，再让学生选择
- 前端使用示例：

```js
this.$http.get('/api/v1/seats/availability', {
  params: {
    date: '2026-04-24',
    start_time: '2026-04-24T19:00:00+08:00',
    duration_hours: 2,
    has_power: true
  }
})
```

## 学生端预约与签到流程模块

### 输入输出

- 输入含义：
  - 已选中座位：来自查询页或历史页再次预约入口
  - 预约开始时间与时长：用于创建预约
  - 签到码或扫码结果：用于签到
- 输出含义：
  - 预约确认页：给学生二次确认时间和座位
  - 预约成功反馈：展示预约编号、时间段、座位号
  - 签到结果：成功后更新状态为 `checked_in`，失败时展示原因

### 内部功能

- 用一个统一的预约表单组件承接普通预约和再次预约，避免两套表单。
- 页面上直接显示后端下发的规则提示，如最大预约时长、整点预约限制。
- 预约成功后跳转“我的预约”，签到成功后更新预约状态。
- 不在前端实现业务判定，前端只做表单校验与交互提示。

### API接口约定

#### 创建预约

- 复用接口：`POST /api/v1/reservations`
- 关键参数含义：
  - `seat_id`：用户选中哪个座位
  - `start_time`：预约何时开始
  - `duration_hours`：预约几个小时
- 前端使用示例：

```js
this.$http.post('/api/v1/reservations', {
  seat_id: this.selectedSeatId,
  start_time: this.form.start_time,
  duration_hours: this.form.duration_hours
})
```

#### 取消预约

- 复用接口：`POST /api/v1/reservations/{reservation_id}/cancel`
- 关键参数含义：
  - `reservation_id`：要取消哪条预约
  - `reason`：前端固定传 `user_cancel`
- 前端使用示例：

```js
this.$http.post(`/api/v1/reservations/${reservationId}/cancel`, {
  reason: 'user_cancel'
})
```

#### 预约签到

- 复用接口：`POST /api/v1/reservations/{reservation_id}/check-in`
- 关键参数含义：
  - `reservation_id`：当前预约记录 ID
  - `checkin_code`：学生输入的动态签到码
- 前端使用示例：

```js
this.$http.post(`/api/v1/reservations/${reservationId}/check-in`, {
  checkin_code: this.form.checkin_code
})
```

## 我的预约与历史模块

### 输入输出

- 输入含义：
  - 当前预约查看请求：看还未开始或已签到的预约
  - 历史预约查看请求：看已完成、已取消、已违约的记录
  - 再次预约动作：选定一条历史记录，把其座位与时段预填到预约页
- 输出含义：
  - 当前预约列表：供用户查看和取消
  - 历史预约列表：供用户回顾和再次预约
  - 可跳转到预约流程的历史记录项：至少携带 `seat_id`、`room_id`、`seat_no`

### 内部功能

- 当前预约和历史预约共用一套列表卡片组件，只通过状态文案区分。
- 历史记录点击“再次预约”后，不新建独立接口，直接带历史记录里的资源参数进入预约流程。
- 预留提醒状态展示位，后续可由 6 号通知模块补充前端提示。

### API接口约定

#### 查询当前预约

- 复用接口：`GET /api/v1/reservations?scope=self`
- 推荐参数：
  - `status=upcoming,checked_in`
- 前端使用示例：

```js
this.$http.get('/api/v1/reservations', {
  params: {
    scope: 'self',
    status: 'upcoming,checked_in'
  }
})
```

#### 查询历史预约

- 复用接口：`GET /api/v1/reservations/history?scope=self`
- 前端使用示例：

```js
this.$http.get('/api/v1/reservations/history', {
  params: {
    scope: 'self'
  }
})
```

#### 查询我的违约记录

- 复用接口：`GET /api/v1/violations?scope=self`
- 前端使用示例：

```js
this.$http.get('/api/v1/violations', {
  params: {
    scope: 'self'
  }
})
```

## 学生端智能助手接入模块

### 输入输出

- 输入含义：
  - 用户自然语言问题：例如“今天晚上还有空座吗”
  - 助手返回的 `filters`：结构化筛选条件，用于跳转后自动填充查询页
  - 助手返回的 `cards`：要展示的座位卡片或预约卡片
- 输出含义：
  - 聊天抽屉或聊天框：前端承载答案展示
  - 跳转动作按钮：点击后进入查询页或我的预约页

### 内部功能

- 只负责聊天框 UI、会话状态、答案渲染和跳转，不重复实现查询逻辑。
- 将“今天晚上还有空座吗”“帮我找靠窗的座位”“我今天定了哪里的座位”统一走一套消息渲染组件。
- 助手返回结果中的操作按钮统一跳转到已有查询页或我的预约页。

### API接口约定

#### 提交自然语言查询

- 复用接口：`POST /api/v1/assistant/query`
- 关键参数含义：
  - `message`：用户输入的自然语言
  - `session_id`：会话 ID，可选，用于多轮会话串联
- 响应字段含义：
  - `reply_text`：直接展示给用户的文本回答
  - `intent`：识别出的意图
  - `filters`：推荐带到查询页的筛选条件
  - `cards`：可展示的数据卡片
  - `actions`：前端渲染成按钮的跳转动作
- 前端使用示例：

```js
this.$http.post('/api/v1/assistant/query', {
  message: '今天晚上还有空座吗',
  session_id: this.sessionId
})
```

```json
{
  "code": 0,
  "message": "OK",
  "data": {
    "reply_text": "今晚 19:00-21:00 还有 18 个空座。",
    "intent": "query_available_seats",
    "filters": {
      "date": "2026-04-24",
      "start_time": "2026-04-24T19:00:00+08:00",
      "duration_hours": 2
    },
    "cards": [
      {
        "type": "seat",
        "seat_id": 5001,
        "seat_no": "A-01",
        "room_name": "图书馆三楼自习室"
      }
    ],
    "actions": [
      {
        "type": "query_rooms",
        "label": "查看空座",
        "target": "/student/seats"
      }
    ]
  },
  "trace_id": "req-20260424-0501"
}
```

# 4号：管理端前端 + RBAC负责人

## 管理端资源台账模块

### 输入输出

- 输入含义：
  - 自习室筛选条件：按名称、状态、开放范围查询
  - 座位筛选条件：按自习室、状态、电源、靠窗查询
  - 新增、编辑、注销表单：对应资源维护 API 的请求体
- 输出含义：
  - 自习室管理页：展示房间台账
  - 座位管理页：展示座位台账
  - 操作结果反馈：新增成功、修改成功、停用成功或错误提示

### 内部功能

- 自习室管理和座位管理共用一套表格筛选栏与弹窗表单框架。
- 资源列表查询复用 2 号的共享查询模块，不单独写后台专用查询逻辑。
- 新增/编辑/注销操作统一收口到资源维护 API。
- 权限不足时按钮直接隐藏或禁用，但最终仍以服务端校验为准。

### API接口约定

#### 查询自习室台账

- 复用接口：`GET /api/v1/rooms?view=admin&include_disabled=true`
- 关键参数含义：
  - `view=admin`：按管理端视角返回字段
  - `include_disabled=true`：把停用房间也查出来
- 前端使用示例：

```js
this.$http.get('/api/v1/rooms', {
  params: {
    view: 'admin',
    include_disabled: true,
    date: this.query.date
  }
})
```

#### 查询某自习室下的座位台账

- 复用接口：`GET /api/v1/rooms/{room_id}/seats?view=admin&include_disabled=true`
- 前端使用示例：

```js
this.$http.get(`/api/v1/rooms/${roomId}/seats`, {
  params: {
    view: 'admin',
    include_disabled: true,
    has_power: this.query.has_power
  }
})
```

#### 新增、编辑、停用自习室

- 复用接口：
  - `POST /api/v1/admin/rooms`
  - `PUT /api/v1/admin/rooms/{room_id}`
  - `POST /api/v1/admin/rooms/{room_id}/disable`
- 前端使用示例：

```js
this.$http.post('/api/v1/admin/rooms', {
  name: this.form.name,
  department_scope: this.form.department_scope,
  open_time: this.form.open_time,
  close_time: this.form.close_time,
  is_overnight: this.form.is_overnight
})
```

#### 新增、编辑、停用座位

- 复用接口：
  - `POST /api/v1/admin/seats`
  - `PUT /api/v1/admin/seats/{seat_id}`
  - `POST /api/v1/admin/seats/{seat_id}/disable`
- 前端使用示例：

```js
this.$http.put(`/api/v1/admin/seats/${seatId}`, {
  seat_no: this.form.seat_no,
  has_power: this.form.has_power,
  window_side: this.form.window_side
})
```

## 管理端运营记录与代操作模块

### 输入输出

- 输入含义：
  - 预约记录筛选条件：按日期、状态、自习室、用户过滤
  - 违约记录筛选条件：按日期区间、用户过滤
  - 代预约参数：与学生预约一致，但额外传 `target_user_id`
  - 取消预约参数：预约记录 ID 和取消原因
- 输出含义：
  - 预约记录表：管理端查看全量预约
  - 违约记录表：管理端查看全量违约
  - 代预约/取消反馈：供管理员确认操作结果

### 内部功能

- 预约记录、违约记录、代操作弹窗共用统一的筛选区和用户选择器。
- 管理端代预约不新开后端服务，直接复用学生预约 API，并通过 `target_user_id` 标识目标用户。
- 若接入统计卡片，直接消费 6 号统计接口，不单独做统计口径。

### API接口约定

#### 查询预约记录

- 复用接口：`GET /api/v1/reservations?scope=all`
- 关键参数含义：
  - `status`：状态筛选
  - `date`：按日期筛选
  - `room_id`：按自习室筛选
  - `user_id`：按用户筛选
- 前端使用示例：

```js
this.$http.get('/api/v1/reservations', {
  params: {
    scope: 'all',
    date: this.query.date,
    status: this.query.status,
    room_id: this.query.room_id,
    user_id: this.query.user_id
  }
})
```

#### 查询违约记录

- 复用接口：`GET /api/v1/violations?scope=all`
- 前端使用示例：

```js
this.$http.get('/api/v1/violations', {
  params: {
    scope: 'all',
    date_from: this.query.date_from,
    date_to: this.query.date_to,
    user_id: this.query.user_id
  }
})
```

#### 管理员代预约

- 复用接口：`POST /api/v1/reservations`
- 关键参数含义：
  - `target_user_id`：表示帮哪位学生预约
- 前端使用示例：

```js
this.$http.post('/api/v1/reservations', {
  seat_id: this.form.seat_id,
  start_time: this.form.start_time,
  duration_hours: this.form.duration_hours,
  target_user_id: this.form.target_user_id
})
```

#### 管理员取消预约

- 复用接口：`POST /api/v1/reservations/{reservation_id}/cancel`
- 前端使用示例：

```js
this.$http.post(`/api/v1/reservations/${reservationId}/cancel`, {
  reason: 'admin_cancel'
})
```

#### 查询统计总览

- 可选接口：
  - `GET /api/v1/admin/stats/overview`
  - `GET /api/v1/admin/stats/rooms`
- 前端使用示例：

```js
this.$http.get('/api/v1/admin/stats/overview', {
  params: {
    date: this.query.date
  }
})
```

## RBAC授权与权限展示模块

### 输入输出

- 输入含义：
  - 角色维护表单：角色名称与权限点列表
  - 用户角色分配表单：用户 ID 与角色 ID 列表
  - 当前登录人的权限上下文：登录后请求一次，用于控制菜单和按钮显示
- 输出含义：
  - 角色管理页：增删改角色
  - 用户授权页：给用户分配角色
  - 动态菜单和动态按钮：按权限自动显示

### 内部功能

- 菜单、路由、按钮统一基于 `permission_codes` 做前端侧展示控制。
- 页面初始化时先请求权限上下文，再决定可渲染页面和动作按钮。
- 角色管理与用户授权页面共用权限树展示组件。
- 不把权限判断写死在页面里，统一抽成权限指令或权限工具函数。

### API接口约定

#### 获取当前用户权限上下文

- 复用接口：`GET /api/v1/me/permissions`
- 前端使用示例：

```js
this.$http.get('/api/v1/me/permissions').then(res => {
  const { menus, buttons, permission_codes } = res.body.data
  this.menus = menus
  this.buttons = buttons
  this.permissionCodes = permission_codes
})
```

#### 角色管理接口

- 复用接口：
  - `GET /api/v1/admin/roles`
  - `POST /api/v1/admin/roles`
  - `PUT /api/v1/admin/roles/{role_id}`
  - `DELETE /api/v1/admin/roles/{role_id}`
- 参数说明：
  - `role_name`：角色名称
  - `permission_codes`：角色拥有的权限点数组
- 前端使用示例：

```js
this.$http.post('/api/v1/admin/roles', {
  role_name: this.form.role_name,
  permission_codes: this.form.permission_codes
})
```

#### 用户授权接口

- 复用接口：`PUT /api/v1/admin/users/{user_id}/roles`
- 参数说明：
  - `user_id`：被授权用户 ID
  - `role_ids`：授予该用户的角色 ID 列表
- 前端使用示例：

```js
this.$http.put(`/api/v1/admin/users/${userId}/roles`, {
  role_ids: this.form.role_ids
})
```

# 5号：测试 / DevOps / 部署负责人

## 自动化测试模块

### 输入输出

- 输入含义：
  - 2 号提供的 API 契约：接口 URL、请求体、返回体、错误码
  - 3 号和 4 号提供的主流程：学生预约、签到、管理员代预约、角色授权等
  - [story.md](/Users/wc/Desktop/software_pj/story.md) 中的业务规则：决定测试断言怎么写
- 输出含义：
  - 单元测试：测纯业务规则
  - 接口测试：测 HTTP API
  - UI 测试：测学生端或管理端主流程，可选
  - 覆盖率与测试报告：供 CI 门禁和 Review 展示

### 内部功能

- 单元测试重点覆盖：
  - 整点预约规则
  - 最大预约时长限制
  - 预约冲突校验
  - 15 分钟未签到自动取消
- 接口测试重点覆盖：
  - 预约接口
  - 签到接口
  - 历史预约查询接口
  - 权限接口
- 将测试数据构造成固定夹具，避免每次联调都手工造数据。

### API接口约定

#### 后端单元测试入口

- 命令功能：只测业务逻辑，不依赖完整前端页面
- 命令示例：

```bash
pytest tests/unit -q
```

#### 后端接口测试入口

- 命令功能：启动测试环境后，对 API 做自动化验证
- 命令示例：

```bash
pytest tests/api -q
```

#### 前端测试入口

- 命令功能：跑组件测试或页面测试
- 命令示例：

```bash
npm run test
```

#### 可选 E2E 测试入口

- 命令功能：覆盖“查座位 -> 预约 -> 签到”整条链路
- 命令示例：

```bash
npm run test:e2e
```

#### 测试数据约定

- 2 号必须提供至少以下固定数据，方便自动化脚本直接断言：
  - 1 个开放自习室
  - 1 个带电源座位
  - 1 条历史预约记录
  - 1 个可签到预约
- 报告目录约定：

```bash
reports/
```

## 容器化与环境配置模块

### 输入输出

- 输入含义：
  - Python 后端服务：核心 API 应用
  - JS 前端服务：学生端和管理端页面
  - MySQL：主业务数据库
  - 环境变量模板：约束各环境如何传配置
- 输出含义：
  - 后端 Dockerfile：用于构建 API 镜像
  - 前端 Dockerfile：用于构建 Web 镜像
  - `docker-compose.yml`：一键起完整开发环境
  - `.env.example`：告诉组员哪些变量必须配置

### 内部功能

- 用容器统一本地开发、测试环境、演示环境的运行方式。
- 保证开发组执行一次 `docker compose up` 即可启动全套服务。
- 把数据库连接、消息通道、前端接口地址统一外置到环境变量。
- 为 CI 和 DevCloud 部署提供可复用的镜像构建入口。

### API接口约定

#### 容器端口约定

- `backend:8000`：后端 API 服务
- `frontend:8080`：前端 Web 服务
- `mysql:3306`：数据库服务

#### 健康检查接口

- 接口功能：给 Docker、CI、DevCloud 部署判断服务是否正常启动
- 接口：`GET /api/v1/health`
- 使用示例：

```bash
curl -X GET "http://localhost:8000/api/v1/health"
```

```json
{
  "code": 0,
  "message": "OK",
  "data": {
    "status": "up"
  },
  "trace_id": "req-20260424-0601"
}
```

#### 环境变量说明

- `APP_ENV`：当前环境，例如 `dev | test | prod`
- `DB_HOST`：数据库主机
- `DB_PORT`：数据库端口
- `DB_NAME`：数据库名
- `DB_USER`：数据库用户名
- `DB_PASSWORD`：数据库密码
- `API_BASE_URL`：前端请求后端的基础地址

- 使用示例：

```env
APP_ENV=dev
DB_HOST=mysql
DB_PORT=3306
DB_NAME=study_booking
DB_USER=root
DB_PASSWORD=123456
API_BASE_URL=http://localhost:8000/api/v1
```

#### 本地启动示例

```bash
docker compose up --build
```

## CI/CD流水线与质量门禁模块

### 输入输出

- 输入含义：
  - 代码提交：触发流水线的起点
  - 自动化测试结果：决定是否允许继续发布
  - Docker 镜像或构建产物：发布的实际内容
- 输出含义：
  - Test 环境自动部署结果
  - Prod 环境待审批部署结果
  - 质量门禁结果，例如测试是否通过、覆盖率是否达标

### 内部功能

- 按 DevCloud 要求搭建“代码提交 -> 构建 -> 测试 -> 部署 Test -> 审批 -> 部署 Prod”流水线。
- 单元测试失败时禁止合并或发布。
- 保证代码覆盖率门槛大于 70%。
- 为 Review 准备可稳定重复执行的部署流程。

### API接口约定

#### 分支与触发约定

- `feature/*`：执行构建和测试，不自动部署
- `main`：执行构建、测试、自动部署到 Test
- `release/*`：执行构建、测试，经人工审批后部署到 Prod

#### 镜像命名约定

- 后端镜像：`study-seat-api:${GIT_SHA}`
- 前端镜像：`study-seat-web:${GIT_SHA}`

#### 流水线步骤约定

- `lint`：代码格式和静态检查
- `test`：执行单元测试和接口测试
- `build`：构建镜像或产物
- `deploy-test`：部署测试环境
- `approve-prod`：人工审批
- `deploy-prod`：部署生产环境

#### 流水线使用示例

```text
feature/reservation-page 提交代码
-> 执行 lint
-> 执行 test
-> 生成构建报告

merge 到 main
-> 执行 lint
-> 执行 test
-> 执行 build
-> 自动 deploy-test

创建 release/v1.0.0
-> 执行 lint
-> 执行 test
-> 执行 build
-> 等待 approve-prod
-> 执行 deploy-prod
```

# 6号：智能助手 / 提醒通知 / 数据统计负责人

## 智能助手查询编排模块

### 输入输出

- 输入含义：
  - 用户自然语言输入：学生在聊天框里输入的问题
  - 当前用户上下文：当前用户是谁，用于判断“我的预约”这类问题
  - 当前日期时间：用于把“今天晚上”这种自然语言转成具体时间
- 输出含义：
  - `reply_text`：给用户看的自然语言回复
  - `filters`：结构化条件，供 3 号前端跳转查询页
  - `cards`：座位卡片或预约卡片
  - `actions`：前端可渲染成按钮的动作

### 内部功能

- 先做意图识别，再做参数抽取，最后编排调用 2 号的共享查询和预约接口。
- 至少支持三类意图：
  - 查空座
  - 找靠窗座位
  - 查我的预约
- 可先用规则和关键词匹配实现，再为后续大模型接入预留适配层。
- 不重复建设资源查询逻辑，所有数据必须来自 2 号共享服务。

### API接口约定

#### `POST /api/v1/assistant/query`

- 接口功能：
  - 接收用户自然语言，返回结构化助手结果
- 参数说明：
  - `message`：必填。用户原始输入
  - `session_id`：选填。多轮会话串联 ID
- 响应字段说明：
  - `intent`：识别结果，可取：
    - `query_available_seats`
    - `query_window_seats`
    - `query_my_reservations`
  - `filters`：给查询页用的筛选条件
  - `actions.type`：可取：
    - `query_rooms`
    - `view_reservations`
- 使用示例：

```bash
curl -X POST "http://localhost:8000/api/v1/assistant/query" \
  -H "Authorization: Bearer <student_token>" \
  -H "Content-Type: application/json" \
  -d '{
    "message": "帮我找今晚靠窗的座位",
    "session_id": "chat-001"
  }'
```

```json
{
  "code": 0,
  "message": "OK",
  "data": {
    "reply_text": "今晚 19:00-21:00 靠窗座位还有 6 个。",
    "intent": "query_window_seats",
    "filters": {
      "date": "2026-04-24",
      "start_time": "2026-04-24T19:00:00+08:00",
      "duration_hours": 2,
      "window_side": true
    },
    "cards": [
      {
        "type": "seat",
        "seat_id": 5001,
        "seat_no": "A-01",
        "room_name": "图书馆三楼自习室"
      }
    ],
    "actions": [
      {
        "type": "query_rooms",
        "label": "去预约",
        "target": "/student/seats"
      }
    ]
  },
  "trace_id": "req-20260424-0701"
}
```

## 提醒通知模块

### 输入输出

- 输入含义：
  - `reservation.created`：表示新预约已创建，需要安排提醒
  - `reservation.checked_in`：表示用户已签到，需要撤销未触发提醒
  - `reservation.cancelled.manual`：表示用户或管理员手动取消，需要撤销未触发提醒
  - `reservation.cancelled.timeout`：表示超时取消，需要立即发送取消和违约提醒
  - 用户联系方式或渠道标识：例如邮箱地址、站内信 ID、模拟消息队列标识
- 输出含义：
  - 预约前 15 分钟提醒
  - 开始后 10 分钟未签到提醒
  - 超时取消后的取消/违约提醒
  - 发送日志：记录是否发送成功、发送时间、发送渠道

### 内部功能

- 在 `reservation.created` 后创建提醒任务。
- 在 `reservation.checked_in` 或手动取消后撤销未触发的提醒任务。
- 预约开始后 15 分钟自动取消由 2 号负责，本模块只消费 `reservation.cancelled.timeout` 并发送通知。
- 渠道先按课程实现难度选一个主通道，建议优先邮件或模拟消息通道。

### API接口约定

#### 事件消费约定

- 事件字段说明：
  - `reservation_id`：哪条预约触发通知
  - `user_id`：通知发送给谁
  - `room_id`、`seat_id`：提醒里需要展示的资源信息
  - `start_time`、`end_time`：提醒里需要展示的时段
- 事件示例：

```json
{
  "event_type": "reservation.created",
  "reservation_id": 9001,
  "user_id": 20001,
  "room_id": 101,
  "seat_id": 5001,
  "start_time": "2026-04-24T19:00:00+08:00",
  "end_time": "2026-04-24T21:00:00+08:00"
}
```

#### 若拆成独立服务的内部接口

- `POST /internal/notifications/schedule`
  - 功能：创建提醒任务
  - 参数：
    - `reservation_id`
    - `notify_at`
    - `template_code`
    - `payload`
- 使用示例：

```bash
curl -X POST "http://localhost:8000/internal/notifications/schedule" \
  -H "Content-Type: application/json" \
  -d '{
    "reservation_id": 9001,
    "notify_at": "2026-04-24T18:45:00+08:00",
    "template_code": "reservation_before_start",
    "payload": {
      "room_name": "图书馆三楼自习室",
      "seat_no": "A-01"
    }
  }'
```

- `POST /internal/notifications/cancel`
  - 功能：撤销尚未触发的提醒任务
  - 参数：
    - `reservation_id`
    - `reason`
- 使用示例：

```bash
curl -X POST "http://localhost:8000/internal/notifications/cancel" \
  -H "Content-Type: application/json" \
  -d '{
    "reservation_id": 9001,
    "reason": "checked_in"
  }'
```

## 统计聚合模块

### 输入输出

- 输入含义：
  - 预约记录：统计总预约量
  - 签到记录：统计履约情况
  - 违约记录：统计爽约情况
  - 自习室和座位基础数据：计算利用率的分母
- 输出含义：
  - 总览统计：
    - `reservation_count`：预约数
    - `checkin_count`：签到数
    - `violation_count`：违约数
  - 自习室利用率：
    - `room_usage_rate`：房间级利用率
    - `seat_usage_rate`：座位级利用率
  - 时段使用情况：哪个时间段最忙，供答辩展示

### 内部功能

- 按日聚合预约量、签到量、违约量、利用率等指标。
- 为 4 号管理端提供统计接口，为答辩展示提供统一口径的数据。
- 统计模块只负责读模型与聚合，不回写业务状态。

### API接口约定

#### `GET /api/v1/admin/stats/overview`

- 接口功能：返回某一天的总览统计
- 参数说明：
  - `date`：必填。统计日期
- 使用示例：

```bash
curl -X GET "http://localhost:8000/api/v1/admin/stats/overview?date=2026-04-24" \
  -H "Authorization: Bearer <admin_token>"
```

```json
{
  "code": 0,
  "message": "OK",
  "data": {
    "date": "2026-04-24",
    "reservation_count": 126,
    "checkin_count": 101,
    "violation_count": 9
  },
  "trace_id": "req-20260424-0801"
}
```

#### `GET /api/v1/admin/stats/rooms`

- 接口功能：返回各自习室利用率
- 参数说明：
  - `date`：必填。统计日期
- 使用示例：

```bash
curl -X GET "http://localhost:8000/api/v1/admin/stats/rooms?date=2026-04-24" \
  -H "Authorization: Bearer <admin_token>"
```

#### `GET /api/v1/admin/stats/timeslots`

- 接口功能：返回各时间段的使用情况
- 参数说明：
  - `date`：必填。统计日期
- 使用示例：

```bash
curl -X GET "http://localhost:8000/api/v1/admin/stats/timeslots?date=2026-04-24" \
  -H "Authorization: Bearer <admin_token>"
```

```json
{
  "code": 0,
  "message": "OK",
  "data": [
    {
      "timeslot": "19:00-20:00",
      "reservation_count": 42,
      "seat_usage_rate": 0.84
    }
  ],
  "trace_id": "req-20260424-0802"
}
```
