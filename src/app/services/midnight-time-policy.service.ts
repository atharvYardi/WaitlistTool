import { Injectable, signal } from '@angular/core';
import {
  DEFAULT_MIDNIGHT_TIME_POLICY,
  MIDNIGHT_TIME_POLICIES,
  MIDNIGHT_TIME_POLICY_STORAGE_KEY,
  MidnightTimePolicy
} from '../models/midnight-time.model';

@Injectable({ providedIn: 'root' })
export class MidnightTimePolicyService {
  readonly policies = MIDNIGHT_TIME_POLICIES;

  private readonly policySignal = signal<MidnightTimePolicy>(this.load());

  /** Current policy (reactive for templates). */
  readonly policy = this.policySignal.asReadonly();

  setPolicy(value: MidnightTimePolicy): void {
    if (!this.policies.includes(value)) return;
    this.policySignal.set(value);
    try {
      localStorage.setItem(MIDNIGHT_TIME_POLICY_STORAGE_KEY, value);
    } catch {
      /* ignore */
    }
  }

  current(): MidnightTimePolicy {
    return this.policySignal();
  }

  private load(): MidnightTimePolicy {
    try {
      const stored = localStorage.getItem(MIDNIGHT_TIME_POLICY_STORAGE_KEY);
      if (stored && this.policies.includes(stored as MidnightTimePolicy)) {
        return stored as MidnightTimePolicy;
      }
    } catch {
      /* ignore */
    }
    return DEFAULT_MIDNIGHT_TIME_POLICY;
  }
}
