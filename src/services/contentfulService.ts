import { createClient } from "contentful-management";
import type { ContentfulConfig, SyncOptions, SyncResult } from "../types/contentful";

export class ContentfulSyncService {
  private sourceClient: any;
  private targetClient: any;
  private processedEntries: Map<string, string> = new Map(); // 源ID -> 目标ID
  private targetEntriesCache: Map<string, any[]> = new Map(); // contentType -> Entry列表缓存
  private onProgress?: (log: string) => void;
  private uniqueFields = ["url", "slug", "path", "permalink", "uri"]; // 唯一字段列表
  private nameFields = ["name", "title", "label", "displayName", "internalName"]; // 名称字段列表

  constructor(onProgress?: (log: string) => void) {
    this.onProgress = onProgress;
  }

  /**
   * 初始化客户端
   */
  async initialize(sourceConfig: ContentfulConfig, targetConfig: ContentfulConfig) {
    this.log("🔧 正在初始化 Contentful 客户端...");
    this.log("源环境配置", {
      spaceId: sourceConfig.spaceId,
      environment: sourceConfig.environment,
      hasToken: !!sourceConfig.accessToken,
    });
    this.log("目标环境配置", {
      spaceId: targetConfig.spaceId,
      environment: targetConfig.environment,
      hasToken: !!targetConfig.accessToken,
    });

    this.sourceClient = createClient({
      accessToken: sourceConfig.accessToken,
    });

    this.targetClient = createClient({
      accessToken: targetConfig.accessToken,
    });

    this.log("✓ 客户端初始化完成");
  }

  /**
   * 同步单个 Entry 及其所有子 Entry
   */
  async syncEntry(options: SyncOptions): Promise<SyncResult> {
    const { sourceConfig, targetConfig, entryId, skipExisting = true } = options;

    await this.initialize(sourceConfig, targetConfig);
    this.processedEntries.clear();
    this.targetEntriesCache.clear();

    this.log("\n" + "=".repeat(60));
    this.log(`🚀 开始同步 Entry: ${entryId}`);
    this.log("同步配置", {
      entryId,
      skipExisting: skipExisting ? "引用已存在的" : "更新已存在的",
    });

    try {
      const sourceSpace = await this.sourceClient.getSpace(sourceConfig.spaceId);
      const sourceEnv = await sourceSpace.getEnvironment(sourceConfig.environment);
      const targetSpace = await this.targetClient.getSpace(targetConfig.spaceId);
      const targetEnv = await targetSpace.getEnvironment(targetConfig.environment);

      // 获取源 Entry
      const sourceEntry = await sourceEnv.getEntry(entryId);

      // 递归同步
      const result = await this.syncEntryRecursive(sourceEntry, sourceEnv, targetEnv, skipExisting);

      this.log("\n" + "=".repeat(60));
      this.log("🎉 同步完成！", {
        totalProcessed: this.processedEntries.size,
        cachedContentTypes: this.targetEntriesCache.size,
        rootEntryId: result.entryId,
        success: result.success,
      });
      this.log("=".repeat(60) + "\n");
      return result;
    } catch (error: any) {
      this.log(`同步失败: ${error.message}`);
      return {
        success: false,
        entryId,
        entryName: undefined,
        action: "skipped",
        message: error.message,
      };
    }
  }

