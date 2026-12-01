/** App store + installed apps (contracts/api/app.md). */

export interface AppTag {
  key: string;
  label: string;
}

export interface CatalogApp {
  id: number;
  key: string;
  name: string;
  description: string;
  icon: string;
  installed: boolean;
  type: string;
}

export interface AppFormField {
  envKey: string;
  label: string;
  type: string;
  required: boolean;
  defaultValue: string;
  rule: string;
  random: boolean;
  values: { label: string; value: string }[] | null;
}

export interface AppDetail {
  id: number;
  appId: number;
  version: string;
  dockerCompose: string;
  hostMode: boolean;
  formFields: AppFormField[];
}

export interface InstalledApp {
  id: number;
  name: string;
  appKey: string;
  appName: string;
  version: string;
  status: string;
  canUpdate: boolean;
  icon: string;
  httpPort: number;
  path: string;
  container: string;
  createdAt: string;
}

export interface InstalledParam {
  key: string;
  label: string;
  value: string;
  sensitive: boolean;
}

/** Panel wire values for `/apps/installed/op` (agent/constant/app.go). */
export type AppOperation = 'start' | 'stop' | 'restart' | 'delete' | 'upgrade';
