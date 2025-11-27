export interface ContentfulConfig {
  spaceId: string;
  accessToken: string;
  environment: string;
}

export interface SyncOptions {
  sourceConfig: ContentfulConfig;
  targetConfig: ContentfulConfig;
  entryId: string;
  skipExisting?: boolean;
}

export interface SyncResult {
  success: boolean;
  entryId: string;
  entryName?: string;
  action: "created" | "updated" | "referenced" | "skipped";
  message: string;
  children?: SyncResult[];
}

export interface SyncProgress {
  total: number;
  processed: number;
  current: string;
  logs: string[];
}
