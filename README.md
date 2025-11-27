# Contentful Entry 同步工具

这是一个用于在不同 Contentful 环境之间同步 Entry 的工具，支持自动递归处理子 Entry，并智能处理同名 Entry 的引用。

## 功能特性

✅ **递归同步** - 自动处理所有引用的子 Entry，无需手动逐个同步
✅ **智能引用** - 检测目标环境中的同名 Entry，避免重复创建
✅ **两种策略** - 支持引用已存在的 Entry 或更新已存在的 Entry
✅ **实时日志** - 显示详细的同步过程，便于追踪和调试
✅ **可视化结果** - 树形结构展示同步结果，清晰展现 Entry 关系
✅ **Asset 支持** - 保留 Asset 引用（可扩展为同步 Asset）

## 工作原理

1. **初始化** - 连接源环境和目标环境的 Contentful Space
2. **获取 Entry** - 从源环境读取指定的 Entry
3. **递归处理** - 遍历所有字段，找出引用的子 Entry
4. **同名检测** - 在目标环境中查找是否存在同名 Entry
5. **创建或引用** - 根据策略决定创建新 Entry 或引用已存在的
6. **发布** - 如果源 Entry 已发布，则自动发布目标 Entry

## 安装

```bash
# 安装依赖
pnpm install

# 启动开发服务器
pnpm dev

# 构建生产版本
pnpm build
```

## 使用指南

### 1. 获取 Access Token

前往 Contentful 控制台：
- Settings → API keys → Content management tokens
- 创建一个新的 Personal Access Token
- 确保 Token 具有读写权限

### 2. 配置环境

在界面中填写：

**源环境配置：**
- Space ID：源 Space 的 ID
- Access Token：具有读权限的 Token
- Environment：源环境名称（默认 master）

**目标环境配置：**
- Space ID：目标 Space 的 ID
- Access Token：具有写权限的 Token
- Environment：目标环境名称（默认 master）

### 3. 设置同步选项

- **Entry ID**：要同步的根 Entry ID
- **同名处理策略**：
  - 引用已存在的：如果目标环境有同名 Entry，直接引用而不创建新的
  - 更新已存在的：如果目标环境有同名 Entry，用新数据更新它

### 4. 开始同步

点击"开始同步"按钮，工具会：
- 自动处理所有引用的子 Entry
- 在"实时日志"标签页显示详细进度
- 在"同步结果"标签页显示树形结构的结果

## 核心功能实现

### 递归同步

```typescript
// 自动递归处理所有引用的 Entry
const result = await service.syncEntry({
  sourceConfig,
  targetConfig,
  entryId,
  skipExisting: true
});
```

### 同名检测

工具会：
1. 提取 Entry 的第一个文本字段（通常是 name 或 title）
2. 在目标环境中查询相同类型的 Entry
3. 比较字段值，找出完全匹配的 Entry

### 引用映射

工具维护一个映射表：
- 源 Entry ID → 目标 Entry ID
- 避免重复处理同一个 Entry
- 确保引用关系正确建立

## 技术栈

- **React 19** - UI 框架
- **TypeScript** - 类型安全
- **Vite** - 构建工具
- **Contentful SDK** - API 交互
- **shadcn/ui** - UI 组件库
- **Tailwind CSS** - 样式框架

## 注意事项

⚠️ **权限要求** - Access Token 必须具有足够的权限
⚠️ **数据备份** - 建议在测试环境先验证，再用于生产
⚠️ **Rate Limit** - 大量 Entry 同步时注意 API 速率限制
⚠️ **Asset 处理** - 当前版本保留 Asset 引用，不会复制 Asset

## 扩展功能

可以进一步扩展的功能：

- 🔄 同步 Asset（图片、文件等）
- 📊 批量同步多个 Entry
- 🔍 同步前预览变更
- ⚙️ 自定义匹配规则
- 💾 保存常用配置
- 📤 导出同步报告

## 故障排除

**问题：连接失败**
- 检查 Space ID 和 Access Token 是否正确
- 确认 Token 具有足够的权限
- 检查网络连接

**问题：找不到 Entry**
- 确认 Entry ID 是否正确
- 检查 Entry 是否存在于指定的 Environment

**问题：同步失败**
- 查看实时日志获取详细错误信息
- 确认目标环境的 Content Type 与源环境一致
- 检查字段类型和验证规则

## License

MIT
