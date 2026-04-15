import { describe, it, expect, beforeEach, vi } from 'vitest';
import { AlertStateMachine } from '../routing-engine/state-machine.js';
import { EquipmentEvent, EquipmentType, AlertLevel } from '../types/index.js';
import { AlertStatus } from '../types/index.js';

// Helper to create a test event
function createTestEvent(
  alertLevel: AlertLevel = AlertLevel.NORMAL,
  overrides: Partial<EquipmentEvent> = {}
): EquipmentEvent {
  return {
    eventId: `EVT-TEST-${Date.now()}`,
    equipmentId: 'M-ICU-1-01',
    equipmentType: EquipmentType.MONITOR,
    bedId: 'ICU-1-01',
    timestamp: Date.now(),
    alertLevel,
    alertContent: 'Test alert',
    alertCode: 'TEST_CODE',
    ...overrides,
  };
}

describe('AlertStateMachine', () => {
  describe('Initial State', () => {
    it('should initialize with TRIGGERED status', () => {
      const event = createTestEvent();
      const sm = new AlertStateMachine(event);

      expect(sm.getStatus()).toBe(AlertStatus.TRIGGERED);
    });

    it('should initialize with the event alert level', () => {
      const event = createTestEvent(AlertLevel.SERIOUS);
      const sm = new AlertStateMachine(event);

      expect(sm.getAlertLevel()).toBe(AlertLevel.SERIOUS);
    });

    it('should initialize escalation count to 0', () => {
      const event = createTestEvent();
      const sm = new AlertStateMachine(event);

      expect(sm.getState().escalationCount).toBe(0);
    });

    it('should call onStateChange callback when state changes', () => {
      const event = createTestEvent();
      const onStateChange = vi.fn();
      const sm = new AlertStateMachine(event, {}, { onStateChange });

      // onStateChange is called on confirm, not on creation
      sm.confirm();

      expect(onStateChange).toHaveBeenCalledTimes(1);
    });
  });

  describe('State Transitions', () => {
    it('should allow TRIGGERED -> CONFIRMED', () => {
      const sm = new AlertStateMachine(createTestEvent());

      expect(sm.validateTransition(AlertStatus.CONFIRMED)).toBe(true);
    });

    it('should allow TRIGGERED -> MUTED', () => {
      const sm = new AlertStateMachine(createTestEvent());

      expect(sm.validateTransition(AlertStatus.MUTED)).toBe(true);
    });

    it('should allow TRIGGERED -> RESOLVED', () => {
      const sm = new AlertStateMachine(createTestEvent());

      expect(sm.validateTransition(AlertStatus.RESOLVED)).toBe(true);
    });

    it('should allow TRIGGERED -> ESCALATED', () => {
      const sm = new AlertStateMachine(createTestEvent());

      expect(sm.validateTransition(AlertStatus.ESCALATED)).toBe(true);
    });

    it('should not allow TRIGGERED -> TRIGGERED (self-transition)', () => {
      const sm = new AlertStateMachine(createTestEvent());

      expect(sm.validateTransition(AlertStatus.TRIGGERED)).toBe(false);
    });

    it('should allow CONFIRMED -> MUTED', () => {
      const sm = new AlertStateMachine(createTestEvent());
      sm.confirm();

      expect(sm.validateTransition(AlertStatus.MUTED)).toBe(true);
    });

    it('should allow CONFIRMED -> RESOLVED', () => {
      const sm = new AlertStateMachine(createTestEvent());
      sm.confirm();

      expect(sm.validateTransition(AlertStatus.RESOLVED)).toBe(true);
    });

    it('should allow CONFIRMED -> ESCALATED', () => {
      const sm = new AlertStateMachine(createTestEvent());
      sm.confirm();

      expect(sm.validateTransition(AlertStatus.ESCALATED)).toBe(true);
    });

    it('should not allow RESOLVED -> any state (terminal)', () => {
      const sm = new AlertStateMachine(createTestEvent());
      sm.resolve();

      expect(sm.validateTransition(AlertStatus.CONFIRMED)).toBe(false);
      expect(sm.validateTransition(AlertStatus.MUTED)).toBe(false);
      expect(sm.validateTransition(AlertStatus.ESCALATED)).toBe(false);
      expect(sm.validateTransition(AlertStatus.TRIGGERED)).toBe(false);
    });
  });

  describe('confirm()', () => {
    it('should transition from TRIGGERED to CONFIRMED', () => {
      const sm = new AlertStateMachine(createTestEvent());

      const result = sm.confirm();

      expect(result).toBe(true);
      expect(sm.getStatus()).toBe(AlertStatus.CONFIRMED);
    });

    it('should record confirmedAt timestamp', () => {
      const sm = new AlertStateMachine(createTestEvent());
      const beforeConfirm = Date.now();

      sm.confirm();

      const state = sm.getState();
      expect(state.confirmedAt).not.toBeNull();
      expect(state.confirmedAt!).toBeGreaterThanOrEqual(beforeConfirm);
    });

    it('should return false if transition is invalid', () => {
      const sm = new AlertStateMachine(createTestEvent());
      sm.confirm();

      // Already confirmed, cannot confirm again
      expect(sm.confirm()).toBe(false);
    });

    it('should call onStateChange callback', () => {
      const sm = new AlertStateMachine(createTestEvent());
      const onStateChange = vi.fn();
      sm['onStateChange'] = onStateChange;

      sm.confirm();

      expect(onStateChange).toHaveBeenCalledTimes(1);
    });
  });

  describe('mute()', () => {
    it('should transition from TRIGGERED to MUTED', () => {
      const sm = new AlertStateMachine(createTestEvent());

      const result = sm.mute();

      expect(result).toBe(true);
      expect(sm.getStatus()).toBe(AlertStatus.MUTED);
    });

    it('should record mutedAt timestamp', () => {
      const sm = new AlertStateMachine(createTestEvent());

      sm.mute();

      expect(sm.getState().mutedAt).not.toBeNull();
    });

    it('should return false if transition is invalid', () => {
      const sm = new AlertStateMachine(createTestEvent());
      sm.resolve();

      // RESOLVED cannot be muted
      expect(sm.mute()).toBe(false);
    });
  });

  describe('resolve()', () => {
    it('should transition from TRIGGERED to RESOLVED', () => {
      const sm = new AlertStateMachine(createTestEvent());

      const result = sm.resolve();

      expect(result).toBe(true);
      expect(sm.getStatus()).toBe(AlertStatus.RESOLVED);
    });

    it('should record resolvedAt timestamp', () => {
      const sm = new AlertStateMachine(createTestEvent());

      sm.resolve();

      expect(sm.getState().resolvedAt).not.toBeNull();
    });

    it('should return false if already resolved', () => {
      const sm = new AlertStateMachine(createTestEvent());
      sm.resolve();

      expect(sm.resolve()).toBe(false);
    });

    it('should transition from MUTED to RESOLVED', () => {
      const sm = new AlertStateMachine(createTestEvent());
      sm.mute();

      expect(sm.resolve()).toBe(true);
      expect(sm.getStatus()).toBe(AlertStatus.RESOLVED);
    });

    it('should transition from CONFIRMED to RESOLVED', () => {
      const sm = new AlertStateMachine(createTestEvent());
      sm.confirm();

      expect(sm.resolve()).toBe(true);
      expect(sm.getStatus()).toBe(AlertStatus.RESOLVED);
    });
  });

  describe('escalate()', () => {
    it('should transition from TRIGGERED to ESCALATED with higher level', () => {
      const sm = new AlertStateMachine(createTestEvent(AlertLevel.NORMAL));

      const result = sm.escalate();

      expect(result).toBe(true);
      expect(sm.getStatus()).toBe(AlertStatus.ESCALATED);
      expect(sm.getAlertLevel()).toBe(AlertLevel.SERIOUS);
    });

    it('should record escalatedFrom', () => {
      const sm = new AlertStateMachine(createTestEvent(AlertLevel.NORMAL));

      sm.escalate();

      expect(sm.getState().escalatedFrom).toBe(AlertLevel.NORMAL);
    });

    it('should increment escalation count', () => {
      const sm = new AlertStateMachine(createTestEvent(AlertLevel.NORMAL));

      sm.escalate();

      expect(sm.getState().escalationCount).toBe(1);
    });

    it('should call onEscalate callback', () => {
      const event = createTestEvent(AlertLevel.NORMAL);
      const onEscalate = vi.fn();
      const sm = new AlertStateMachine(event, {}, { onEscalate });

      sm.escalate();

      expect(onEscalate).toHaveBeenCalledWith(AlertLevel.SERIOUS, AlertLevel.NORMAL);
    });

    it('should return false when already at CRITICAL', () => {
      const sm = new AlertStateMachine(createTestEvent(AlertLevel.CRITICAL));

      expect(sm.escalate()).toBe(false);
    });

    it('should return false for RESOLVED alert', () => {
      const sm = new AlertStateMachine(createTestEvent());
      sm.resolve();

      expect(sm.escalate()).toBe(false);
    });

    it('should escalate SERIOUS -> CRITICAL', () => {
      const sm = new AlertStateMachine(createTestEvent(AlertLevel.SERIOUS));

      sm.escalate();

      expect(sm.getAlertLevel()).toBe(AlertLevel.CRITICAL);
    });

    it('should support multiple escalations up to max (via advance)', () => {
      // The state machine escalates automatically via advance() when TRIGGERED
      // or when ESCALATED (after confirmation timeout)
      // Note: Manual escalate() from ESCALATED is not allowed per state transitions
      const sm = new AlertStateMachine(
        createTestEvent(AlertLevel.NORMAL),
        { confirmTimeout: 10, maxEscalation: 2 }
      );

      // First escalation via advance: NORMAL -> SERIOUS
      sm.advance();
      expect(sm.getAlertLevel()).toBe(AlertLevel.SERIOUS);
      expect(sm.getStatus()).toBe(AlertStatus.ESCALATED);

      // Second escalation via advance: SERIOUS -> CRITICAL
      sm.advance();
      expect(sm.getAlertLevel()).toBe(AlertLevel.CRITICAL);

      // Already at CRITICAL, cannot escalate further
      sm.advance(); // Should not crash, just stay at CRITICAL
      expect(sm.getAlertLevel()).toBe(AlertLevel.CRITICAL);
    });
  });

  describe('advance()', () => {
    it('should do nothing for RESOLVED alerts', () => {
      const sm = new AlertStateMachine(createTestEvent());
      sm.resolve();

      sm.advance();

      expect(sm.getStatus()).toBe(AlertStatus.RESOLVED);
    });

    it('should do nothing for MUTED alerts', () => {
      const sm = new AlertStateMachine(createTestEvent());
      sm.mute();

      sm.advance();

      expect(sm.getStatus()).toBe(AlertStatus.MUTED);
    });

    it('should do nothing for CONFIRMED alerts', () => {
      const sm = new AlertStateMachine(createTestEvent());
      sm.confirm();

      sm.advance();

      expect(sm.getStatus()).toBe(AlertStatus.CONFIRMED);
    });

    it('should escalate TRIGGERED alert', () => {
      const sm = new AlertStateMachine(createTestEvent(AlertLevel.NORMAL));

      sm.advance();

      expect(sm.getAlertLevel()).toBe(AlertLevel.SERIOUS);
      expect(sm.getStatus()).toBe(AlertStatus.ESCALATED);
    });

    it('should escalate ESCALATED alert if not at max', () => {
      const sm = new AlertStateMachine(createTestEvent(AlertLevel.SERIOUS));

      sm.advance();

      expect(sm.getAlertLevel()).toBe(AlertLevel.CRITICAL);
    });
  });

  describe('isActive()', () => {
    it('should return true for TRIGGERED', () => {
      const sm = new AlertStateMachine(createTestEvent());
      expect(sm.isActive()).toBe(true);
    });

    it('should return true for ESCALATED', () => {
      const sm = new AlertStateMachine(createTestEvent());
      sm.escalate();
      expect(sm.isActive()).toBe(true);
    });

    it('should return true for CONFIRMED', () => {
      const sm = new AlertStateMachine(createTestEvent());
      sm.confirm();
      expect(sm.isActive()).toBe(true);
    });

    it('should return true for MUTED', () => {
      const sm = new AlertStateMachine(createTestEvent());
      sm.mute();
      expect(sm.isActive()).toBe(true);
    });

    it('should return false for RESOLVED', () => {
      const sm = new AlertStateMachine(createTestEvent());
      sm.resolve();
      expect(sm.isActive()).toBe(false);
    });
  });

  describe('toAlertRecord()', () => {
    it('should convert to AlertRecord with correct fields', () => {
      const event = createTestEvent(AlertLevel.SERIOUS);
      const sm = new AlertStateMachine(event);
      sm.confirm();

      const record = sm.toAlertRecord(event, 'ALT-001');

      expect(record.alertId).toBe('ALT-001');
      expect(record.eventId).toBe(event.eventId);
      expect(record.equipmentId).toBe(event.equipmentId);
      expect(record.bedId).toBe(event.bedId);
      expect(record.alertLevel).toBe(AlertLevel.SERIOUS);
      expect(record.status).toBe(AlertStatus.CONFIRMED);
      expect(record.confirmedAt).not.toBeUndefined();
    });
  });

  describe('destroy()', () => {
    it('should clear escalation timer', () => {
      const sm = new AlertStateMachine(createTestEvent());

      sm.destroy();

      expect(sm['escalationTimer']).toBeNull();
    });
  });

  describe('Config', () => {
    it('should use custom confirmTimeout', () => {
      const event = createTestEvent();
      const sm = new AlertStateMachine(event, { confirmTimeout: 30000 });

      expect(sm['config'].confirmTimeout).toBe(30000);
    });

    it('should use custom escalateInterval', () => {
      const event = createTestEvent();
      const sm = new AlertStateMachine(event, { escalateInterval: 5000 });

      expect(sm['config'].escalateInterval).toBe(5000);
    });

    it('should use custom maxEscalation', () => {
      const event = createTestEvent();
      const sm = new AlertStateMachine(event, { maxEscalation: 5 });

      expect(sm['config'].maxEscalation).toBe(5);
    });
  });
});