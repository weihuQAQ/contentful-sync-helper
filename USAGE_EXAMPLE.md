# 使用示例

## 场景 1：将生产环境的 Entry 同步到测试环境

假设你有一个生产环境的博客文章 Entry，它引用了作者、分类、标签等多个子 Entry，你想将整个文章及其所有关联数据同步到测试环境。

### 配置信息

**源环境（生产）：**
- Space ID: `abc123xyz`
- Access Token: `CFPAT-source-token-here`
- Environment: `master`

**目标环境（测试）：**
- Space ID: `test456def`
- Access Token: `CFPAT-target-token-here`
- Environment: `staging`

**要同步的 Entry：**
- Entry ID: `6dbjWqNd9SqccegcqYq224` （博客文章）

### 操作步骤

1. 在界面中填写源环境和目标环境的配置
2. 输入要同步的 Entry ID
3. 选择"引用已存在的"策略
4. 点击"开始同步"

### 同步过程

```
[14:23:15] 正在初始化 Contentful 客户端...
[14:23:16] 客户端初始化完成
[14:23:16] 开始同步 Entry: 6dbjWqNd9SqccegcqYq224
[14:23:17] 处理 Entry: 6dbjWqNd9SqccegcqYq224 (类型: blogPost)
[14:23:17] 处理 Entry: 5KsDBWseXY6QegucYUuyua (类型: person)
[14:23:18] 找到同名 Entry 5KsDBWseXY6QegucYUuyua，跳过创建
[14:23:18] 处理 Entry: 7qVBlCjvHoKnUE4q6MKqxN (类型: category)
[14:23:19] 创建新 Entry (类型: category)
[14:23:20] 发布 Entry 7qVBlCjvHoKnUE4q6MKqxN
[14:23:20] 创建新 Entry (类型: blogPost)
[14:23:21] 发布 Entry 6dbjWqNd9SqccegcqYq224
[14:23:21] 同步完成！
```

### 同步结果树

```
✓ [已创建] 6dbjWqNd9SqccegcqYq224 Entry 创建成功
  ├─ 🔗 [已引用] 5KsDBWseXY6QegucYUuyua 使用已存在的同名 Entry
  ├─ ✓ [已创建] 7qVBlCjvHoKnUE4q6MKqxN Entry 创建成功
  └─ ✓ [已创建] 3KuoCdE1hGsUygSCmqwaqo Entry 创建成功
```

## 场景 2：更新已存在的 Entry

如果你想更新目标环境中已存在的 Entry，而不是引用它们：

### 配置变化

- 选择"更新已存在的"策略

### 同步过程

```
[14:25:10] 正在初始化 Contentful 客户端...
[14:25:11] 客户端初始化完成
[14:25:11] 开始同步 Entry: 6dbjWqNd9SqccegcqYq224
[14:25:12] 处理 Entry: 6dbjWqNd9SqccegcqYq224 (类型: blogPost)
[14:25:12] 处理 Entry: 5KsDBWseXY6QegucYUuyua (类型: person)
[14:25:13] 更新已存在的 Entry 5KsDBWseXY6QegucYUuyua
[14:25:14] 发布 Entry 5KsDBWseXY6QegucYUuyua
[14:25:14] 更新已存在的 Entry 6dbjWqNd9SqccegcqYq224
[14:25:15] 发布 Entry 6dbjWqNd9SqccegcqYq224
[14:25:15] 同步完成！
```

## 场景 3：处理复杂的嵌套引用

假设你有一个产品 Entry，它引用了：
- 产品分类（Category）
- 产品变体（Variant）数组
  - 每个变体引用了颜色（Color）
  - 每个变体引用了尺寸（Size）
- 产品图片（Asset）

### Entry 结构

```
Product (productId123)
├─ Category (cat456)
├─ Variants (Array)
│  ├─ Variant 1 (var789)
│  │  ├─ Color (color001)
│  │  └─ Size (size001)
│  └─ Variant 2 (var790)
│     ├─ Color (color002)
│     └─ Size (size002)
└─ Images (Assets)
```

