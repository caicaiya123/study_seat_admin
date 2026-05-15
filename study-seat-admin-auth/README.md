# study-seat-admin-auth

自习座位预约系统 4 号模块：管理端 Web + RBAC 权限展示。

本模块是无依赖静态 Web 应用，可直接打开 `index.html` 演示，也可启动静态服务器后访问。默认使用 mock 模式，后端完成后可在登录页切换为真实接口模式。

## 已完成范围

- 管理员登录与 token 保存
- `GET /api/v1/me/permissions` 权限上下文接入
- 动态菜单与按钮级权限控制
- 自习室管理：查询、新增、编辑、停用/恢复
- 座位管理：查询、新增、编辑、停用/恢复
- 预约记录：查询、管理员代预约、管理员取消预约
- 违约记录：查询
- 角色管理：查询、新增、编辑、删除
- 用户授权：给用户分配角色
- 系统参数：查询与修改
- 统计首页：预约数、签到数、违约数、房间利用率、时段使用情况
- Mock 数据本地持久化，刷新页面后保留演示数据

## 运行方式

直接打开：

```text
study-seat-admin-auth/index.html
```

或启动本地静态服务：

```bash
python3 -m http.server 5173 --directory study-seat-admin-auth
```

然后访问：

```text
http://localhost:5173
```

## Mock 账号

| 账号 | 密码 | 权限 |
| --- | --- | --- |
| `admin` | `admin123` | 全部菜单和按钮 |
| `room_admin` | `admin123` | 资源、预约、违约管理 |
| `viewer` | `admin123` | 只读菜单，无写按钮 |

## 切换真实接口

登录页选择“真实接口”，接口基址填写后端地址，例如：

```text
http://localhost:8000/api/v1
```

真实接口需要遵守 `collaboration.md`：

- 请求头：`Authorization: Bearer <token>`
- 响应格式：`{ code, message, data, trace_id }`
- 权限上下文：`GET /api/v1/me/permissions`

登录接口当前按 4 号模块约定使用：

```text
POST /api/v1/auth/login
```

如果后端最终路径不同，只需修改 `src/app.js` 中的 `ENDPOINTS.login`。

## 后续对接重点

- 与 2 号确认真实登录接口路径和返回字段。
- 与 2 号确认 `menus`、`buttons` 编码是否与前端一致。
- 与 2 号确认可选用户列表接口 `GET /api/v1/admin/users`；如果暂不提供，页面可用手动授权模式。
- 与 2 号对接时可直接使用 `docs/backend-integration.md`。
- MySQL 对接建议见 `docs/mysql-api-contract.md`。
- 与 5 号确认构建/部署命令和环境变量。
- 推送到华为云 CodeArts Repo 后，将提交关联到 DevCloud 工作项。
