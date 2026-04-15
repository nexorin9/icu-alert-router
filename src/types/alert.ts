import { AlertStatus, AlertLevel } from './index.js';

// Valid state transitions
export type AlertStateTransition =
  | 'trigger'
  | 'confirm'
  | 'mute'
  | 'resolve'
  | 'escalate';

// AlertState machine state definition
export interface AlertState {
  status: AlertStatus;
  alertLevel: AlertLevel;
  escalatedFrom: AlertLevel | null;
  triggeredAt: number;
  confirmedAt: number | null;
  mutedAt: number | null;
  resolvedAt: number | null;
  escalationCount: number;
}

// State transition rules: which transitions are valid from each status
export const STATE_TRANSITIONS: Record<AlertStatus, AlertStateTransition[]> = {
  [AlertStatus.TRIGGERED]: ['confirm', 'mute', 'resolve', 'escalate'],
  [AlertStatus.CONFIRMED]: ['mute', 'resolve', 'escalate'],
  [AlertStatus.MUTED]: ['resolve', 'escalate'],
  [AlertStatus.ESCALATED]: ['confirm', 'mute', 'resolve'],
  [AlertStatus.RESOLVED]: [], // Terminal state
};

// Level escalation order: NORMAL -> SERIOUS -> CRITICAL
export const ESCALATION_ORDER: AlertLevel[] = [
  AlertLevel.NORMAL,
  AlertLevel.SERIOUS,
  AlertLevel.CRITICAL,
];

// Get the next escalation level
export function getNextEscalationLevel(current: AlertLevel): AlertLevel | null {
  const idx = ESCALATION_ORDER.indexOf(current);
  if (idx === -1 || idx >= ESCALATION_ORDER.length - 1) {
    return null; // Already at max level
  }
  return ESCALATION_ORDER[idx + 1];
}

// Get the previous (lower) level
export function getPreviousLevel(current: AlertLevel): AlertLevel | null {
  const idx = ESCALATION_ORDER.indexOf(current);
  if (idx <= 0) {
    return null;
  }
  return ESCALATION_ORDER[idx - 1];
}

// Check if a transition is valid
export function isValidTransition(
  from: AlertStatus,
  to: AlertStatus
): boolean {
  const validTransitions = STATE_TRANSITIONS[from];
  if (!validTransitions) return false;
  // Map AlertStatus to corresponding transition
  const transitionMap: Record<AlertStatus, AlertStateTransition | undefined> = {
    [AlertStatus.TRIGGERED]: 'trigger',
    [AlertStatus.CONFIRMED]: 'confirm',
    [AlertStatus.MUTED]: 'mute',
    [AlertStatus.RESOLVED]: 'resolve',
    [AlertStatus.ESCALATED]: 'escalate',
  };
  const transition = transitionMap[to];
  return transition !== undefined && validTransitions.includes(transition);
}

// Get human-readable status label
export function getStatusLabel(status: AlertStatus): string {
  const labels: Record<AlertStatus, string> = {
    [AlertStatus.TRIGGERED]: '触发',
    [AlertStatus.CONFIRMED]: '已确认',
    [AlertStatus.MUTED]: '已静音',
    [AlertStatus.RESOLVED]: '已解决',
    [AlertStatus.ESCALATED]: '已升级',
  };
  return labels[status];
}

// Get human-readable level label
export function getLevelLabel(level: AlertLevel): string {
  const labels: Record<AlertLevel, string> = {
    [AlertLevel.CRITICAL]: '危急',
    [AlertLevel.SERIOUS]: '严重',
    [AlertLevel.NORMAL]: '普通',
  };
  return labels[level];
}
