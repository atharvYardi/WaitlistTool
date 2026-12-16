import { Injectable } from '@angular/core';
import { GeneratedCsvFile } from '../models/waitlist.models';
import { parseEtlCsvContent } from '../utils/etl-csv-parse.utils';
import { sanitizeFolderName } from '../utils/property-bundle.utils';

export interface PropertyEtlOutput {
  propertyCode: string;
  files: GeneratedCsvFile[];
}

interface BrowserDirectoryHandle {
  name: string;
  kind?: 'directory' | 'file';
  getDirectoryHandle(name: string, options?: { create?: boolean }): Promise<BrowserDirectoryHandle>;
  getFileHandle(name: string, options?: { create?: boolean }): Promise<BrowserFileHandle>;
  values?(): AsyncIterableIterator<BrowserDirectoryHandle | BrowserFileHandle>;
}

interface BrowserFileHandle {
  kind?: 'directory' | 'file';
  name: string;
  getFile(): Promise<File>;
  createWritable(): Promise<{ write(data: string | Blob): Promise<void>; close(): Promise<void> }>;
}

export interface PropertyEtlFolder {
  propertyCode: string;
  etlFiles: Record<string, string>;
  /** Directory to write `.pkg` next to CSVs (when read from disk). */
  directoryHandle: BrowserDirectoryHandle;
}

@Injectable({ providedIn: 'root' })
export class EtlExportService {
  isFileSystemAccessSupported(): boolean {
    return typeof window !== 'undefined' && 'showDirectoryPicker' in window;
  }

  /** Browsers only expose folder pickers in Chrome/Edge on HTTPS or http://localhost — not on http://VM-IP. */
  folderExportBlockedMessage(): string {
    if (this.isFileSystemAccessSupported()) {
      return '';
    }
    if (typeof window !== 'undefined' && !window.isSecureContext) {
      return (
        'Saving directly to a folder is blocked over HTTP on an IP address (browser security). ' +
        'The app will download a ZIP instead. For folder pick, use HTTPS on IIS or open http://localhost on this server.'
      );
    }
    return 'Folder selection is not supported in this browser. Use Chrome or Edge to save ETL files.';
  }

  async downloadOutputsAsZip(
    outputs: PropertyEtlOutput[],
    packages?: { propertyCode: string; fileName: string; content: string }[]
  ): Promise<string> {
    const { default: JSZip } = await import('jszip');
    const zip = new JSZip();

    for (const output of outputs) {
      const folder = zip.folder(sanitizeFolderName(output.propertyCode));
      if (!folder) continue;
      for (const file of output.files) {
        folder.file(file.filename, file.content);
      }
      const pkg = packages?.find(p => p.propertyCode === output.propertyCode);
      if (pkg) {
        folder.file(pkg.fileName, pkg.content);
      }
    }

    const stamp = new Date().toISOString().slice(0, 10);
    const fileName = `Waitlist_ETL_${stamp}.zip`;
    const blob = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    return fileName;
  }

  async pickOutputDirectory(): Promise<BrowserDirectoryHandle | null> {
    const picker = (window as unknown as {
      showDirectoryPicker?: (options?: { mode?: 'readwrite' | 'read' }) => Promise<BrowserDirectoryHandle>;
    }).showDirectoryPicker;

    if (!picker) return null;

    try {
      return await picker.call(window, { mode: 'readwrite' });
    } catch {
      return null;
    }
  }

  async writePropertyOutputs(
    rootDir: BrowserDirectoryHandle,
    outputs: PropertyEtlOutput[],
    packages?: { propertyCode: string; fileName: string; content: string }[]
  ): Promise<void> {
    for (const output of outputs) {
      const propDir = await rootDir.getDirectoryHandle(
        sanitizeFolderName(output.propertyCode),
        { create: true }
      );
      for (const file of output.files) {
        const handle = await propDir.getFileHandle(file.filename, { create: true });
        const writable = await handle.createWritable();
        await writable.write(file.content);
        await writable.close();
      }
      const pkg = packages?.find(p => p.propertyCode === output.propertyCode);
      if (pkg) {
        const handle = await propDir.getFileHandle(pkg.fileName, { create: true });
        const writable = await handle.createWritable();
        await writable.write(pkg.content);
        await writable.close();
      }
    }
  }

  async pickEtlSourceDirectory(): Promise<BrowserDirectoryHandle | null> {
    const picker = (window as unknown as {
      showDirectoryPicker?: (options?: { mode?: 'readwrite' | 'read' }) => Promise<BrowserDirectoryHandle>;
    }).showDirectoryPicker;

    if (!picker) return null;

    try {
      return await picker.call(window, { mode: 'read' });
    } catch {
      return null;
    }
  }

  /** Reads ETL CSVs from property subfolders, or from the selected folder if CSVs are at the root. */
  async readEtlFolders(rootDir: BrowserDirectoryHandle): Promise<PropertyEtlFolder[]> {
    const rootFiles = await this.readEtlFilesInDirectory(rootDir);
    if (Object.keys(rootFiles).length > 0) {
      const code = inferPropertyCodeFromEtls(rootFiles) ?? sanitizeFolderName(rootDir.name);
      return [{ propertyCode: code, etlFiles: rootFiles, directoryHandle: rootDir }];
    }

    const folders: PropertyEtlFolder[] = [];
    if (!rootDir.values) {
      return folders;
    }

    for await (const entry of rootDir.values()) {
      if (entry.kind !== 'directory' && entry.kind !== undefined) continue;
      const etlFiles = await this.readEtlFilesInDirectory(entry as BrowserDirectoryHandle);
      if (Object.keys(etlFiles).length === 0) continue;
      const code = inferPropertyCodeFromEtls(etlFiles) ?? entry.name;
      folders.push({
        propertyCode: code,
        etlFiles,
        directoryHandle: entry as BrowserDirectoryHandle
      });
    }

    return folders.sort((a, b) => a.propertyCode.localeCompare(b.propertyCode));
  }

  private async readEtlFilesInDirectory(dir: BrowserDirectoryHandle): Promise<Record<string, string>> {
    const { normalizeEtlFilename } = await import('../utils/etl-folder.utils');
    const etlFiles: Record<string, string> = {};
    if (!dir.values) return etlFiles;

    for await (const entry of dir.values()) {
      if (entry.kind !== 'file' && entry.kind !== undefined) continue;
      const canonical = normalizeEtlFilename(entry.name);
      if (!canonical) continue;
      const file = await (entry as BrowserFileHandle).getFile();
      etlFiles[canonical] = await file.text();
    }
    return etlFiles;
  }

  async writePackageFile(dir: BrowserDirectoryHandle, fileName: string, content: string): Promise<void> {
    const handle = await dir.getFileHandle(fileName, { create: true });
    const writable = await handle.createWritable();
    await writable.write(content);
    await writable.close();
  }
}

function inferPropertyCodeFromEtls(etlFiles: Record<string, string>): string | null {
  for (const name of [
    'ETL_Residential_ResProspects.CSV',
    'ETL_Affordable_WaitlistProspect.CSV',
    'ETL_Affordable_WaitlistProspectProperty.CSV'
  ]) {
    const content = etlFiles[name];
    if (!content?.trim()) continue;
    const parsed = parseEtlCsvContent(content);
    const code = parsed.rows.map(r => r['Property_Code']?.trim()).find(Boolean);
    if (code) return code;
  }
  return null;
}
