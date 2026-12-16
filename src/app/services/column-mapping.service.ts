import { Injectable, signal } from '@angular/core';
import { ColumnMappingProfile } from '../models/column-mapping.model';

const STORAGE_KEY = 'waitlist-column-mapping-profiles';

@Injectable({ providedIn: 'root' })
export class ColumnMappingService {
  private readonly profiles = signal<ColumnMappingProfile[]>(this.loadFromStorage());

  readonly allProfiles = this.profiles.asReadonly();

  listProfiles(): ColumnMappingProfile[] {
    return this.profiles();
  }

  getProfile(id: string): ColumnMappingProfile | undefined {
    return this.profiles().find(p => p.id === id);
  }

  saveProfile(
    name: string,
    importMappings: Record<string, string>,
    preferenceMappings: Record<string, string>,
    importSheetName?: string,
    preferenceSheetName?: string | null,
    existingId?: string
  ): ColumnMappingProfile {
    const trimmed = name.trim() || 'Untitled mapping';
    const now = new Date().toISOString();
    const profiles = [...this.profiles()];
    let profile: ColumnMappingProfile;

    if (existingId) {
      const idx = profiles.findIndex(p => p.id === existingId);
      if (idx >= 0) {
        profile = {
          ...profiles[idx],
          name: trimmed,
          updatedAt: now,
          importSheetName,
          preferenceSheetName: preferenceSheetName ?? undefined,
          importMappings,
          preferenceMappings
        };
        profiles[idx] = profile;
      } else {
        profile = this.createProfile(trimmed, now, importMappings, preferenceMappings, importSheetName, preferenceSheetName);
        profiles.push(profile);
      }
    } else {
      profile = this.createProfile(trimmed, now, importMappings, preferenceMappings, importSheetName, preferenceSheetName);
      profiles.push(profile);
    }

    this.persist(profiles);
    return profile;
  }

  deleteProfile(id: string): void {
    this.persist(this.profiles().filter(p => p.id !== id));
  }

  private createProfile(
    name: string,
    now: string,
    importMappings: Record<string, string>,
    preferenceMappings: Record<string, string>,
    importSheetName?: string,
    preferenceSheetName?: string | null
  ): ColumnMappingProfile {
    return {
      id: crypto.randomUUID(),
      name,
      createdAt: now,
      updatedAt: now,
      importSheetName,
      preferenceSheetName: preferenceSheetName ?? undefined,
      importMappings,
      preferenceMappings
    };
  }

  private loadFromStorage(): ColumnMappingProfile[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as ColumnMappingProfile[];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  private persist(profiles: ColumnMappingProfile[]): void {
    this.profiles.set(profiles);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profiles));
  }
}
