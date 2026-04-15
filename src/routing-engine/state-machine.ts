import {
  AlertLevel,
  AlertStatus,
  EquipmentEvent,
  AlertRecord
} from '../types/index.js';
import {
  AlertState,
  STATE_TRANSITIONS,
  ESCALATION_ORDER,
  getNextEscalationLevel,
  isValidTransition
} from '../types/alert.js';

export interface StateMachineConfig {
  confirmTimeout: number;   // ms before auto-escalation when TRIGGERED
  escalateInterval: number; // ms between escalations
  maxEscalation: number;    // max number of escalations
}

const DEFAULT_CONFIG: StateMachineConfig = {
  confirmTimeout: 15000,    // 15 seconds
  escalateInterval: 15000,  // 15 seconds
  maxEscalation: 2,         // NORMAL -> SERIOUS -> CRITICAL (2 steps)
};

export class AlertStateMachine {
  private state: AlertState;
  private config: StateMachineConfig;
  private escalationTimer: ReturnType<typeof setTimeout> | null = null;
  private onStateChange?: (state: AlertState) => void;
  private onEscalate?: (newLevel: AlertLevel, oldLevel: AlertLevel) => void;

  constructor(
    event: EquipmentEvent,
    config: Partial<StateMachineConfig> = {},
    callbacks?: {
      onStateChange?: (state: AlertState) => void;
      onEscalate?: (newLevel: AlertLevel, oldLevel: AlertLevel) => void;
    }
  ) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.onStateChange = callbacks?.onStateChange;
    this.onEscalate = callbacks?.onEscalate;

    this.state = {
      status: AlertStatus.TRIGGERED,
      alertLevel: event.alertLevel,
      escalatedFrom: null,
      triggeredAt: event.timestamp,
      confirmedAt: null,
      mutedAt: null,
      resolvedAt: null,
      escalationCount: 0,
    };

    this.startEscalationTimer();
  }

  /**
   * Validate if a state transition is allowed
   */
  validateTransition(to: AlertStatus): boolean {
    return isValidTransition(this.state.status, to);
  }

  /**
   * Confirm the alert (TRIGGERED/CONFIRMED/ESCALATED -> CONFIRMED)
   */
  confirm(timestamp: number = Date.now()): boolean {
    if (!this.validateTransition(AlertStatus.CONFIRMED)) {
      return false;
    }
    this.clearEscalationTimer();
    this.state.status = AlertStatus.CONFIRMED;
    this.state.confirmedAt = timestamp;
    this.notifyStateChange();
    return true;
  }

  /**
   * Mute the alert (TRIGGERED/CONFIRMED/ESCALATED -> MUTED)
   */
  mute(timestamp: number = Date.now()): boolean {
    if (!this.validateTransition(AlertStatus.MUTED)) {
      return false;
    }
    this.clearEscalationTimer();
    this.state.status = AlertStatus.MUTED;
    this.state.mutedAt = timestamp;
    this.notifyStateChange();
    return true;
  }

  /**
   * Resolve the alert (any state except RESOLVED -> RESOLVED)
   */
  resolve(timestamp: number = Date.now()): boolean {
    if (!this.validateTransition(AlertStatus.RESOLVED)) {
      return false;
    }
    this.clearEscalationTimer();
    this.state.status = AlertStatus.RESOLVED;
    this.state.resolvedAt = timestamp;
    this.notifyStateChange();
    return true;
  }

  /**
   * Manually escalate the alert
   */
  escalate(): boolean {
    if (!this.validateTransition(AlertStatus.ESCALATED)) {
      return false;
    }
    return this.doEscalate();
  }

  /**
   * Internal escalation logic
   */
  private doEscalate(): boolean {
    const nextLevel = getNextEscalationLevel(this.state.alertLevel);
    if (!nextLevel) {
      return false; // Already at max level
    }

    const oldLevel = this.state.alertLevel;
    this.state.escalatedFrom = oldLevel;
    this.state.alertLevel = nextLevel;
    this.state.status = AlertStatus.ESCALATED;
    this.state.escalationCount++;

    this.notifyStateChange();
    this.onEscalate?.(nextLevel, oldLevel);

    // Restart timer for next potential escalation
    this.startEscalationTimer();
    return true;
  }

  /**
   * Advance state based on timeout - called by timer
   * If TRIGGERED for too long -> escalate
   * If ESCALATED for too long -> escalate again (if not at max)
   */
  advance(): void {
    if (this.state.status === AlertStatus.RESOLVED) {
      return; // Terminal state
    }

    if (this.state.status === AlertStatus.MUTED ||
        this.state.status === AlertStatus.CONFIRMED) {
      // These states don't auto-escalate, but we still check
      return;
    }

    // For TRIGGERED or ESCALATED, check if we should escalate
    if (this.state.escalationCount < this.config.maxEscalation) {
      this.doEscalate();
    }
    // If already at max escalation, just clear timer (stay at CRITICAL)
    this.clearEscalationTimer();
  }

  /**
   * Get current state
   */
  getState(): AlertState {
    return { ...this.state };
  }

  /**
   * Get current status
   */
  getStatus(): AlertStatus {
    return this.state.status;
  }

  /**
   * Get current alert level
   */
  getAlertLevel(): AlertLevel {
    return this.state.alertLevel;
  }

  /**
   * Get escalation level (the level after escalation, if applicable)
   */
  getEscalationLevel(): AlertLevel {
    return this.state.alertLevel;
  }

  /**
   * Check if alert is still active (not resolved)
   */
  isActive(): boolean {
    return this.state.status !== AlertStatus.RESOLVED;
  }

  /**
   * Convert to AlertRecord for external representation
   */
  toAlertRecord(event: EquipmentEvent, alertId: string): AlertRecord {
    return {
      alertId,
      eventId: event.eventId,
      equipmentId: event.equipmentId,
      equipmentType: event.equipmentType,
      bedId: event.bedId,
      timestamp: event.timestamp,
      alertLevel: this.state.alertLevel,
      alertContent: event.alertContent,
      alertCode: event.alertCode,
      status: this.state.status,
      escalatedFrom: this.state.escalatedFrom ?? undefined,
      confirmedAt: this.state.confirmedAt ?? undefined,
      mutedAt: this.state.mutedAt ?? undefined,
      resolvedAt: this.state.resolvedAt ?? undefined,
    };
  }

  /**
   * Start the escalation timer
   */
  private startEscalationTimer(): void {
    this.clearEscalationTimer();

    if (this.state.status === AlertStatus.RESOLVED ||
        this.state.status === AlertStatus.MUTED ||
        this.state.status === AlertStatus.CONFIRMED) {
      return;
    }

    // Use different timeout based on current state
    const timeout = this.state.status === AlertStatus.TRIGGERED
      ? this.config.confirmTimeout
      : this.config.escalateInterval;

    this.escalationTimer = setTimeout(() => {
      this.advance();
    }, timeout);
  }

  /**
   * Clear escalation timer
   */
  private clearEscalationTimer(): void {
    if (this.escalationTimer) {
      clearTimeout(this.escalationTimer);
      this.escalationTimer = null;
    }
  }

  /**
   * Notify state change callback
   */
  private notifyStateChange(): void {
    this.onStateChange?.(this.getState());
  }

  /**
   * Cleanup resources
   */
  destroy(): void {
    this.clearEscalationTimer();
  }
}