  /**
   * 递归同步 Entry
   */
  private async syncEntryRecursive(
    sourceEntry: any,
    sourceEnv: any,
    targetEnv: any,
    skipExisting: boolean
  ): Promise<SyncResult> {
    const sourceId = sourceEntry.sys.id;
    const contentType = sourceEntry.sys.contentType.sys.id;
    const entryName = this.getEntryName(sourceEntry);

    // 如果已经处理过，直接返回引用
    if (this.processedEntries.has(sourceId)) {
      this.log(`✓ Entry ${sourceId} ${entryName ? `"${entryName}"` : ""} 已处理，使用现有引用`);
      return {
        success: true,
        entryId: this.processedEntries.get(sourceId)!,
        entryName,
        action: "referenced",
        message: "已引用",
      };
    }

    this.log(`\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
    this.log(`📝 处理 Entry: ${sourceId}${entryName ? ` "${entryName}"` : ""}`);
    this.log(`   类型: ${contentType}`, {
      id: sourceId,
      name: entryName || "(无名称)",
      contentType,
      published: !!sourceEntry.sys.publishedVersion,
      fieldCount: Object.keys(sourceEntry.fields || {}).length,
      mode: skipExisting ? "引用模式" : "更新模式",
    });

    // 如果是引用模式，先快速检查是否存在同名 Entry，可以跳过子级处理
    if (skipExisting) {
      const existingEntry = await this.findExistingEntryQuick(targetEnv, contentType, sourceEntry.fields);

      if (existingEntry) {
        // 找到同名 Entry，直接引用，不处理子级（性能优化）
        this.log(`🔗 找到同名 Entry，跳过子级处理`, {
          name: entryName || "(无名称)",
          sourceId,
          targetId: existingEntry.sys.id,
          action: "引用已存在的",
          optimization: "跳过子级同步",
        });
        this.processedEntries.set(sourceId, existingEntry.sys.id);
        return {
          success: true,
          entryId: existingEntry.sys.id,
          entryName,
          action: "referenced",
          message: "已引用(跳过子级)",
          children: [],
        };
      }
    }

    // 处理所有引用的子 Entry（引用模式和更新模式都需要处理）
    const childResults: SyncResult[] = [];
    const updatedFields = await this.processFields(
      sourceEntry.fields,
      sourceEnv,
      targetEnv,
      skipExisting,
      childResults
    );

    // 检查目标环境是否已存在同名 Entry
    const existingEntry = await this.findExistingEntry(targetEnv, contentType, updatedFields);

    let targetEntry: any;
    let action: "created" | "updated" | "referenced" | "skipped";

    if (existingEntry) {
      if (skipExisting) {
        // 引用模式：找到同名 Entry，使用引用
        this.log(`🔗 找到同名 Entry，使用引用`, {
          name: entryName || "(无名称)",
          sourceId,
          targetId: existingEntry.sys.id,
          action: "引用已存在的",
        });
        this.processedEntries.set(sourceId, existingEntry.sys.id);
        return {
          success: true,
          entryId: existingEntry.sys.id,
          entryName,
          action: "referenced",
          message: "已引用",
          children: childResults,
        };
      } else {
        // 更新模式：找到同名 Entry，检查是否需要更新
        const fieldsChanged = this.compareFields(existingEntry.fields, updatedFields);

        if (!fieldsChanged) {
          // 字段完全相同，跳过更新
          this.log(`⏭️ Entry 字段完全相同，跳过更新`, {
            name: entryName || "(无名称)",
            sourceId,
            targetId: existingEntry.sys.id,
            action: "跳过（无变更）",
          });
          this.processedEntries.set(sourceId, existingEntry.sys.id);
          return {
            success: true,
            entryId: existingEntry.sys.id,
            entryName,
            action: "skipped",
            message: "无需更新",
            children: childResults,
          };
        }

        // 字段有变化，执行更新
        this.log(`🔄 更新已存在的 Entry`, {
          name: entryName || "(无名称)",
          sourceId,
          targetId: existingEntry.sys.id,
          action: "更新所有字段",
        });
        existingEntry.fields = updatedFields;
        targetEntry = await existingEntry.update();
        action = "updated";
      }
    } else {
      // 不存在同名 Entry，创建新 Entry（两种模式都一样）
      this.log(`✨ 创建新 Entry`, {
        name: entryName || "(无名称)",
        sourceId,
        contentType,
        action: "新建",
        reason: "目标环境不存在同名Entry",
      });
      targetEntry = await targetEnv.createEntry(contentType, {
        fields: updatedFields,
      });
      action = "created";
    }

    // 记录映射关系
    this.processedEntries.set(sourceId, targetEntry.sys.id);

    // 发布 Entry（如果源 Entry 已发布）
    if (sourceEntry.sys.publishedVersion) {
      this.log(`🚀 发布 Entry`, {
        id: targetEntry.sys.id,
        version: targetEntry.sys.version,
      });
      await targetEntry.publish();
    }

    this.log(`✅ Entry ${action === "created" ? "创建" : "更新"}成功`, {
      name: entryName || "(无名称)",
      sourceId,
      targetId: targetEntry.sys.id,
      action,
      childrenCount: childResults.length,
    });

    return {
      success: true,
      entryId: targetEntry.sys.id,
      entryName,
      action,
      message: action === "created" ? "已创建" : "已更新",
      children: childResults,
    };
  }

  /**
   * 处理字段，递归同步引用的 Entry
   */
  private async processFields(
    fields: any,
    sourceEnv: any,
    targetEnv: any,
    skipExisting: boolean,
    childResults: SyncResult[]
  ): Promise<any> {
    const processedFields: any = {};

    for (const [fieldName, locales] of Object.entries(fields)) {
      processedFields[fieldName] = {};

      for (const [locale, value] of Object.entries(locales as any)) {
        processedFields[fieldName][locale] = await this.processFieldValue(
          value,
          sourceEnv,
          targetEnv,
          skipExisting,
          childResults
        );
      }
    }

    return processedFields;
  }

  /**
   * 处理单个字段值
   */
  private async processFieldValue(
    value: any,
    sourceEnv: any,
    targetEnv: any,
    skipExisting: boolean,
    childResults: SyncResult[]
  ): Promise<any> {
    // 处理数组
    if (Array.isArray(value)) {
      const results = [];
      for (const item of value) {
        results.push(await this.processFieldValue(item, sourceEnv, targetEnv, skipExisting, childResults));
      }
      return results;
    }

    // 处理 Entry 引用
    if (value?.sys?.type === "Link" && value.sys.linkType === "Entry") {
      const linkedEntryId = value.sys.id;

      // 检查是否已处理过
      if (this.processedEntries.has(linkedEntryId)) {
        return {
          sys: {
            type: "Link",
            linkType: "Entry",
            id: this.processedEntries.get(linkedEntryId),
          },
        };
      }

      // 递归同步链接的 Entry
      try {
        const linkedEntry = await sourceEnv.getEntry(linkedEntryId);
        const result = await this.syncEntryRecursive(linkedEntry, sourceEnv, targetEnv, skipExisting);
        childResults.push(result);

        return {
          sys: {
            type: "Link",
            linkType: "Entry",
            id: result.entryId,
          },
        };
      } catch (error: any) {
        this.log(`⚠️ 警告: 无法同步链接的 Entry`, {
          linkedEntryId,
          error: error.message,
          action: "保持原引用",
        });
        return value; // 保持原引用
      }
    }

    // 处理 Asset 引用（保持不变）
    if (value?.sys?.type === "Link" && value.sys.linkType === "Asset") {
      // 可以选择也同步 Asset，这里简化处理，保持原引用
      return value;
    }

    // 其他值直接返回
    return value;
  }

  /**
   * 批量获取目标环境指定类型的所有 Entry（支持分页）
   */
  private async fetchAllEntriesByContentType(targetEnv: any, contentType: string): Promise<any[]> {
    // 检查缓存
    if (this.targetEntriesCache.has(contentType)) {
      return this.targetEntriesCache.get(contentType)!;
    }

    this.log(`📦 预加载 Content Type "${contentType}" 的所有 Entry...`);

    try {
      const allEntries: any[] = [];
      let skip = 0;
      const limit = 1000; // Contentful API 单次请求最大限制
      let hasMore = true;

      while (hasMore) {
        const response = await targetEnv.getEntries({
          content_type: contentType,
          limit,
          skip,
        });

        allEntries.push(...response.items);

        this.log(`   已加载 ${allEntries.length} / ${response.total} 条`, {
          contentType,
          currentBatch: response.items.length,
          total: response.total,
        });

        // 判断是否还有更多数据
        if (skip + limit >= response.total) {
          hasMore = false;
        } else {
          skip += limit;
        }
      }

      // 缓存结果
      this.targetEntriesCache.set(contentType, allEntries);

      this.log(`✅ 预加载完成，共 ${allEntries.length} 条 Entry`);
      return allEntries;
    } catch (error) {
      this.log(`⚠️ 预加载 Entry 时出错`, {
        contentType,
        error: String(error),
      });
      return [];
    }
  }

  /**
   * 快速查找已存在的同名 Entry（在处理字段之前调用，用于优化性能）
   * 优先使用唯一字段（URL、slug等）匹配，避免因名称修改导致创建重复Entry
   */
  private async findExistingEntryQuick(targetEnv: any, contentType: string, fields: any): Promise<any | null> {
    try {
      // 使用批量预加载的 Entry 列表
      const entries = await this.fetchAllEntriesByContentType(targetEnv, contentType);

      if (entries.length === 0) {
        return null;
      }

      // 优先检查唯一字段（URL、slug 等）- 这些字段最可靠
      for (const fieldName of this.uniqueFields) {
        if (fields[fieldName]) {
          const matchValue = this.getFieldValue(fields[fieldName]);
          if (matchValue) {
            for (const entry of entries) {
              const entryValue = this.getFieldValue(entry.fields[fieldName]);
              if (entryValue && entryValue === matchValue) {
                this.log(`🔍 通过唯一字段 "${fieldName}" 匹配`, {
                  field: fieldName,
                  value: matchValue,
                  targetId: entry.sys.id,
                  priority: "高（唯一字段）",
                });
                return entry;
              }
            }
          }
        }
      }

      // 如果唯一字段没有匹配，再检查名称字段
      for (const fieldName of this.nameFields) {
        if (fields[fieldName]) {
          const matchValue = this.getFieldValue(fields[fieldName]);
          if (matchValue) {
            for (const entry of entries) {
              const entryValue = this.getFieldValue(entry.fields[fieldName]);
              if (entryValue && entryValue === matchValue) {
                this.log(`🔍 通过名称字段 "${fieldName}" 匹配`, {
                  field: fieldName,
                  value: matchValue,
                  targetId: entry.sys.id,
                  priority: "中（名称字段）",
                });
                return entry;
              }
            }
          }
        }
      }

      this.log(`   未找到匹配的 Entry，将创建新的`);
      return null;
    } catch (error) {
      this.log(`⚠️ 查找 Entry 时出错`, { error: String(error) });
      return null;
    }
  }

  /**
   * 查找已存在的同名 Entry
   * 优先使用唯一字段（URL、slug等）匹配，避免因名称修改导致创建重复Entry
   */
  private async findExistingEntry(targetEnv: any, contentType: string, fields: any): Promise<any | null> {
    try {
      // 使用批量预加载的 Entry 列表
      const entries = await this.fetchAllEntriesByContentType(targetEnv, contentType);

      if (entries.length === 0) {
        return null;
      }

      // 优先检查唯一字段（URL、slug 等）- 这些字段最可靠
      for (const fieldName of this.uniqueFields) {
        if (fields[fieldName]) {
          const matchValue = this.getFieldValue(fields[fieldName]);
          if (matchValue) {
            for (const entry of entries) {
              const entryValue = this.getFieldValue(entry.fields[fieldName]);
              if (entryValue && entryValue === matchValue) {
                this.log(`🔍 通过唯一字段 "${fieldName}" 匹配`, {
                  field: fieldName,
                  value: matchValue,
                  targetId: entry.sys.id,
                  priority: "高（唯一字段）",
                });
                return entry;
              }
            }
          }
        }
      }

      // 如果唯一字段没有匹配，再检查名称字段
      for (const fieldName of this.nameFields) {
        if (fields[fieldName]) {
          const matchValue = this.getFieldValue(fields[fieldName]);
          if (matchValue) {
            for (const entry of entries) {
              const entryValue = this.getFieldValue(entry.fields[fieldName]);
              if (entryValue && entryValue === matchValue) {
                this.log(`🔍 通过名称字段 "${fieldName}" 匹配`, {
                  field: fieldName,
                  value: matchValue,
                  targetId: entry.sys.id,
                  priority: "中（名称字段）",
                });
                return entry;
              }
            }
          }
        }
      }

      this.log(`   未找到匹配的 Entry，将创建新的`);
      return null;
    } catch (error) {
      this.log(`⚠️ 查找 Entry 时出错`, { error: String(error) });
      return null;
    }
  }

  /**
   * 获取 Entry 的名称（从常见的名称字段中提取）
   */
  private getEntryName(entry: any): string {
    const fields = entry.fields || {};
    const nameFields = ["name", "title", "label", "displayName", "internalName"];

    // 按优先级查找名称字段
    for (const fieldName of nameFields) {
      if (fields[fieldName]) {
        const locales = fields[fieldName];
        // 获取第一个可用的 locale 值
        for (const value of Object.values(locales)) {
          if (typeof value === "string" && value.trim().length > 0) {
            return value.trim();
          }
        }
      }
    }

    // 如果没有找到常见名称字段，返回空字符串
    return "";
  }

  /**
   * 深度对比两个 Entry 的字段是否完全相同
   * @returns true 表示有变化，false 表示完全相同
   */
  private compareFields(fields1: any, fields2: any): boolean {
    try {
      // 转换为 JSON 字符串进行深度对比
      const json1 = JSON.stringify(this.sortObject(fields1));
      const json2 = JSON.stringify(this.sortObject(fields2));

      return json1 !== json2;
    } catch {
      // 如果对比出错，保守起见返回 true（有变化），执行更新
      return true;
    }
  }

  /**
   * 递归排序对象的键，以便进行准确的 JSON 对比
   */
  private sortObject(obj: any): any {
    if (obj === null || obj === undefined) {
      return obj;
    }

    if (Array.isArray(obj)) {
      return obj.map((item) => this.sortObject(item));
    }

    if (typeof obj === "object") {
      const sorted: any = {};
      Object.keys(obj)
        .sort()
        .forEach((key) => {
          sorted[key] = this.sortObject(obj[key]);
        });
      return sorted;
    }

    return obj;
  }

  /**
   * 获取字段的第一个可用值（处理多语言）
   */
  private getFieldValue(fieldLocales: any): string | null {
    if (!fieldLocales) {
      return null;
    }

    // 遍历所有 locale，返回第一个有效的字符串值
    for (const value of Object.values(fieldLocales)) {
      if (typeof value === "string" && value.trim().length > 0) {
        return value.trim();
      }
    }

    return null;
  }

  /**
   * 记录日志
   */
  private log(message: string, data?: any) {
    const timestamp = new Date().toLocaleTimeString();
    let logMessage = `[${timestamp}] ${message}`;

    // 如果有数据对象，格式化为可读的 JSON
    if (data !== undefined) {
      try {
        const jsonStr = JSON.stringify(data, null, 2);
        logMessage += `\n${jsonStr}`;
      } catch {
        logMessage += ` [数据序列化失败]`;
      }
    }

    console.log(logMessage);
    if (this.onProgress) {
      this.onProgress(logMessage);
    }
  }
}
