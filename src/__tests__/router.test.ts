import { describe, it, expect, beforeEach, vi } from 'vitest';
import { AlertRouter } from '../routing-engine/router.js';
import { EquipmentEvent, EquipmentType, AlertLevel, AlertStats } from '../types/index.js';
import { AlertStatus } from '../types/index.js';

// Helper to create a test event
function createTestEvent(
  alertLevel: AlertLevel = AlertLevel.NORMAL,
  overrides: Partial<EquipmentEvent> = {}
): EquipmentEvent {
  return {
    eventId: `EVT-TEST-${Date.now()}-${Math.random().toString(36).slice(2)}`,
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

describe('AlertRouter', () => {
  let router: AlertRouter;

  beforeEach(() => {
    router = new AlertRouter();
  });

  describe('Initial State', () => {
    it('should initialize with empty alerts', () => {
      expect(router.getActiveAlerts()).toHaveLength(0);
    });

    it('should initialize with zero stats', () => {
      const stats = router.getStats();

      expect(stats.total).toBe(0);
      expect(stats.active).toBe(0);
      expect(stats.escalated).toBe(0);
      expect(stats.muted).toBe(0);
      expect(stats.resolved).toBe(0);
    });
  });

  describe('route()', () => {
    it('should create a new alert and return alertId', () => {
      const event = createTestEvent();

      const alertId = router.route(event);

      expect(alertId).toBeTruthy();
      expect(typeof alertId).toBe('string');
      expect(alertId.startsWith('ALT-')).toBe(true);
    });

    it('should add alert to active alerts', () => {
      const event = createTestEvent();

      router.route(event);

      expect(router.getActiveAlerts()).toHaveLength(1);
    });

    it('should call onAlertCreated callback', () => {
      const onAlertCreated = vi.fn();
      const r = new AlertRouter({}, { onAlertCreated });
      const event = createTestEvent();

      r.route(event);

      expect(onAlertCreated).toHaveBeenCalledTimes(1);
      expect(onAlertCreated).toHaveBeenCalledWith(
        expect.objectContaining({
          eventId: event.eventId,
          status: AlertStatus.TRIGGERED,
        })
      );
    });

    it('should generate unique alertIds for each event', () => {
      const event1 = createTestEvent();
      const event2 = createTestEvent();

      const alertId1 = router.route(event1);
      const alertId2 = router.route(event2);

      expect(alertId1).not.toBe(alertId2);
    });
  });

  describe('confirm()', () => {
    it('should confirm an existing alert', () => {
      const event = createTestEvent();
      const alertId = router.route(event);

      const result = router.confirm(alertId);

      expect(result).toBe(true);
      expect(router.getAlert(alertId)?.status).toBe(AlertStatus.CONFIRMED);
    });

    it('should call onAlertConfirmed callback', () => {
      const onAlertConfirmed = vi.fn();
      const r = new AlertRouter({}, { onAlertConfirmed });
      const event = createTestEvent();
      const alertId = r.route(event);

      r.confirm(alertId);

      expect(onAlertConfirmed).toHaveBeenCalledTimes(1);
    });

    it('should return false for non-existent alertId', () => {
      const result = router.confirm('NON-EXISTENT-ID');

      expect(result).toBe(false);
    });

    it('should return false for already resolved alert', () => {
      const event = createTestEvent();
      const alertId = router.route(event);
      router.resolve(alertId);

      expect(router.confirm(alertId)).toBe(false);
    });
  });

  describe('mute()', () => {
    it('should mute an existing alert', () => {
      const event = createTestEvent();
      const alertId = router.route(event);

      const result = router.mute(alertId);

      expect(result).toBe(true);
      expect(router.getAlert(alertId)?.status).toBe(AlertStatus.MUTED);
    });

    it('should call onAlertMuted callback', () => {
      const onAlertMuted = vi.fn();
      const r = new AlertRouter({}, { onAlertMuted });
      const event = createTestEvent();
      const alertId = r.route(event);

      r.mute(alertId);

      expect(onAlertMuted).toHaveBeenCalledTimes(1);
    });

    it('should return false for non-existent alertId', () => {
      expect(router.mute('NON-EXISTENT-ID')).toBe(false);
    });
  });

  describe('resolve()', () => {
    it('should resolve an existing alert', () => {
      const event = createTestEvent();
      const alertId = router.route(event);

      const result = router.resolve(alertId);

      expect(result).toBe(true);
      expect(router.getAlert(alertId)?.status).toBe(AlertStatus.RESOLVED);
    });

    it('should call onAlertResolved callback', () => {
      const onAlertResolved = vi.fn();
      const r = new AlertRouter({}, { onAlertResolved });
      const event = createTestEvent();
      const alertId = r.route(event);

      r.resolve(alertId);

      expect(onAlertResolved).toHaveBeenCalledTimes(1);
    });

    it('should return false for non-existent alertId', () => {
      expect(router.resolve('NON-EXISTENT-ID')).toBe(false);
    });

    it('should remove from active alerts when resolved', () => {
      const event = createTestEvent();
      const alertId = router.route(event);
      router.resolve(alertId);

      expect(router.getActiveAlerts()).toHaveLength(0);
    });
  });

  describe('escalate()', () => {
    it('should escalate an existing alert', () => {
      const event = createTestEvent(AlertLevel.NORMAL);
      const alertId = router.route(event);

      const result = router.escalate(alertId);

      expect(result).toBe(true);
      expect(router.getAlert(alertId)?.alertLevel).toBe(AlertLevel.SERIOUS);
      expect(router.getAlert(alertId)?.status).toBe(AlertStatus.ESCALATED);
    });

    it('should call onAlertEscalated callback', () => {
      const onAlertEscalated = vi.fn();
      const r = new AlertRouter({}, { onAlertEscalated });
      const event = createTestEvent(AlertLevel.NORMAL);
      const alertId = r.route(event);

      r.escalate(alertId);

      expect(onAlertEscalated).toHaveBeenCalledWith(
        expect.objectContaining({ alertLevel: AlertLevel.SERIOUS }),
        AlertLevel.SERIOUS,
        AlertLevel.NORMAL
      );
    });

    it('should return false for non-existent alertId', () => {
      expect(router.escalate('NON-EXISTENT-ID')).toBe(false);
    });

    it('should return false for already critical alert', () => {
      const event = createTestEvent(AlertLevel.CRITICAL);
      const alertId = router.route(event);

      expect(router.escalate(alertId)).toBe(false);
    });
  });

  describe('getAlert()', () => {
    it('should return alert record for existing alertId', () => {
      const event = createTestEvent();
      const alertId = router.route(event);

      const record = router.getAlert(alertId);

      expect(record).toBeTruthy();
      expect(record!.eventId).toBe(event.eventId);
    });

    it('should return undefined for non-existent alertId', () => {
      const record = router.getAlert('NON-EXISTENT-ID');

      expect(record).toBeUndefined();
    });
  });

  describe('getActiveAlerts()', () => {
    it('should return only non-resolved alerts', () => {
      const event1 = createTestEvent();
      const event2 = createTestEvent();
      const alertId1 = router.route(event1);
      const alertId2 = router.route(event2);

      router.resolve(alertId1);

      const active = router.getActiveAlerts();

      expect(active).toHaveLength(1);
      expect(active[0].alertId).toBe(alertId2);
    });

    it('should return alerts sorted by timestamp descending', () => {
      // Create events with clearly different timestamps
      const t1 = 1000000;
      const t2 = 1001000; // t1 + 1000ms
      const t3 = 1002000; // t2 + 1000ms

      const event1 = createTestEvent(AlertLevel.NORMAL, { timestamp: t1 });
      const event2 = createTestEvent(AlertLevel.NORMAL, { timestamp: t2 });
      const event3 = createTestEvent(AlertLevel.NORMAL, { timestamp: t3 });

      const alertId1 = router.route(event1);
      router.route(event2);
      const alertId3 = router.route(event3);

      router.resolve(alertId1); // Resolve the earliest one

      const active = router.getActiveAlerts();

      // Should be sorted: newest first (t3 > t2 > t1)
      // alertId3 has t3, alertId2 has t2, alertId1 is resolved
      expect(active[0].alertId).toBe(alertId3); // t3 is highest
      expect(active).toHaveLength(2); // alertId1 resolved, alertId2 and alertId3 remain
    });
  });

  describe('getEscalatedAlerts()', () => {
    it('should return only escalated alerts', () => {
      const event1 = createTestEvent(AlertLevel.NORMAL);
      const event2 = createTestEvent(AlertLevel.NORMAL);
      const alertId1 = router.route(event1);
      const alertId2 = router.route(event2);

      router.escalate(alertId1);

      const escalated = router.getEscalatedAlerts();

      expect(escalated).toHaveLength(1);
      expect(escalated[0].alertId).toBe(alertId1);
    });
  });

  describe('getAllAlerts()', () => {
    it('should return all alerts including resolved', () => {
      const event1 = createTestEvent();
      const event2 = createTestEvent();
      const alertId1 = router.route(event1);
      const alertId2 = router.route(event2);

      router.resolve(alertId1);

      const all = router.getAllAlerts();

      expect(all).toHaveLength(2);
    });
  });

  describe('getStats()', () => {
    it('should track total alerts correctly', () => {
      router.route(createTestEvent());
      router.route(createTestEvent());
      router.route(createTestEvent());

      expect(router.getStats().total).toBe(3);
    });

    it('should track active alerts correctly', () => {
      const event1 = createTestEvent();
      const event2 = createTestEvent();
      const alertId1 = router.route(event1);
      router.route(event2);

      router.resolve(alertId1);

      const stats = router.getStats();

      expect(stats.active).toBe(1);
    });

    it('should track resolved alerts correctly', () => {
      const event = createTestEvent();
      const alertId = router.route(event);

      router.resolve(alertId);

      expect(router.getStats().resolved).toBe(1);
    });

    it('should track muted alerts correctly', () => {
      const event = createTestEvent();
      const alertId = router.route(event);

      router.mute(alertId);

      expect(router.getStats().muted).toBe(1);
    });

    it('should track escalated alerts correctly', () => {
      const event = createTestEvent(AlertLevel.NORMAL);
      const alertId = router.route(event);

      router.escalate(alertId);

      expect(router.getStats().escalated).toBe(1);
    });

    it('should track alerts by level', () => {
      router.route(createTestEvent(AlertLevel.CRITICAL));
      router.route(createTestEvent(AlertLevel.SERIOUS));
      router.route(createTestEvent(AlertLevel.NORMAL));

      const stats = router.getStats();

      expect(stats.byLevel.critical).toBe(1);
      expect(stats.byLevel.serious).toBe(1);
      expect(stats.byLevel.normal).toBe(1);
    });
  });

  describe('getRecentAlerts()', () => {
    it('should return recent alerts up to limit', () => {
      for (let i = 0; i < 25; i++) {
        router.route(createTestEvent());
      }

      const recent = router.getRecentAlerts(10);

      expect(recent).toHaveLength(10);
    });

    it('should return all alerts if less than limit', () => {
      router.route(createTestEvent());
      router.route(createTestEvent());

      const recent = router.getRecentAlerts(10);

      expect(recent).toHaveLength(2);
    });
  });

  describe('getAlertsByBed()', () => {
    it('should return alerts for specific bed', () => {
      const event1 = createTestEvent(AlertLevel.NORMAL, { bedId: 'ICU-1-01' });
      const event2 = createTestEvent(AlertLevel.NORMAL, { bedId: 'ICU-1-02' });
      router.route(event1);
      router.route(event2);

      const bedAlerts = router.getAlertsByBed('ICU-1-01');

      expect(bedAlerts).toHaveLength(1);
      expect(bedAlerts[0].bedId).toBe('ICU-1-01');
    });
  });

  describe('getAlertsByEquipment()', () => {
    it('should return alerts for specific equipment', () => {
      const event1 = createTestEvent(AlertLevel.NORMAL, { equipmentId: 'M-ICU-1-01' });
      const event2 = createTestEvent(AlertLevel.NORMAL, { equipmentId: 'V-ICU-1-01' });
      router.route(event1);
      router.route(event2);

      const equipmentAlerts = router.getAlertsByEquipment('M-ICU-1-01');

      expect(equipmentAlerts).toHaveLength(1);
      expect(equipmentAlerts[0].equipmentId).toBe('M-ICU-1-01');
    });
  });

  describe('cleanupResolved()', () => {
    it('should remove old resolved alerts beyond limit', () => {
      for (let i = 0; i < 15; i++) {
        const event = createTestEvent();
        const alertId = router.route(event);
        router.resolve(alertId);
      }

      router.cleanupResolved(10);

      expect(router.getStats().resolved).toBe(10);
    });

    it('should keep recent resolved alerts', () => {
      for (let i = 0; i < 5; i++) {
        const event = createTestEvent();
        const alertId = router.route(event);
        router.resolve(alertId);
      }

      router.cleanupResolved(5);

      expect(router.getStats().total).toBe(5);
    });
  });

  describe('destroy()', () => {
    it('should clear all alerts', () => {
      router.route(createTestEvent());
      router.route(createTestEvent());

      router.destroy();

      expect(router.getAllAlerts()).toHaveLength(0);
    });

    it('should reset stats to zero', () => {
      router.route(createTestEvent());

      router.destroy();

      const stats = router.getStats();
      expect(stats.total).toBe(0);
      expect(stats.active).toBe(0);
    });
  });

  describe('Custom Config', () => {
    it('should use custom timeout values', () => {
      const r = new AlertRouter({
        confirmTimeout: 30000,
        escalateInterval: 5000,
        maxEscalation: 5,
      });

      expect(r['config'].confirmTimeout).toBe(30000);
      expect(r['config'].escalateInterval).toBe(5000);
      expect(r['config'].maxEscalation).toBe(5);
    });
  });
});