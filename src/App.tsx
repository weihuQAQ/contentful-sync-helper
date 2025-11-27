import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./components/ui/card";
import { Input } from "./components/ui/input";
import { Label } from "./components/ui/label";
import { Button } from "./components/ui/button";
import { Alert, AlertDescription } from "./components/ui/alert";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./components/ui/tabs";
import { ScrollArea } from "./components/ui/scroll-area";
import { Badge } from "./components/ui/badge";
import { ContentfulSyncService } from "./services/contentfulService";
import type { ContentfulConfig, SyncResult } from "./types/contentful";
import { CheckCircle2, RefreshCw, Link2, AlertCircle } from "lucide-react";

function App() {
  // 从环境变量读取配置
  const [sourceConfig, setSourceConfig] = useState<ContentfulConfig>({
    spaceId: import.meta.env.VITE_SOURCE_SPACE_ID || "",
    accessToken: import.meta.env.VITE_SOURCE_ACCESS_TOKEN || "",
    environment: import.meta.env.VITE_SOURCE_ENVIRONMENT || "master",
  });

  const [targetConfig, setTargetConfig] = useState<ContentfulConfig>({
    spaceId: import.meta.env.VITE_TARGET_SPACE_ID || "",
    accessToken: import.meta.env.VITE_TARGET_ACCESS_TOKEN || "",
    environment: import.meta.env.VITE_TARGET_ENVIRONMENT || "master",
  });

  const [entryId, setEntryId] = useState(import.meta.env.VITE_DEFAULT_ENTRY_ID || "");
  const [skipExisting, setSkipExisting] = useState(true);
  const [loading, setLoading] = useState(false);
  const [logs, setLogs] = useState<string[]>([]);
  const [result, setResult] = useState<SyncResult | null>(null);

  const handleSync = async () => {
    if (
      !sourceConfig.spaceId ||
      !sourceConfig.accessToken ||
      !targetConfig.spaceId ||
      !targetConfig.accessToken ||
      !entryId
    ) {
      alert("请填写所有必填字段");
      return;
    }

    setLoading(true);
    setLogs([]);
    setResult(null);

    const service = new ContentfulSyncService((log) => {
      setLogs((prev) => [...prev, log]);
    });

    try {
      const syncResult = await service.syncEntry({
        sourceConfig,
        targetConfig,
        entryId,
        skipExisting,
      });
      setResult(syncResult);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setLogs((prev) => [...prev, `错误: ${message}`]);
    } finally {
      setLoading(false);
    }
  };

  const renderSyncResult = (result: SyncResult, depth = 0): React.ReactElement => {
    const indent = depth * 20;
    const ActionIcon = {
      created: CheckCircle2,
      updated: RefreshCw,
      referenced: Link2,
      skipped: AlertCircle,
    }[result.action];

    const actionColor = {
      created: "text-green-600",
      updated: "text-blue-600",
      referenced: "text-purple-600",
      skipped: "text-yellow-600",
    }[result.action];

    const actionLabel = {
      created: "已创建",
      updated: "已更新",
      referenced: "已引用",
      skipped: result.message === "无需更新" ? "未变更" : "已跳过",
    }[result.action];

    return (
      <div key={result.entryId} style={{ marginLeft: indent }}>
        <div className="flex items-center gap-2 py-2">
          <ActionIcon className={`w-4 h-4 ${actionColor}`} />
          <Badge variant={result.success ? "default" : "destructive"}>{actionLabel}</Badge>
          {result.entryName && <span className="text-sm font-semibold text-foreground">{result.entryName}</span>}
          <span className="text-sm font-mono text-muted-foreground">{result.entryId}</span>
          <span className="text-xs text-muted-foreground">{result.message}</span>
        </div>
        {result.children && result.children.length > 0 && (
          <div className="border-l-2 border-muted ml-2">
            {result.children.map((child) => renderSyncResult(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 p-8">
      <div className="max-w-7xl mx-auto">
        <div className="text-center mb-8">
          <h1 className="text-4xl font-bold text-slate-900 mb-2">Contentful Entry 同步工具</h1>
          <p className="text-slate-600">自动递归处理子集 Entry，同名 Entry 采取引用方式处理</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
          {/* 源环境配置 */}
          <Card>
            <CardHeader>
              <CardTitle>源环境配置</CardTitle>
              <CardDescription>从此环境读取 Entry</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="source-space">Space ID *</Label>
                <Input
                  id="source-space"
                  placeholder="xxx..."
                  value={sourceConfig.spaceId}
                  onChange={(e) => setSourceConfig({ ...sourceConfig, spaceId: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="source-token">Access Token *</Label>
                <Input
                  id="source-token"
                  type="password"
                  placeholder="CFPAT-xxx..."
                  value={sourceConfig.accessToken}
                  onChange={(e) => setSourceConfig({ ...sourceConfig, accessToken: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="source-env">Environment</Label>
                <Input
                  id="source-env"
                  placeholder="master"
                  value={sourceConfig.environment}
                  onChange={(e) => setSourceConfig({ ...sourceConfig, environment: e.target.value })}
                />
              </div>
            </CardContent>
          </Card>

          {/* 目标环境配置 */}
          <Card>
            <CardHeader>
              <CardTitle>目标环境配置</CardTitle>
              <CardDescription>将 Entry 同步到此环境</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="target-space">Space ID *</Label>
                <Input
                  id="target-space"
                  placeholder="xxx..."
                  value={targetConfig.spaceId}
                  onChange={(e) => setTargetConfig({ ...targetConfig, spaceId: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="target-token">Access Token *</Label>
                <Input
                  id="target-token"
                  type="password"
                  placeholder="CFPAT-xxx..."
                  value={targetConfig.accessToken}
                  onChange={(e) => setTargetConfig({ ...targetConfig, accessToken: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="target-env">Environment</Label>
                <Input
                  id="target-env"
                  placeholder="master"
                  value={targetConfig.environment}
                  onChange={(e) => setTargetConfig({ ...targetConfig, environment: e.target.value })}
                />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* 同步配置 */}
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>同步配置</CardTitle>
            <CardDescription>设置要同步的 Entry 和选项</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="entry-id">Entry ID *</Label>
                <Input
                  id="entry-id"
                  placeholder="输入要同步的 Entry ID"
                  value={entryId}
                  onChange={(e) => setEntryId(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="skip-existing">同名处理策略</Label>
                <div className="flex flex-col gap-3">
                  <label className="flex items-start gap-2 cursor-pointer">
                    <input
                      type="radio"
                      checked={skipExisting}
                      onChange={() => setSkipExisting(true)}
                      className="cursor-pointer mt-1"
                    />
                    <div className="flex flex-col">
                      <span className="text-sm font-medium">引用模式（推荐）</span>
                      <span className="text-xs text-muted-foreground">发现同名 Entry 时直接引用，不创建新的</span>
                    </div>
                  </label>
                  <label className="flex items-start gap-2 cursor-pointer">
                    <input
                      type="radio"
                      checked={!skipExisting}
                      onChange={() => setSkipExisting(false)}
                      className="cursor-pointer mt-1"
                    />
                    <div className="flex flex-col">
                      <span className="text-sm font-medium">更新模式</span>
                      <span className="text-xs text-muted-foreground">存在同名时更新所有字段，不存在时创建新的</span>
                    </div>
                  </label>
                </div>
              </div>
            </div>

            <Alert>
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>
                <strong>引用模式：</strong>发现同名 Entry 时直接引用，跳过子级处理（快速）
                <br />
                <strong>更新模式：</strong>递归处理所有子级，存在时更新字段，不存在时创建新的（完整同步）
              </AlertDescription>
            </Alert>

            <Button onClick={handleSync} disabled={loading} className="w-full" size="lg">
              {loading ? (
                <>
                  <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                  同步中...
                </>
              ) : (
                "开始同步"
              )}
            </Button>
          </CardContent>
        </Card>

        {/* 同步结果和日志 */}
        {(logs.length > 0 || result) && (
          <Card>
            <CardHeader>
              <CardTitle>同步详情</CardTitle>
            </CardHeader>
            <CardContent>
              <Tabs defaultValue="logs">
                <TabsList className="grid w-full grid-cols-2">
                  <TabsTrigger value="logs">实时日志</TabsTrigger>
                  <TabsTrigger value="result">同步结果</TabsTrigger>
                </TabsList>

                <TabsContent value="logs" className="mt-4">
                  <ScrollArea className="h-[400px] w-full rounded-md border p-4 bg-slate-950">
                    <div className="space-y-1">
                      {logs.map((log, index) => {
                        const lines = log.split("\n");
                        return (
                          <div key={index} className="py-1">
                            {lines.map((line, lineIndex) => {
                              // 检测是否是 JSON 行
                              const isJsonLine = line.trim().match(/^[{}[\]"]|^\s+"/);
                              const hasEmoji = /[\u{1F300}-\u{1F9FF}]/u.test(line);

                              return (
                                <pre
                                  key={lineIndex}
                                  className={`text-sm font-mono whitespace-pre m-0 ${
                                    isJsonLine
                                      ? "text-emerald-400"
                                      : hasEmoji
                                      ? "text-blue-300 font-semibold"
                                      : "text-slate-300"
                                  }`}
                                >
                                  {line || "\u00A0"}
                                </pre>
                              );
                            })}
                          </div>
                        );
                      })}
                    </div>
                  </ScrollArea>
                </TabsContent>

                <TabsContent value="result" className="mt-4">
                  {result ? (
                    <ScrollArea className="h-[400px] w-full rounded-md border p-4">
                      <div className="space-y-2">
                        <h3 className="font-semibold mb-4">Entry 同步树</h3>
                        {renderSyncResult(result)}
                      </div>
                    </ScrollArea>
                  ) : (
                    <div className="h-[400px] flex items-center justify-center border rounded-md">
                      <p className="text-muted-foreground">同步完成后将显示结果</p>
                    </div>
                  )}
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}

export default App;
