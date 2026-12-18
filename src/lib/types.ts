export type TempUnit = "c" | "f";
export type BackdropId = "predawn" | "slate" | "dusk" | "midnight" | "mountains" | "skyline";
export type AlertSeverity = "info" | "watch" | "urgent";
export type WidgetType = "list" | "metrics" | "text";
export type ScheduleFlag = "optional" | "hard-block" | null;
export type MailSource = "Outlook" | "Gmail";

export interface Weather {
  location: string;
  condition: string;
  icon: string;
  tempC: number;
  highC: number | null;
  lowC: number | null;
  hourly?: HourlySlot[];
  rainNote?: string;
}

export interface HourlySlot {
  time: string;
  tempC: number;
  precipChance: number;
}

export interface DayType {
  name: string;
  mode: string;
}

export interface ScheduleItem {
  time: string;
  title: string;
  flag: ScheduleFlag;
  endTime?: string;
  location?: string;
  calendar?: string;
  organizer?: string;
  attendees?: string[];
  notes?: string;
}

export interface FlaggedEmail {
  sender: string;
  source: MailSource;
  subject: string;
  receivedAt?: string;
  preview?: string;
}

export interface BotUpdate {
  id: string;
  bot: string;
  summary: string;
  needsAttention: boolean;
  statusLabel: string | null;
  timestamp: string;
  expiresAt: string | null;
  detail?: string;
}

export interface WidgetItem {
  label: string;
  value: string;
  detail: string;
  needsAttention: boolean;
}

export interface CustomWidget {
  id: string;
  type: WidgetType;
  title: string;
  subtitle: string | null;
  items: WidgetItem[];
}

export interface Settings {
  tempUnit: TempUnit;
  refreshSeconds: 60 | 300 | 900;
  backdrop: BackdropId;
  widgetOrder: string[];
  hiddenWidgets: string[];
  nightDim: boolean;
  nightDimHour: number;
  nightDimUntil: number;
}

export interface Board {
  timezone: string;
  weather: Weather;
  dayType: DayType;
  schedule: ScheduleItem[];
  flaggedEmails: FlaggedEmail[];
  botUpdates: BotUpdate[];
  customWidgets: CustomWidget[];
  settings: Settings;
  lastSyncedAt: string | null;
  isSample: boolean;
  /** True when this payload is the last good board because storage could not be read. */
  stale?: boolean;
  commute: Commute | null;
  alerts: AlertItem[];
}

export interface Commute {
  destination: string;
  minutes: number;
  updatedAt: string;
}

export interface AlertItem {
  title: string;
  detail: string;
  source: string;
  severity: AlertSeverity;
}