### 同步结果

工具会自动：
1. 先同步所有最底层的引用（Color、Size）
2. 然后同步 Variant
3. 再同步 Category
4. 最后创建 Product Entry
5. 保持所有引用关系正确

### 实际日志

```
[14:30:01] 处理 Entry: productId123 (类型: product)
[14:30:02] 处理 Entry: cat456 (类型: category)
[14:30:03] 找到同名 Entry cat456，跳过创建
[14:30:03] 处理 Entry: var789 (类型: variant)
[14:30:04] 处理 Entry: color001 (类型: color)
[14:30:05] 创建新 Entry (类型: color)
[14:30:06] 处理 Entry: size001 (类型: size)
[14:30:07] 创建新 Entry (类型: size)
[14:30:08] 创建新 Entry (类型: variant)
[14:30:09] 处理 Entry: var790 (类型: variant)
[14:30:10] 处理 Entry: color002 (类型: color)
[14:30:11] 创建新 Entry (类型: color)
[14:30:12] 处理 Entry: size002 (类型: size)
[14:30:13] Entry size002 已处理，使用现有引用
[14:30:13] 创建新 Entry (类型: variant)
[14:30:14] 创建新 Entry (类型: product)
[14:30:15] 同步完成！
```

## 最佳实践

### 1. 先在测试环境验证

```
源环境: 生产 Space
目标环境: 测试 Space (staging)
策略: 引用已存在的
```

这样可以安全地验证同步逻辑，不会影响生产数据。

### 2. 批量同步前准备

- 确保目标环境的 Content Type 定义与源环境一致
- 检查必填字段和验证规则
- 准备好所有必要的 Access Token

### 3. 处理大量 Entry

如果需要同步大量 Entry，建议：
- 分批次进行
- 注意 Contentful API 的速率限制
- 定期检查日志，确保没有错误

### 4. 同名检测策略

**引用已存在的（推荐）：**
- 适合：从生产同步到测试，避免重复数据
- 优点：快速、不会创建重复
- 缺点：不会更新已存在的数据

**更新已存在的：**
- 适合：需要覆盖目标环境的数据
- 优点：保持数据最新
- 缺点：会覆盖目标环境的修改

## 常见错误处理

### 错误 1：Authentication failed

```
[错误] Authentication failed: The access token is invalid
```

**解决方案：**
- 检查 Access Token 是否正确
- 确认 Token 没有过期
- 验证 Token 的权限范围

### 错误 2：Content Type not found

```
[错误] Unknown Content Type 'blogPost'
```

**解决方案：**
- 在目标环境中创建相应的 Content Type
- 确保字段定义与源环境一致

### 错误 3：Validation failed

```
[错误] Validation failed: 'title' is required
```

**解决方案：**
- 检查源 Entry 是否包含所有必填字段
- 验证字段值符合目标环境的验证规则

## 高级用法

### 使用代码调用

```typescript
import { ContentfulSyncService } from './services/contentfulService';

const service = new ContentfulSyncService((log) => {
  console.log(log);
});

const result = await service.syncEntry({
  sourceConfig: {
    spaceId: 'source-space-id',
    accessToken: 'source-token',
    environment: 'master'
  },
  targetConfig: {
    spaceId: 'target-space-id',
    accessToken: 'target-token',
    environment: 'staging'
  },
  entryId: 'entry-to-sync',
  skipExisting: true
});

console.log('Sync result:', result);
```

### 自定义日志处理

```typescript
const logs: string[] = [];

const service = new ContentfulSyncService((log) => {
  logs.push(log);
  // 发送到日志服务
  sendToLogService(log);
});
```

## 总结

这个工具让 Contentful Entry 的跨环境同步变得简单高效：
- ✅ 自动处理复杂的引用关系
- ✅ 智能避免重复创建
- ✅ 详细的日志和结果展示
- ✅ 灵活的同名处理策略

开始使用吧！🚀

