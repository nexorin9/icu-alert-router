import { describe, it, expect } from 'vitest';
import { MonitorEventGenerator } from '../event-simulator/monitors.js';
import { EquipmentType, AlertLevel } from '../types/index.js';

describe('MonitorEventGenerator', () => {
  describe('getEquipmentId()', () => {
    it('should generate equipment ID with M- prefix', () => {
      const generator = new MonitorEventGenerator('ICU-1-01');

      const equipmentId = generator.getEquipmentId();

      expect(equipmentId).toBe('M-ICU-1-01');
    });
  });

  describe('getBedId()', () => {
    it('should return the configured bed ID', () => {
      const generator = new MonitorEventGenerator('ICU-2-05');

      expect(generator.getBedId()).toBe('ICU-2-05');
    });
  });

  describe('generateEvent()', () => {
    it('should generate an event with all required fields', () => {
      const generator = new MonitorEventGenerator('ICU-1-01');

      const event = generator.generateEvent();

      expect(event).toHaveProperty('eventId');
      expect(event).toHaveProperty('equipmentId');
      expect(event).toHaveProperty('equipmentType');
      expect(event).toHaveProperty('bedId');
      expect(event).toHaveProperty('timestamp');
      expect(event).toHaveProperty('alertLevel');
      expect(event).toHaveProperty('alertContent');
      expect(event).toHaveProperty('alertCode');
    });

    it('should set equipmentType to MONITOR', () => {
      const generator = new MonitorEventGenerator('ICU-1-01');

      const event = generator.generateEvent();

      expect(event.equipmentType).toBe(EquipmentType.MONITOR);
    });

    it('should set bedId from constructor', () => {
      const generator = new MonitorEventGenerator('ICU-3-07');

      const event = generator.generateEvent();

      expect(event.bedId).toBe('ICU-3-07');
    });

    it('should set equipmentId with M- prefix and bedId', () => {
      const generator = new MonitorEventGenerator('ICU-1-01');

      const event = generator.generateEvent();

      expect(event.equipmentId).toBe('M-ICU-1-01');
    });

    it('should set timestamp to current time (within 1 second)', () => {
      const before = Date.now();
      const generator = new MonitorEventGenerator('ICU-1-01');

      const event = generator.generateEvent();

      expect(event.timestamp).toBeGreaterThanOrEqual(before);
      expect(event.timestamp).toBeLessThanOrEqual(Date.now() + 1000);
    });

    it('should set a valid alert level', () => {
      const generator = new MonitorEventGenerator('ICU-1-01');

      const event = generator.generateEvent();

      expect([AlertLevel.CRITICAL, AlertLevel.SERIOUS, AlertLevel.NORMAL]).toContain(
        event.alertLevel
      );
    });

    it('should have non-empty alertContent', () => {
      const generator = new MonitorEventGenerator('ICU-1-01');

      const event = generator.generateEvent();

      expect(event.alertContent.length).toBeGreaterThan(0);
    });

    it('should have non-empty alertCode', () => {
      const generator = new MonitorEventGenerator('ICU-1-01');

      const event = generator.generateEvent();

      expect(event.alertCode.length).toBeGreaterThan(0);
    });

    it('should generate unique eventIds for multiple events', () => {
      const generator = new MonitorEventGenerator('ICU-1-01');

      const event1 = generator.generateEvent();
      const event2 = generator.generateEvent();

      expect(event1.eventId).not.toBe(event2.eventId);
    });

    it('should include bedId in alertContent', () => {
      const generator = new MonitorEventGenerator('ICU-1-01');

      const event = generator.generateEvent();

      expect(event.alertContent).toContain('ICU-1-01');
    });

    it('should include alertCode in alertContent', () => {
      const generator = new MonitorEventGenerator('ICU-1-01');

      const event = generator.generateEvent();

      expect(event.alertContent).toContain(event.alertCode);
    });
  });

  describe('generateBatch()', () => {
    it('should generate specified number of events', () => {
      const events = MonitorEventGenerator.generateBatch(10);

      expect(events).toHaveLength(10);
    });

    it('should generate events with valid structure', () => {
      const events = MonitorEventGenerator.generateBatch(5);

      for (const event of events) {
        expect(event).toHaveProperty('eventId');
        expect(event).toHaveProperty('equipmentId');
        expect(event).toHaveProperty('equipmentType');
        expect(event.equipmentType).toBe(EquipmentType.MONITOR);
        expect(event).toHaveProperty('alertLevel');
      }
    });

    it('should generate unique eventIds in batch', () => {
      const events = MonitorEventGenerator.generateBatch(20);
      const ids = events.map((e) => e.eventId);
      const uniqueIds = new Set(ids);

      expect(uniqueIds.size).toBe(20);
    });

    it('should generate events with various alert levels', () => {
      const events = MonitorEventGenerator.generateBatch(100);

      const levels = new Set(events.map((e) => e.alertLevel));

      // Should have at least 2 different levels in 100 events
      expect(levels.size).toBeGreaterThanOrEqual(2);
    });
  });

  describe('Alert Level Distribution', () => {
    it('should generate mostly NORMAL level alerts (statistical)', () => {
      const events = MonitorEventGenerator.generateBatch(1000);
      const normalCount = events.filter((e) => e.alertLevel === AlertLevel.NORMAL).length;

      // NORMAL should be around 50% or more
      expect(normalCount).toBeGreaterThan(400);
    });

    it('should generate some SERIOUS level alerts (statistical)', () => {
      const events = MonitorEventGenerator.generateBatch(1000);
      const seriousCount = events.filter((e) => e.alertLevel === AlertLevel.SERIOUS).length;

      // SERIOUS should be around 40%
      expect(seriousCount).toBeGreaterThan(200);
    });

    it('should generate some CRITICAL level alerts (statistical)', () => {
      const events = MonitorEventGenerator.generateBatch(1000);
      const criticalCount = events.filter((e) => e.alertLevel === AlertLevel.CRITICAL).length;

      // CRITICAL should be around 10%
      expect(criticalCount).toBeGreaterThan(50);
    });
  });
});

describe('MonitorEventGenerator Event Format', () => {
  it('should generate HR_STOP for CRITICAL level', () => {
    // Run many times to increase chance of hitting CRITICAL
    let found = false;
    for (let i = 0; i < 100 && !found; i++) {
      const events = MonitorEventGenerator.generateBatch(50);
      const criticalEvents = events.filter((e) => e.alertLevel === AlertLevel.CRITICAL);
      if (criticalEvents.some((e) => e.alertCode === 'HR_STOP')) {
        found = true;
      }
    }
    // This is probabilistic but should pass most of the time
    expect(found).toBe(true);
  });

  it('should have valid alertCode format', () => {
    const events = MonitorEventGenerator.generateBatch(50);

    for (const event of events) {
      // Alert codes should be uppercase with underscores or alphanumeric
      expect(event.alertCode).toMatch(/^[A-Z][A-Z0-9_]*$/);
    }
  });
});